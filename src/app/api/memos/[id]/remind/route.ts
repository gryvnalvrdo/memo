import { NextResponse, type NextRequest } from "next/server";
import { LogAction } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { getPendingStepFromMemo, isPendingApprovalStatus } from "@/lib/constants";
import { getAppSettingsCached } from "@/lib/master-data";
import {
  issueStepTokenAndDispatchEmail,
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

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }
  const memoId = BigInt(id);

  const limit = await checkRateLimitPersistent(
    `remind:${id}:${user.id.toString()}`,
    5,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Pengingat baru saja dikirim. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const memo = await prisma.memo.findUnique({
    where: { id: memoId },
    include: { approvers: { orderBy: { step: "asc" } } },
  });
  if (!memo) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (!isPendingApprovalStatus(memo.status)) {
    return NextResponse.json(
      { error: "Pengingat hanya dapat dikirim saat memo menunggu persetujuan atasan." },
      { status: 409 }
    );
  }

  const approversList = resolveApproversFromMemo(memo);
  const step = getPendingStepFromMemo(memo);
  const target = approversList.find((a) => a.step === step);
  const approverEmail = target?.email ?? "";
  const approverTitle = target?.title ?? `Atasan ${step}`;

  if (step < 1 || !approverEmail.trim()) {
    return NextResponse.json(
      { error: `Email Atasan ${step || ""} belum diisi.` },
      { status: 400 }
    );
  }

  const settings = await getAppSettingsCached();

  let dispatchInfo;
  try {
    dispatchInfo = await issueStepTokenAndDispatchEmail({
      memoId,
      step,
      approverEmail,
      approverTitle,
      companyName: settings.companyName,
      isReminder: true,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MEMO_STATUS_CHANGED") {
      return NextResponse.json(
        { error: "Status memo telah berubah. Pengingat tidak dapat dikirim." },
        { status: 409 }
      );
    }
    throw err;
  }

  await prisma.approvalLog.create({
    data: {
      memoId,
      step,
      actorName: user.name,
      actorEmail: user.email,
      action: LogAction.REMINDER_SENT,
      note: `Pengingat dikirim ke Atasan ${step} (${approverTitle} - ${approverEmail}).`,
      ipAddress: getClientIp(request),
    },
  });

  await recordAuditLog({
    category: "MEMO",
    action: "MEMO_REMINDED",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: memo.nomorSurat,
    summary: `Mengirim pengingat persetujuan Atasan ${step} (${approverTitle}) untuk ${memo.nomorSurat}.`,
    ipAddress: getClientIp(request),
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
