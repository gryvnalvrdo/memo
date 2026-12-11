import { LogAction, Prisma, type MemoApprover } from "@prisma/client";
import { getAppBaseUrl } from "@/lib/app-url";
import {
  formatApproverTitleWithName,
  getPendingStepFromMemo,
  isPendingApprovalStatus,
  resolveApproverDisplayName,
} from "@/lib/constants";
import { getMasterDataCached, invalidateMemosCache } from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { isSmtpConfigured, sendApprovalRequestEmail, type EmailSendResult } from "@/lib/email";
import {
  buildSignedAttachmentUrl,
  generateOpaqueToken,
  hashToken,
  validateUploadedFile,
  type FileValidationResult,
} from "@/lib/security";
import { memoInputSchema } from "@/lib/validation";

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface NormalizedMemoApprover {
  step: number;
  title: string;
  email: string;
}

export interface ParsedMemoPayload {
  data: ReturnType<typeof memoInputSchema.parse>;
  approvers: NormalizedMemoApprover[];
  submitNow: boolean;
  removeAttachment: boolean;
  removeAttachmentIds: bigint[];
  attachments: Array<FileValidationResult & { buffer: Buffer }>;
}

export function resolveApproversFromMemo(memo: {
  approvers?: MemoApprover[];
  approver1Title: string;
  approver1Email: string;
  approver1ApprovedAt: Date | null;
  approver2Title: string;
  approver2Email: string;
  approver2ApprovedAt: Date | null;
  approver3Title: string | null;
  approver3Email: string | null;
  approver3ApprovedAt: Date | null;
}): Array<{
  step: number;
  title: string;
  email: string;
  approvedAt: Date | null;
}> {
  if (memo.approvers && memo.approvers.length > 0) {
    return [...memo.approvers]
      .sort((a, b) => a.step - b.step)
      .map((a) => ({
        step: a.step,
        title: a.title,
        email: a.email,
        approvedAt: a.approvedAt,
      }));
  }

  const fallback: Array<{
    step: number;
    title: string;
    email: string;
    approvedAt: Date | null;
  }> = [];

  if (memo.approver1Title.trim()) {
    fallback.push({
      step: 1,
      title: memo.approver1Title,
      email: memo.approver1Email,
      approvedAt: memo.approver1ApprovedAt,
    });
  }
  if (memo.approver2Title.trim()) {
    fallback.push({
      step: 2,
      title: memo.approver2Title,
      email: memo.approver2Email,
      approvedAt: memo.approver2ApprovedAt,
    });
  }
  if (memo.approver3Title?.trim()) {
    fallback.push({
      step: 3,
      title: memo.approver3Title,
      email: memo.approver3Email ?? "",
      approvedAt: memo.approver3ApprovedAt,
    });
  }
  return fallback;
}

function parseRemoveAttachmentIds(raw: string): bigint[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  let parts: string[] = [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        parts = parsed.map((v) => String(v));
      }
    } catch {
      parts = [];
    }
  } else {
    parts = trimmed.split(",");
  }

  const ids: bigint[] = [];
  for (const part of parts) {
    const clean = part.trim();
    if (/^\d+$/.test(clean)) {
      const id = BigInt(clean);
      if (id > 0n) ids.push(id);
    }
  }
  return ids;
}

