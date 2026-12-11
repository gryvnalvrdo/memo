import { NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { getAppSettingsCached } from "@/lib/master-data";
import { issueStepTokenAndDispatchEmail } from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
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

  const limit = checkRateLimit(`remind:${id}:${user.id.toString()}`, 5, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Pengingat baru saja dikirim. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const memo = await prisma.memo.findUnique({ where: { id: memoId } });
  if (!memo) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  if (
    memo.status !== MemoStatus.PENDING_APPROVAL_1 &&
    memo.status !== MemoStatus.PENDING_APPROVAL_2 &&
    memo.status !== MemoStatus.PENDING_APPROVAL_3
  ) {
    return NextResponse.json(
      { error: "Pengingat hanya dapat dikirim saat memo menunggu persetujuan atasan." },
      { status: 409 }
    );
  }

  const step: 1 | 2 | 3 =
    memo.status === MemoStatus.PENDING_APPROVAL_1
      ? 1
      : memo.status === MemoStatus.PENDING_APPROVAL_2
        ? 2
        : 3;
  const approverEmail =
    step === 1
      ? memo.approver1Email
      : step === 2
        ? memo.approver2Email
        : (memo.approver3Email ?? "");
  const approverTitle =
    step === 1
      ? memo.approver1Title
      : step === 2
        ? memo.approver2Title
        : (memo.approver3Title ?? "Atasan 3");

  if (!approverEmail.trim()) {
    return NextResponse.json(
      { error: `Email Atasan ${step} belum diisi.` },
      { status: 400 }
    );
  }

  const settings = await getAppSettingsCached();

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

  const dispatchInfo = await issueStepTokenAndDispatchEmail({
    memoId,
    step,
    approverEmail,
    approverTitle,
    companyName: settings.companyName,
    isReminder: true,
  });

  const refreshed = await prisma.memo.findUniqueOrThrow({
    where: { id: memoId },
    include: {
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
