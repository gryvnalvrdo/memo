import { after, NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus } from "@prisma/client";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import { getAppSettingsCached, invalidateMemosCache } from "@/lib/master-data";
import {
  dispatchStepApprovalEmail,
  issueApprovalToken,
  resolveApproversFromMemo,
} from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimitPersistent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const submitLimit = await checkRateLimitPersistent(
    `submit:${user.id.toString()}`,
    30,
    15 * 60 * 1000
  );
  if (!submitLimit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pengiriman memo berturut-turut. Coba lagi sebentar lagi." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }
  const memoId = BigInt(id);

  const existing = await prisma.memo.findUnique({
    where: { id: memoId },
    include: { approvers: { orderBy: { step: "asc" } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (
    existing.status !== MemoStatus.DRAFT &&
    existing.status !== MemoStatus.REVISION_REQUESTED
  ) {
    return NextResponse.json(
      { error: "Memo tidak berada pada status Draf atau Perlu Revisi." },
      { status: 409 }
    );
  }

  const approversList = resolveApproversFromMemo(existing);
  if (approversList.length === 0) {
    return NextResponse.json(
      { error: "Minimal 1 tahap persetujuan atasan wajib diisi." },
      { status: 400 }
    );
  }

  for (const app of approversList) {
    if (!z.string().email().safeParse(app.email).success) {
      return NextResponse.json(
        {
          error: `Email Atasan Tahap ${app.step} (${app.title}) harus diisi dengan alamat email yang valid sebelum dikirim.`,
        },
        { status: 400 }
      );
    }
  }

  const firstApprover = approversList[0];
  const isResubmission = existing.status === MemoStatus.REVISION_REQUESTED;
  const clientIp = getClientIp(request);

  const settings = await getAppSettingsCached();

  let updatedMemo;
  try {
    updatedMemo = await prisma.$transaction(async (tx) => {
      const claim = await tx.memo.updateMany({
        where: {
          id: memoId,
          status: existing.status,
        },
        data: {
          status: MemoStatus.PENDING_APPROVAL_1,
          currentApprovalStep: 1,
          approver1ApprovedAt: null,
          approver2ApprovedAt: null,
          approver3ApprovedAt: null,
          ...(isResubmission ? { revisionCount: { increment: 1 } } : {}),
        },
      });

      if (claim.count !== 1) {
        throw new Error("MEMO_STATUS_CHANGED");
      }

      await tx.approvalToken.updateMany({
        where: { memoId, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.memoApprover.updateMany({
        where: { memoId },
        data: { approvedAt: null },
      });

      await tx.approvalLog.create({
        data: {
          memoId,
          step: 1,
          actorName: user.name,
          actorEmail: user.email,
          action: isResubmission ? LogAction.RESUBMITTED : LogAction.SUBMITTED,
          note: isResubmission
            ? `Memo direvisi dan diajukan ulang dari Atasan 1 (${firstApprover.title}).`
            : `Memo dikirim ke Atasan 1 (${firstApprover.title}).`,
          ipAddress: clientIp,
        },
      });

      return tx.memo.findUniqueOrThrow({
        where: { id: memoId },
        include: {
          approvers: {
            orderBy: { step: "asc" },
          },
          attachments: {
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          },
          logs: {
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MEMO_STATUS_CHANGED") {
      return NextResponse.json(
        { error: "Memo sudah dikirim atau statusnya baru saja berubah." },
        { status: 409 }
      );
    }
    throw err;
  }

  invalidateMemosCache();

  let preparedDispatch;
  try {
    preparedDispatch = await issueApprovalToken({
      memoId,
      step: 1,
      approverEmail: firstApprover.email,
      approverTitle: firstApprover.title,
      companyName: settings.companyName,
      isResubmission,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MEMO_STATUS_CHANGED") {
      return NextResponse.json(
        { error: "Status memo berubah sebelum tautan persetujuan diterbitkan." },
        { status: 409 }
      );
    }
    throw err;
  }

  after(async () => {
    await recordAuditLog({
      category: "MEMO",
      action: isResubmission ? "MEMO_RESUBMITTED" : "MEMO_SUBMITTED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: updatedMemo.nomorSurat,
      summary: `${isResubmission ? "Mengajukan ulang" : "Mengirim"} memo ${updatedMemo.nomorSurat} ke Atasan 1 (${firstApprover.title}).`,
      ipAddress: clientIp,
    });
    await dispatchStepApprovalEmail(preparedDispatch);
  });

  const smtpReady = isSmtpConfigured();

  return NextResponse.json({
    memo: serializeMemo(updatedMemo),
    emailResult: smtpReady
      ? { sent: false, skipped: false, queued: true }
      : {
          sent: false,
          skipped: true,
          reason: "SMTP Gmail belum dikonfigurasi di .env.local",
        },
    ...(preparedDispatch.devApprovalUrl
      ? { devApprovalUrl: preparedDispatch.devApprovalUrl }
      : {}),
  });
}
