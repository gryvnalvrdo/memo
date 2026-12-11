import { NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus, NotificationType } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { sendApprover1FyiEmail } from "@/lib/email";
import {
  getAppSettingsCached,
  invalidateMemosCache,
  invalidateNotificationsCache,
} from "@/lib/master-data";
import { issueStepTokenAndDispatchEmail } from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimitPersistent,
  getClientIp,
  hashToken,
  verifySameOrigin,
} from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";
import { approvalActionSchema } from "@/lib/validation";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = getClientIp(request);
  const limit = await checkRateLimitPersistent(
    `approve-get:${ip}`,
    60,
    5 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi nanti." },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  if (!token || token.length < 20) {
    return NextResponse.json({ status: "NOT_FOUND" }, { status: 404 });
  }

  const tokenRow = await prisma.approvalToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      memo: {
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
        },
      },
    },
  });

  if (!tokenRow) {
    return NextResponse.json({ status: "NOT_FOUND" }, { status: 404 });
  }

  const settings = await getAppSettingsCached();
  const companyName = settings.companyName;

  if (tokenRow.usedAt) {
    return NextResponse.json({
      status: "USED",
      companyName,
      step: tokenRow.step,
      approverTitle: tokenRow.approverTitle,
      nomorSurat: tokenRow.memo.nomorSurat,
    });
  }

  if (tokenRow.revokedAt) {
    return NextResponse.json({
      status: "REVOKED",
      companyName,
      step: tokenRow.step,
      approverTitle: tokenRow.approverTitle,
      nomorSurat: tokenRow.memo.nomorSurat,
    });
  }

  if (tokenRow.expiresAt < new Date()) {
    return NextResponse.json({
      status: "EXPIRED",
      companyName,
      step: tokenRow.step,
      approverTitle: tokenRow.approverTitle,
      nomorSurat: tokenRow.memo.nomorSurat,
    });
  }

  const expectedStatus =
    tokenRow.step === 1
      ? MemoStatus.PENDING_APPROVAL_1
      : MemoStatus.PENDING_APPROVAL_2;

  if (tokenRow.memo.status !== expectedStatus) {
    return NextResponse.json({
      status: "REVOKED",
      companyName,
      step: tokenRow.step,
      approverTitle: tokenRow.approverTitle,
      nomorSurat: tokenRow.memo.nomorSurat,
    });
  }

  return NextResponse.json({
    status: "VALID",
    companyName,
    step: tokenRow.step,
    approverTitle: tokenRow.approverTitle,
    memo: serializeMemo(tokenRow.memo),
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const ip = getClientIp(request);
  const limit = await checkRateLimitPersistent(
    `approve-post:${ip}`,
    30,
    5 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi nanti." },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  if (!token || token.length < 20) {
    return NextResponse.json({ error: "Token tidak valid." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data permintaan tidak valid." }, { status: 400 });
  }

  const parsed = approvalActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tindakan tidak valid." },
      { status: 400 }
    );
  }

  const { action, note } = parsed.data;
  const trimmedNote = note.trim();
  const tokenHash = hashToken(token);
  const now = new Date();

  const settings = await getAppSettingsCached();

  const txResult = await prisma.$transaction(async (tx) => {
    const tokenRow = await tx.approvalToken.findUnique({
      where: { tokenHash },
      include: {
        memo: {
          include: {
            attachments: {
              select: { fileName: true },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });

    if (!tokenRow) {
      return { kind: "ERROR" as const, status: 404, error: "Tautan persetujuan tidak ditemukan." };
    }
    if (tokenRow.usedAt) {
      return { kind: "ERROR" as const, status: 409, error: "Tautan ini sudah pernah digunakan." };
    }
    if (tokenRow.revokedAt) {
      return { kind: "ERROR" as const, status: 409, error: "Tautan ini sudah tidak berlaku karena ada pembaruan memo." };
    }
    if (tokenRow.expiresAt < now) {
      return { kind: "ERROR" as const, status: 410, error: "Tautan persetujuan ini sudah kedaluwarsa." };
    }

    const expectedMemoStatus =
      tokenRow.step === 1
        ? MemoStatus.PENDING_APPROVAL_1
        : MemoStatus.PENDING_APPROVAL_2;

    if (tokenRow.memo.status !== expectedMemoStatus) {
      return {
        kind: "ERROR" as const,
        status: 409,
        error: "Status memo saat ini sudah berubah dan tidak dapat diproses ulang.",
      };
    }

    // Atomic single-use claim to prevent race-condition replay
    const claimed = await tx.approvalToken.updateMany({
      where: {
        id: tokenRow.id,
        usedAt: null,
        revokedAt: null,
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      return {
        kind: "ERROR" as const,
        status: 409,
        error: "Tautan ini sudah diproses sebelumnya.",
      };
    }

    const memo = tokenRow.memo;

    if (action === "APPROVE") {
      const nextStatus =
        tokenRow.step === 1
          ? MemoStatus.PENDING_APPROVAL_2
          : MemoStatus.APPROVED;

      const updatedMemo = await tx.memo.update({
        where: { id: memo.id },
        data: {
          status: nextStatus,
          ...(tokenRow.step === 1
            ? { approver1ApprovedAt: now }
            : { approver2ApprovedAt: now }),
        },
      });

      await tx.approvalLog.create({
        data: {
          memoId: memo.id,
          step: tokenRow.step,
          actorName: tokenRow.approverTitle,
          actorEmail: tokenRow.approverEmail,
          action: LogAction.APPROVED,
          note: trimmedNote || `Disetujui pada tahap ${tokenRow.step}.`,
          ipAddress: ip,
        },
      });

      await tx.notification.create({
        data: {
          memoId: memo.id,
          type:
            tokenRow.step === 1
              ? NotificationType.APPROVED_STEP_1
              : NotificationType.APPROVED_FINAL,
          title:
            tokenRow.step === 1
              ? `Disetujui Atasan 1: ${memo.nomorSurat}`
              : `Disetujui Penuh: ${memo.nomorSurat}`,
          message:
            tokenRow.step === 1
              ? `${tokenRow.approverTitle} menyetujui memo "${memo.perihalSurat}". Menunggu Atasan 2 (${memo.approver2Title}).`
              : `${tokenRow.approverTitle} telah memberikan persetujuan final untuk memo "${memo.perihalSurat}". PDF siap dicetak.`,
        },
      });

      return {
        kind: "OK" as const,
        step: tokenRow.step,
        action,
        memo: updatedMemo,
        attachments: memo.attachments,
        approverTitle: tokenRow.approverTitle,
      };
    }

    // REVISION or REJECT
    const isRevision = action === "REVISION";
    const updatedMemo = await tx.memo.update({
      where: { id: memo.id },
      data: {
        status: isRevision ? MemoStatus.REVISION_REQUESTED : MemoStatus.REJECTED,
        lastRevisionNote: trimmedNote,
        lastRevisionBy: tokenRow.approverTitle,
      },
    });

    await tx.approvalLog.create({
      data: {
        memoId: memo.id,
        step: tokenRow.step,
        actorName: tokenRow.approverTitle,
        actorEmail: tokenRow.approverEmail,
        action: isRevision ? LogAction.REVISION_REQUESTED : LogAction.REJECTED,
        note: trimmedNote,
        ipAddress: ip,
      },
    });

    await tx.notification.create({
      data: {
        memoId: memo.id,
        type: isRevision
          ? NotificationType.REVISION_REQUESTED
          : NotificationType.REJECTED,
        title: isRevision
          ? `Perlu Revisi (${tokenRow.approverTitle}): ${memo.nomorSurat}`
          : `Memo Ditolak (${tokenRow.approverTitle}): ${memo.nomorSurat}`,
        message: `${memo.perihalSurat} — Catatan: ${trimmedNote}`,
      },
    });

    return {
      kind: "OK" as const,
      step: tokenRow.step,
      action,
      memo: updatedMemo,
      attachments: memo.attachments,
      approverTitle: tokenRow.approverTitle,
    };
  });

  if (txResult.kind === "ERROR") {
    return NextResponse.json(
      { error: txResult.error },
      { status: txResult.status }
    );
  }

  invalidateNotificationsCache();
  invalidateMemosCache();

  await recordAuditLog({
    category: "MEMO",
    action:
      txResult.action === "APPROVE"
        ? "APPROVAL_APPROVED"
        : txResult.action === "REVISION"
          ? "APPROVAL_REVISION"
          : "APPROVAL_REJECTED",
    actorName: txResult.approverTitle,
    actorEmail:
      txResult.step === 1
        ? txResult.memo.approver1Email
        : txResult.memo.approver2Email,
    actorRole: `ATASAN_${txResult.step}`,
    targetLabel: txResult.memo.nomorSurat,
    summary:
      txResult.action === "APPROVE"
        ? `Atasan ${txResult.step} (${txResult.approverTitle}) menyetujui memo ${txResult.memo.nomorSurat}.`
        : txResult.action === "REVISION"
          ? `Atasan ${txResult.step} (${txResult.approverTitle}) meminta revisi memo ${txResult.memo.nomorSurat}: ${trimmedNote}`
          : `Atasan ${txResult.step} (${txResult.approverTitle}) menolak memo ${txResult.memo.nomorSurat}: ${trimmedNote}`,
    ipAddress: ip,
  });

  let nextStepDevUrl: string | undefined;

  // Step 1 approved -> automatically issue Step 2 token & email Atasan 2
  if (txResult.step === 1 && txResult.action === "APPROVE") {
    const dispatchInfo = await issueStepTokenAndDispatchEmail({
      memoId: txResult.memo.id,
      step: 2,
      approverEmail: txResult.memo.approver2Email,
      approverTitle: txResult.memo.approver2Title,
      companyName: settings.companyName,
    });
    nextStepDevUrl = dispatchInfo.devApprovalUrl;
  }

  // Step 2 revised or rejected -> send FYI email (no action buttons) to Atasan 1
  if (
    txResult.step === 2 &&
    (txResult.action === "REVISION" || txResult.action === "REJECT")
  ) {
    const fyiResult = await sendApprover1FyiEmail({
      to: txResult.memo.approver1Email,
      approver1Title: txResult.memo.approver1Title,
      approver2Title: txResult.memo.approver2Title,
      action: txResult.action,
      note: trimmedNote,
      memo: {
        nomorSurat: txResult.memo.nomorSurat,
        divisi: txResult.memo.divisi,
        cluster: txResult.memo.cluster,
        tanggalSurat: txResult.memo.tanggalSurat,
        suratDitujukan: txResult.memo.suratDitujukan,
        suratDari: txResult.memo.suratDari,
        perihalSurat: txResult.memo.perihalSurat,
        pengantar: txResult.memo.pengantar,
        kategoriBiaya: txResult.memo.kategoriBiaya,
        totalBiaya: txResult.memo.totalBiaya.toString(),
        isiTujuan: txResult.memo.isiTujuan,
        createdByName: txResult.memo.createdByName,
        approver1Title: txResult.memo.approver1Title,
        approver1ApprovedAt: txResult.memo.approver1ApprovedAt,
        attachmentNames: txResult.attachments.map((a) => a.fileName),
      },
      companyName: settings.companyName,
    });

    await prisma.approvalLog.create({
      data: {
        memoId: txResult.memo.id,
        step: 1,
        actorName: "Sistem Email",
        actorEmail: txResult.memo.approver1Email,
        action: fyiResult.sent ? LogAction.EMAIL_SENT : LogAction.EMAIL_FAILED,
        note: fyiResult.sent
          ? `Email pemberitahuan terkirim ke Atasan 1 (${txResult.memo.approver1Email}) terkait keputusan Atasan 2.`
          : `Email pemberitahuan ke Atasan 1 tidak terkirim: ${fyiResult.reason ?? "SMTP belum aktif."}`,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    action: txResult.action,
    step: txResult.step,
    memoStatus: txResult.memo.status,
    nomorSurat: txResult.memo.nomorSurat,
    ...(nextStepDevUrl ? { nextStepDevUrl } : {}),
  });
}
