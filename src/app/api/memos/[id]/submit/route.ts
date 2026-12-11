import { NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus } from "@prisma/client";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { getAppSettingsCached, invalidateMemosCache } from "@/lib/master-data";
import {
  issueStepTokenAndDispatchEmail,
  resolveApproversFromMemo,
} from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { getClientIp, verifySameOrigin } from "@/lib/security";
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

  const updatedMemo = await prisma.$transaction(async (tx) => {
    await tx.approvalToken.updateMany({
      where: { memoId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.memoApprover.updateMany({
      where: { memoId },
      data: { approvedAt: null },
    });

    const memo = await tx.memo.update({
      where: { id: memoId },
      data: {
        status: MemoStatus.PENDING_APPROVAL_1,
        currentApprovalStep: 1,
        approver1ApprovedAt: null,
        approver2ApprovedAt: null,
        approver3ApprovedAt: null,
        ...(isResubmission ? { revisionCount: { increment: 1 } } : {}),
      },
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

    return memo;
  });

  invalidateMemosCache();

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

  const dispatchInfo = await issueStepTokenAndDispatchEmail({
    memoId,
    step: 1,
    approverEmail: firstApprover.email,
    approverTitle: firstApprover.title,
    companyName: settings.companyName,
    isResubmission,
  });

  const refreshed = await prisma.memo.findUniqueOrThrow({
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

  return NextResponse.json({
    memo: serializeMemo(refreshed),
    emailResult: dispatchInfo.emailResult,
    ...(dispatchInfo.devApprovalUrl
      ? { devApprovalUrl: dispatchInfo.devApprovalUrl }
      : {}),
  });
}
