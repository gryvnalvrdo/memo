import { after, NextResponse, type NextRequest } from "next/server";
import { LogAction, MemoStatus, NotificationType } from "@prisma/client";
import { getAppBaseUrl } from "@/lib/app-url";
import { recordAuditLog } from "@/lib/audit";
import {
  formatApproverTitleWithName,
  getPendingStepFromMemo,
  isPendingApprovalStatus,
  resolveApproverDisplayName,
  statusForApprovalStep,
} from "@/lib/constants";
import {
  resolveHrdNotificationRecipients,
  sendMemoFinalApprovedEmail,
  sendMemoStatusAlertEmail,
  sendPreviousApproverFyiEmail,
  type EmailMemoSummary,
} from "@/lib/email";
import {
  getAppSettingsCached,
  getMasterDataCached,
  invalidateMemosCache,
  invalidateNotificationsCache,
} from "@/lib/master-data";
import {
  dispatchStepApprovalEmail,
  issueApprovalToken,
  resolveApproversFromMemo,
  type PreparedStepDispatch,
} from "@/lib/memo-service";
import { generateMemoPdf } from "@/lib/pdf";
import { prisma } from "@/lib/prisma";
import {
  buildSignedAttachmentUrl,
  checkRateLimitPersistent,
  getClientIp,
  hashToken,
  sanitizeFilename,
  verifySameOrigin,
} from "@/lib/security";
import {
  sanitizeMemoForApprover,
  serializeMemo,
} from "@/lib/serializers";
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
        },
      },
    },
  });

  if (!tokenRow) {
    return NextResponse.json({ status: "NOT_FOUND" }, { status: 404 });
  }

  const settings = await getAppSettingsCached();
  const companyName = settings.companyName;

  const noStoreHeaders = { "Cache-Control": "private, no-store" };

  if (tokenRow.usedAt) {
    return NextResponse.json(
      {
        status: "USED",
        companyName,
        step: tokenRow.step,
        approverTitle: tokenRow.approverTitle,
        nomorSurat: tokenRow.memo.nomorSurat,
      },
      { headers: noStoreHeaders }
    );
  }

  if (tokenRow.revokedAt) {
    return NextResponse.json(
      {
        status: "REVOKED",
        companyName,
        step: tokenRow.step,
        approverTitle: tokenRow.approverTitle,
        nomorSurat: tokenRow.memo.nomorSurat,
      },
      { headers: noStoreHeaders }
    );
  }

  if (tokenRow.expiresAt < new Date()) {
    return NextResponse.json(
      {
        status: "EXPIRED",
        companyName,
        step: tokenRow.step,
        approverTitle: tokenRow.approverTitle,
        nomorSurat: tokenRow.memo.nomorSurat,
      },
      { headers: noStoreHeaders }
    );
  }

  const isValidPending =
    isPendingApprovalStatus(tokenRow.memo.status) &&
    getPendingStepFromMemo(tokenRow.memo) === tokenRow.step;

  if (!isValidPending) {
    return NextResponse.json(
      {
        status: "REVOKED",
        companyName,
        step: tokenRow.step,
        approverTitle: tokenRow.approverTitle,
        nomorSurat: tokenRow.memo.nomorSurat,
      },
      { headers: noStoreHeaders }
    );
  }

  const totalSteps = resolveApproversFromMemo(tokenRow.memo).length;

  return NextResponse.json(
    {
      status: "VALID",
      companyName,
      step: tokenRow.step,
      totalSteps,
      approverTitle: tokenRow.approverTitle,
      memo: sanitizeMemoForApprover(serializeMemo(tokenRow.memo)),
    },
    { headers: noStoreHeaders }
  );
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
            createdBy: {
              select: { email: true, name: true, isActive: true },
            },
            approvers: {
              orderBy: { step: "asc" },
            },
            attachments: {
              select: { id: true, fileName: true },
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

    const isExpectedStep =
      isPendingApprovalStatus(tokenRow.memo.status) &&
      getPendingStepFromMemo(tokenRow.memo) === tokenRow.step;

    if (!isExpectedStep) {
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
    const approversList = resolveApproversFromMemo(memo);
    const totalSteps = approversList.length;

    if (action === "APPROVE") {
      await tx.memoApprover.updateMany({
        where: { memoId: memo.id, step: tokenRow.step },
        data: { approvedAt: now },
      });

      const nextApprover =
        approversList.find((a) => a.step === tokenRow.step + 1) ?? null;

      let nextStatus: MemoStatus;
      let nextStepNumber = 0;
      let notifType: NotificationType;
      let notifTitle: string;
      let notifMessage: string;

      if (nextApprover) {
        nextStatus = statusForApprovalStep(nextApprover.step) as MemoStatus;
        nextStepNumber = nextApprover.step;
        notifType =
          tokenRow.step === 1
            ? NotificationType.APPROVED_STEP_1
            : tokenRow.step === 2
              ? NotificationType.APPROVED_STEP_2
              : NotificationType.APPROVED_STEP;
        notifTitle = `Disetujui Atasan ${tokenRow.step}: ${memo.nomorSurat}`;
        notifMessage = `${tokenRow.approverTitle} menyetujui memo "${memo.perihalSurat}". Menunggu Atasan ${nextApprover.step} (${nextApprover.title}).`;
      } else {
        nextStatus = MemoStatus.APPROVED;
        nextStepNumber = 0;
        notifType = NotificationType.APPROVED_FINAL;
        notifTitle = `Disetujui Penuh: ${memo.nomorSurat}`;
        notifMessage = `${tokenRow.approverTitle} telah memberikan persetujuan final untuk memo "${memo.perihalSurat}". PDF siap dicetak.`;
      }

      const legacyApprovedAtPatch =
        tokenRow.step === 1
          ? { approver1ApprovedAt: now }
          : tokenRow.step === 2
            ? { approver2ApprovedAt: now }
            : tokenRow.step === 3
              ? { approver3ApprovedAt: now }
              : {};

      const updatedMemo = await tx.memo.update({
        where: { id: memo.id },
        data: {
          status: nextStatus,
          currentApprovalStep: nextStepNumber,
          ...legacyApprovedAtPatch,
        },
        include: {
          approvers: {
            orderBy: { step: "asc" },
          },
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
        approversList,
        nextApprover,
        attachments: memo.attachments,
        approverTitle: tokenRow.approverTitle,
        approverEmail: tokenRow.approverEmail,
        creatorEmail: memo.createdBy?.email ?? null,
      };
    }

    // REVISION or REJECT
    const isRevision = action === "REVISION";
    const updatedMemo = await tx.memo.update({
      where: { id: memo.id },
      data: {
        status: isRevision ? MemoStatus.REVISION_REQUESTED : MemoStatus.REJECTED,
        currentApprovalStep: 0,
        lastRevisionNote: trimmedNote,
        lastRevisionBy: tokenRow.approverTitle,
      },
      include: {
        approvers: {
          orderBy: { step: "asc" },
        },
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
      approversList,
      nextApprover: null,
      attachments: memo.attachments,
      approverTitle: tokenRow.approverTitle,
      approverEmail: tokenRow.approverEmail,
      creatorEmail: memo.createdBy?.email ?? null,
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

  let preparedNext: PreparedStepDispatch | null = null;
  let nextStepDevUrl: string | undefined;

  if (txResult.action === "APPROVE" && txResult.nextApprover) {
    preparedNext = await issueApprovalToken({
      memoId: txResult.memo.id,
      step: txResult.nextApprover.step,
      approverEmail: txResult.nextApprover.email,
      approverTitle: txResult.nextApprover.title,
      companyName: settings.companyName,
    });
    nextStepDevUrl = preparedNext.devApprovalUrl;
  }

  after(async () => {
    await recordAuditLog({
      category: "MEMO",
      action:
        txResult.action === "APPROVE"
          ? "APPROVAL_APPROVED"
          : txResult.action === "REVISION"
            ? "APPROVAL_REVISION"
            : "APPROVAL_REJECTED",
      actorName: txResult.approverTitle,
      actorEmail: txResult.approverEmail,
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

    if (preparedNext) {
      await dispatchStepApprovalEmail(preparedNext);
    }

    const buildEmailMemoSummary = (
      priorApprovals?: EmailMemoSummary["priorApprovals"]
    ): EmailMemoSummary => ({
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
      ...(priorApprovals ? { priorApprovals } : {}),
      attachmentNames: txResult.attachments.map((a) => a.fileName),
    });

    // Branch A: Final Approved -> send email to HRD / creator with official PDF attached
    if (txResult.action === "APPROVE" && !txResult.nextApprover) {
      try {
        const masterData = await getMasterDataCached();
        const finalApprovers = resolveApproversFromMemo(txResult.memo);
        const formattedApprovals = finalApprovers
          .filter(
            (a): a is { step: number; title: string; email: string; approvedAt: Date } =>
              a.approvedAt !== null
          )
          .map((a) => ({
            step: a.step,
            title: formatApproverTitleWithName(
              a.title,
              resolveApproverDisplayName(a, masterData.approvers, txResult.memo.cluster)
            ),
            approvedAt: a.approvedAt,
          }));

        const { recipients, usedFallbackGmailUser } = resolveHrdNotificationRecipients({
          creatorEmail: txResult.creatorEmail,
          hrdNotificationEmail: settings.hrdNotificationEmail,
        });

        if (recipients.length === 0) {
          await prisma.approvalLog.create({
            data: {
              memoId: txResult.memo.id,
              step: null,
              actorName: "Sistem Email",
              actorEmail: null,
              action: LogAction.EMAIL_FAILED,
              note: "Email persetujuan final ke HRD tidak dikirim karena email pembuat memo memakai domain lokal dan Email Notifikasi HRD belum diatur.",
            },
          });
        } else {
          let pdfAttachment: { filename: string; content: Buffer } | undefined;
          try {
            const baseUrl = getAppBaseUrl();
            const pdfBytes = await generateMemoPdf(
              {
                nomorSurat: txResult.memo.nomorSurat,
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
                approver3Title: txResult.memo.approver3Title,
                approver3ApprovedAt: txResult.memo.approver3ApprovedAt,
                approvers: finalApprovers.map((a) => ({
                  step: a.step,
                  title: a.title,
                  name: resolveApproverDisplayName(
                    a,
                    masterData.approvers,
                    txResult.memo.cluster
                  ),
                  approvedAt: a.approvedAt,
                })),
                attachments: txResult.attachments.map((a) => ({
                  fileName: a.fileName,
                  url: buildSignedAttachmentUrl(baseUrl, a.id, txResult.memo.id, {
                    view: true,
                  }),
                })),
              },
              {
                companyName: settings.companyName,
                closingText: txResult.memo.closingText || settings.closingText,
              }
            );
            pdfAttachment = {
              filename: sanitizeFilename(
                `Memo-${txResult.memo.nomorSurat.replace(/[/\\]/g, "-")}.pdf`
              ),
              content: Buffer.from(pdfBytes),
            };
          } catch (pdfError) {
            console.error("Final approval PDF generation failed:", pdfError);
          }

          const memoSummary = buildEmailMemoSummary();
          const fallbackTag = usedFallbackGmailUser ? " (fallback GMAIL_USER)" : "";

          await Promise.all(
            recipients.map(async (recipient) => {
              const res = await sendMemoFinalApprovedEmail({
                to: recipient,
                memoId: txResult.memo.id.toString(),
                memo: memoSummary,
                approvals: formattedApprovals,
                companyName: settings.companyName,
                pdfAttachment,
              });

              await prisma.approvalLog.create({
                data: {
                  memoId: txResult.memo.id,
                  step: null,
                  actorName: "Sistem Email",
                  actorEmail: recipient,
                  action: res.sent ? LogAction.EMAIL_SENT : LogAction.EMAIL_FAILED,
                  note: res.sent
                    ? `Email persetujuan final${pdfAttachment ? " beserta PDF" : ""} terkirim ke HRD (${recipient})${fallbackTag}.`
                    : `Email persetujuan final ke HRD (${recipient}) tidak terkirim: ${res.reason ?? "SMTP belum aktif."}`,
                },
              });
            })
          );
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Gagal mengirim email persetujuan final.";
        console.error("Final approval email dispatch failed:", message);
        try {
          await prisma.approvalLog.create({
            data: {
              memoId: txResult.memo.id,
              step: null,
              actorName: "Sistem Email",
              actorEmail: null,
              action: LogAction.EMAIL_FAILED,
              note: `Gagal memproses email persetujuan final ke HRD: ${message}`,
            },
          });
        } catch {
          // Abaikan kegagalan penulisan log sekunder
        }
      }
      invalidateMemosCache();
    }

    // Branch B: Revision or Reject -> notify HRD immediately + FYI prior approvers if step >= 2
    if (txResult.action === "REVISION" || txResult.action === "REJECT") {
      const masterData = await getMasterDataCached();
      const deciderDisplayTitle = formatApproverTitleWithName(
        txResult.approverTitle,
        resolveApproverDisplayName(
          { title: txResult.approverTitle, email: txResult.approverEmail },
          masterData.approvers,
          txResult.memo.cluster
        )
      );
      const actionPhrase =
        txResult.action === "REVISION" ? "permintaan revisi" : "penolakan";

      try {
        const { recipients, usedFallbackGmailUser } = resolveHrdNotificationRecipients({
          creatorEmail: txResult.creatorEmail,
          hrdNotificationEmail: settings.hrdNotificationEmail,
        });

        if (recipients.length === 0) {
          await prisma.approvalLog.create({
            data: {
              memoId: txResult.memo.id,
              step: null,
              actorName: "Sistem Email",
              actorEmail: null,
              action: LogAction.EMAIL_FAILED,
              note: `Email ${actionPhrase} ke HRD tidak dikirim karena email pembuat memo memakai domain lokal dan Email Notifikasi HRD belum diatur.`,
            },
          });
        } else {
          const memoSummary = buildEmailMemoSummary();
          const fallbackTag = usedFallbackGmailUser ? " (fallback GMAIL_USER)" : "";

          await Promise.all(
            recipients.map(async (recipient) => {
              const res = await sendMemoStatusAlertEmail({
                to: recipient,
                memoId: txResult.memo.id.toString(),
                action: txResult.action as "REVISION" | "REJECT",
                step: txResult.step,
                deciderTitle: deciderDisplayTitle,
                note: trimmedNote,
                memo: memoSummary,
                companyName: settings.companyName,
              });

              await prisma.approvalLog.create({
                data: {
                  memoId: txResult.memo.id,
                  step: null,
                  actorName: "Sistem Email",
                  actorEmail: recipient,
                  action: res.sent ? LogAction.EMAIL_SENT : LogAction.EMAIL_FAILED,
                  note: res.sent
                    ? `Email ${actionPhrase} oleh ${deciderDisplayTitle} terkirim ke HRD (${recipient})${fallbackTag}.`
                    : `Email ${actionPhrase} ke HRD (${recipient}) tidak terkirim: ${res.reason ?? "SMTP belum aktif."}`,
                },
              });
            })
          );
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Gagal mengirim email status memo.";
        console.error("Status alert email dispatch failed:", message);
        try {
          await prisma.approvalLog.create({
            data: {
              memoId: txResult.memo.id,
              step: null,
              actorName: "Sistem Email",
              actorEmail: null,
              action: LogAction.EMAIL_FAILED,
              note: `Gagal memproses email ${actionPhrase} ke HRD: ${message}`,
            },
          });
        } catch {
          // Abaikan kegagalan penulisan log sekunder
        }
      }

      // Step >= 2 revised/rejected -> send FYI email to all previous approvers in parallel
      if (txResult.step >= 2) {
        const priorApprovals = txResult.approversList
          .filter((a) => a.step < txResult.step && a.approvedAt !== null)
          .map((a) => ({
            step: a.step,
            title: formatApproverTitleWithName(
              a.title,
              resolveApproverDisplayName(a, masterData.approvers, txResult.memo.cluster)
            ),
            approvedAt: a.approvedAt as Date,
          }));

        const seenEmails = new Set<string>();
        const recipients = txResult.approversList.filter((c) => {
          if (c.step >= txResult.step) return false;
          const email = c.email.trim();
          if (!email) return false;
          const lower = email.toLowerCase();
          if (seenEmails.has(lower)) return false;
          seenEmails.add(lower);
          return true;
        });

        const fyiMemoSummary = buildEmailMemoSummary(priorApprovals);

        await Promise.all(
          recipients.map(async (recipient) => {
            const email = recipient.email.trim();
            const fyiResult = await sendPreviousApproverFyiEmail({
              to: email,
              recipientTitle: recipient.title,
              deciderTitle: deciderDisplayTitle,
              action: txResult.action as "REVISION" | "REJECT",
              note: trimmedNote,
              memo: fyiMemoSummary,
              companyName: settings.companyName,
            });

            await prisma.approvalLog.create({
              data: {
                memoId: txResult.memo.id,
                step: recipient.step,
                actorName: "Sistem Email",
                actorEmail: email,
                action: fyiResult.sent
                  ? LogAction.EMAIL_SENT
                  : LogAction.EMAIL_FAILED,
                note: fyiResult.sent
                  ? `Email pemberitahuan terkirim ke Atasan ${recipient.step} (${email}) terkait keputusan Atasan ${txResult.step}.`
                  : `Email pemberitahuan ke Atasan ${recipient.step} tidak terkirim: ${fyiResult.reason ?? "SMTP belum aktif."}`,
              },
            });
          })
        );
      }
      invalidateMemosCache();
    }
  });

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