export async function parseMemoFormData(
  formData: FormData
): Promise<{ ok: true; payload: ParsedMemoPayload } | { ok: false; error: string }> {
  const getString = (key: string) => {
    const val = formData.get(key);
    return typeof val === "string" ? val : "";
  };

  const approversJson = getString("approvers").trim();
  let parsedApproversRaw: unknown = undefined;
  if (approversJson) {
    try {
      parsedApproversRaw = JSON.parse(approversJson);
    } catch {
      return { ok: false, error: "Format daftar atasan tidak valid." };
    }
  }

  const rawFields = {
    divisi: getString("divisi") || "HRD",
    cluster: getString("cluster"),
    tanggalSurat: getString("tanggalSurat"),
    bulanSurat: getString("bulanSurat"),
    tahunSurat: getString("tahunSurat"),
    ditujukanUnit: getString("ditujukanUnit"),
    ditujukanScope: getString("ditujukanScope"),
    dariUnit: getString("dariUnit") || "HRD",
    dariScope: getString("dariScope"),
    perihalSurat: getString("perihalSurat"),
    pengantar: getString("pengantar"),
    kategoriBiaya: getString("kategoriBiaya"),
    totalBiaya: getString("totalBiaya"),
    isiTujuan: getString("isiTujuan"),
    closingText: getString("closingText"),
    createdByName: getString("createdByName"),
    ...(parsedApproversRaw !== undefined ? { approvers: parsedApproversRaw } : {}),
    approver1Title: getString("approver1Title"),
    approver1Email: getString("approver1Email"),
    approver2Title: getString("approver2Title"),
    approver2Email: getString("approver2Email"),
    approver3Title: getString("approver3Title"),
    approver3Email: getString("approver3Email"),
  };

  const parsed = memoInputSchema.safeParse(rawFields);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data memo tidak valid.",
    };
  }

  const approvers: NormalizedMemoApprover[] =
    parsed.data.approvers && parsed.data.approvers.length > 0
      ? parsed.data.approvers.map((a, idx) => ({
          step: idx + 1,
          title: a.title.trim(),
          email: a.email.trim(),
        }))
      : [
          ...(parsed.data.approver1Title
            ? [
                {
                  step: 1,
                  title: parsed.data.approver1Title,
                  email: parsed.data.approver1Email,
                },
              ]
            : []),
          ...(parsed.data.approver2Title
            ? [
                {
                  step: 2,
                  title: parsed.data.approver2Title,
                  email: parsed.data.approver2Email,
                },
              ]
            : []),
          ...(parsed.data.approver3Title
            ? [
                {
                  step: 3,
                  title: parsed.data.approver3Title,
                  email: parsed.data.approver3Email,
                },
              ]
            : []),
        ];

  if (approvers.length === 0) {
    return {
      ok: false,
      error: "Minimal 1 tahap persetujuan atasan wajib diisi.",
    };
  }

  const submitNow = getString("submitNow") === "true";
  const removeAttachment = getString("removeAttachment") === "true";
  const removeAttachmentIds = parseRemoveAttachmentIds(
    getString("removeAttachmentIds")
  );

  if (submitNow) {
    for (const app of approvers) {
      if (!app.email) {
        return {
          ok: false,
          error: `Email Atasan Tahap ${app.step} (${app.title}) wajib diisi sebelum mengirim memo untuk approval.`,
        };
      }
    }
  }

  const fileEntries = formData
    .getAll("lampiran")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (fileEntries.length > 5) {
    return {
      ok: false,
      error: "Maksimal 5 berkas lampiran per memo.",
    };
  }

  const attachments: Array<FileValidationResult & { buffer: Buffer }> = [];
  for (const fileEntry of fileEntries) {
    if (fileEntry.size > 5 * 1024 * 1024) {
      return {
        ok: false,
        error: `Ukuran file "${fileEntry.name}" melebihi batas maksimal 5 MB.`,
      };
    }
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const validated = validateUploadedFile(buffer, fileEntry.type, fileEntry.name);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }
    attachments.push({ ...validated, buffer });
  }

  return {
    ok: true,
    payload: {
      data: parsed.data,
      approvers,
      submitNow,
      removeAttachment,
      removeAttachmentIds,
      attachments,
    },
  };
}

export interface StepDispatchParams {
  memoId: bigint;
  step: number;
  approverEmail: string;
  approverTitle: string;
  companyName: string;
  isReminder?: boolean;
  isResubmission?: boolean;
}

export interface PreparedStepDispatch {
  rawToken: string;
  devApprovalUrl?: string;
  params: StepDispatchParams;
  memo: Prisma.MemoGetPayload<{
    include: {
      approvers: true;
      attachments: {
        select: { id: true; fileName: true };
      };
    };
  }>;
}

