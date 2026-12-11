import { NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus, NotificationType } from "@prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { getTotalApprovalSteps } from "@/lib/constants";
import { sendPreviousApproverFyiEmail } from "@/lib/email";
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

function expectedStatusForStep(step: number): MemoStatus | null {
  if (step === 1) return MemoStatus.PENDING_APPROVAL_1;
  if (step === 2) return MemoStatus.PENDING_APPROVAL_2;
  if (step === 3) return MemoStatus.PENDING_APPROVAL_3;
  return null;
}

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

  const expectedStatus = expectedStatusForStep(tokenRow.step);

  if (!expectedStatus || tokenRow.memo.status !== expectedStatus) {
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
    totalSteps: getTotalApprovalSteps(tokenRow.memo),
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

    const expectedMemoStatus = expectedStatusForStep(tokenRow.step);

    if (!expectedMemoStatus || tokenRow.memo.status !== expectedMemoStatus) {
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
    const totalSteps = getTotalApprovalSteps(memo);

    if (action === "APPROVE") {
      let nextStatus: MemoStatus;
      let approvedAtData:
        | { approver1ApprovedAt: Date }
        | { approver2ApprovedAt: Date }
        | { approver3ApprovedAt: Date };
      let notifType: NotificationType;
      let notifTitle: string;
      let notifMessage: string;

      if (tokenRow.step === 1) {
        nextStatus = MemoStatus.PENDING_APPROVAL_2;
        approvedAtData = { approver1ApprovedAt: now };
        notifType = NotificationType.APPROVED_STEP_1;
        notifTitle = `Disetujui Atasan 1: ${memo.nomorSurat}`;
        notifMessage = `${tokenRow.approverTitle} menyetujui memo "${memo.perihalSurat}". Menunggu Atasan 2 (${memo.approver2Title}).`;
      } else if (tokenRow.step === 2 && totalSteps === 3) {
        nextStatus = MemoStatus.PENDING_APPROVAL_3;
        approvedAtData = { approver2ApprovedAt: now };
        notifType = NotificationType.APPROVED_STEP_2;
        notifTitle = `Disetujui Atasan 2: ${memo.nomorSurat}`;
        notifMessage = `${tokenRow.approverTitle} menyetujui memo "${memo.perihalSurat}". Menunggu Atasan 3 (${memo.approver3Title || "Atasan 3"}).`;
      } else {
        nextStatus = MemoStatus.APPROVED;
        approvedAtData =
          tokenRow.step === 2
            ? { approver2ApprovedAt: now }
            : { approver3ApprovedAt: now };
        notifType = NotificationType.APPROVED_FINAL;
        notifTitle = `Disetujui Penuh: ${memo.nomorSurat}`;
        notifMessage = `${tokenRow.approverTitle} telah memberikan persetujuan final untuk memo "${memo.perihalSurat}". PDF siap dicetak.`;
      }

      const updatedMemo = await tx.memo.update({
        where: { id: memo.id },
        data: {
          status: nextStatus,
          ...approvedAtData,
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
          type: notifType,
          title: notifTitle,
          message: notifMessage,
        },
      });

      return {
        kind: "OK" as const,
        step: tokenRow.step,
        totalSteps,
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
      totalSteps,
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
        : txResult.step === 2
          ? txResult.memo.approver2Email
          : txResult.memo.approver3Email,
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

  if (txResult.action === "APPROVE") {
    if (txResult.step === 1) {
      const dispatchInfo = await issueStepTokenAndDispatchEmail({
        memoId: txResult.memo.id,
        step: 2,
        approverEmail: txResult.memo.approver2Email,
        approverTitle: txResult.memo.approver2Title,
        companyName: settings.companyName,
      });
      nextStepDevUrl = dispatchInfo.devApprovalUrl;
    } else if (txResult.step === 2 && txResult.totalSteps === 3) {
      const dispatchInfo = await issueStepTokenAndDispatchEmail({
        memoId: txResult.memo.id,
        step: 3,
        approverEmail: txResult.memo.approver3Email ?? "",
        approverTitle: txResult.memo.approver3Title ?? "Atasan 3",
        companyName: settings.companyName,
      });
      nextStepDevUrl = dispatchInfo.devApprovalUrl;
    }
  }

  // Step 2 or Step 3 revised/rejected -> send FYI email to previous approver(s)
  if (
    txResult.step >= 2 &&
    (txResult.action === "REVISION" || txResult.action === "REJECT")
  ) {
    const candidates: Array<{ step: number; email: string; title: string }> = [
      {
        step: 1,
        email: txResult.memo.approver1Email.trim(),
        title: txResult.memo.approver1Title,
      },
    ];
    if (txResult.step === 3) {
      candidates.push({
        step: 2,
        email: txResult.memo.approver2Email.trim(),
        title: txResult.memo.approver2Title,
      });
    }

    const seenEmails = new Set<string>();
    const recipients = candidates.filter((c) => {
      if (!c.email) return false;
      const lower = c.email.toLowerCase();
      if (seenEmails.has(lower)) return false;
      seenEmails.add(lower);
      return true;
    });

    for (const recipient of recipients) {
      const fyiResult = await sendPreviousApproverFyiEmail({
        to: recipient.email,
        recipientTitle: recipient.title,
        deciderTitle: txResult.approverTitle,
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
          approver2Title: txResult.memo.approver2Title,
          approver2ApprovedAt: txResult.memo.approver2ApprovedAt,
          attachmentNames: txResult.attachments.map((a) => a.fileName),
        },
        companyName: settings.companyName,
      });

      await prisma.approvalLog.create({
        data: {
          memoId: txResult.memo.id,
          step: recipient.step,
          actorName: "Sistem Email",
          actorEmail: recipient.email,
          action: fyiResult.sent ? LogAction.EMAIL_SENT : LogAction.EMAIL_FAILED,
          note: fyiResult.sent
            ? `Email pemberitahuan terkirim ke Atasan ${recipient.step} (${recipient.email}) terkait keputusan Atasan ${txResult.step}.`
            : `Email pemberitahuan ke Atasan ${recipient.step} tidak terkirim: ${fyiResult.reason ?? "SMTP belum aktif."}`,
        },
      });
    }
  }

  return NextResponse.json({
    ok: true,
    action: txResult.action,
    step: txResult.step,
    totalSteps: txResult.totalSteps,
    memoStatus: txResult.memo.status,
    nomorSurat: txResult.memo.nomorSurat,
    ...(nextStepDevUrl ? { nextStepDevUrl } : {}),
  });
}