export async function issueApprovalToken(
  params: StepDispatchParams
): Promise<PreparedStepDispatch> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  const memo = await prisma.$transaction(async (tx) => {
    const currentMemo = await tx.memo.findUniqueOrThrow({
      where: { id: params.memoId },
      include: {
        approvers: {
          orderBy: { step: "asc" },
        },
        attachments: {
          select: { id: true, fileName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (
      !isPendingApprovalStatus(currentMemo.status) ||
      getPendingStepFromMemo(currentMemo) !== params.step
    ) {
      throw new Error("MEMO_STATUS_CHANGED");
    }

    await tx.approvalToken.updateMany({
      where: {
        memoId: params.memoId,
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await tx.approvalToken.create({
      data: {
        memoId: params.memoId,
        step: params.step,
        approverEmail: params.approverEmail,
        approverTitle: params.approverTitle,
        tokenHash,
        expiresAt,
      },
    });

    return currentMemo;
  });

  const showDevLink =
    process.env.NODE_ENV !== "production" && !isSmtpConfigured();

  return {
    rawToken,
    ...(showDevLink ? { devApprovalUrl: `/approve/${rawToken}` } : {}),
    params,
    memo,
  };
}

export async function dispatchStepApprovalEmail(
  prepared: PreparedStepDispatch
): Promise<EmailSendResult> {
  const { rawToken, params, memo } = prepared;
  try {
    const masterData = await getMasterDataCached();
    const approversList = resolveApproversFromMemo(memo);
    const totalSteps = approversList.length;
    const formattedApproverTitle = formatApproverTitleWithName(
      params.approverTitle,
      resolveApproverDisplayName(
        { title: params.approverTitle, email: params.approverEmail },
        masterData.approvers,
        memo.cluster
      )
    );
    const priorApprovals = approversList
      .filter(
        (a): a is { step: number; title: string; email: string; approvedAt: Date } =>
          a.step < params.step && a.approvedAt !== null
      )
      .map((a) => ({
        step: a.step,
        title: formatApproverTitleWithName(
          a.title,
          resolveApproverDisplayName(a, masterData.approvers, memo.cluster)
        ),
        approvedAt: a.approvedAt,
      }));

    const baseUrl = getAppBaseUrl();
    const emailResult = await sendApprovalRequestEmail({
      to: params.approverEmail,
      approverTitle: formattedApproverTitle,
      step: params.step,
      totalSteps,
      memo: {
        nomorSurat: memo.nomorSurat,
        divisi: memo.divisi,
        cluster: memo.cluster,
        tanggalSurat: memo.tanggalSurat,
        suratDitujukan: memo.suratDitujukan,
        suratDari: memo.suratDari,
        perihalSurat: memo.perihalSurat,
        pengantar: memo.pengantar,
        kategoriBiaya: memo.kategoriBiaya,
        totalBiaya: memo.totalBiaya.toString(),
        isiTujuan: memo.isiTujuan,
        createdByName: memo.createdByName,
        approver1Title: memo.approver1Title,
        approver1ApprovedAt: memo.approver1ApprovedAt,
        approver2Title: memo.approver2Title,
        approver2ApprovedAt: memo.approver2ApprovedAt,
        priorApprovals,
        attachmentNames: memo.attachments.map((a) => a.fileName),
        attachments: memo.attachments.map((a) => ({
          fileName: a.fileName,
          url: buildSignedAttachmentUrl(baseUrl, a.id, memo.id, { view: true }),
        })),
      },
      rawToken,
      companyName: params.companyName,
      isReminder: params.isReminder,
      isResubmission: params.isResubmission,
    });

    await prisma.approvalLog.create({
      data: {
        memoId: params.memoId,
        step: params.step,
        actorName: "Sistem Email",
        actorEmail: params.approverEmail,
        action: emailResult.sent ? LogAction.EMAIL_SENT : LogAction.EMAIL_FAILED,
        note: emailResult.sent
          ? `Email persetujuan tahap ${params.step} terkirim ke ${params.approverEmail}.`
          : emailResult.reason ?? "Email tidak terkirim.",
      },
    });

    invalidateMemosCache();
    return emailResult;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Gagal mengirim email di latar belakang.";
    console.error("Background email dispatch failed:", reason);
    try {
      await prisma.approvalLog.create({
        data: {
          memoId: params.memoId,
          step: params.step,
          actorName: "Sistem Email",
          actorEmail: params.approverEmail,
          action: LogAction.EMAIL_FAILED,
          note: reason,
        },
      });
    } catch {
      // Ignore secondary log write failure
    }
    return { sent: false, skipped: false, reason };
  }
}

export async function issueStepTokenAndDispatchEmail(
  params: StepDispatchParams
): Promise<{ emailResult: EmailSendResult; devApprovalUrl?: string }> {
  const prepared = await issueApprovalToken(params);
  const emailResult = await dispatchStepApprovalEmail(prepared);
  return {
    emailResult,
    ...(prepared.devApprovalUrl ? { devApprovalUrl: prepared.devApprovalUrl } : {}),
  };
}

export function buildDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}
