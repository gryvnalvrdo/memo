import { LogAction, Prisma } from "@prisma/client";
import { getTotalApprovalSteps } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { isSmtpConfigured, sendApprovalRequestEmail, type EmailSendResult } from "@/lib/email";
import {
  generateOpaqueToken,
  hashToken,
  validateUploadedFile,
  type FileValidationResult,
} from "@/lib/security";
import { memoInputSchema } from "@/lib/validation";

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ParsedMemoPayload {
  data: ReturnType<typeof memoInputSchema.parse>;
  submitNow: boolean;
  removeAttachment: boolean;
  removeAttachmentIds: bigint[];
  attachments: Array<FileValidationResult & { buffer: Buffer }>;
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
    createdByName: getString("createdByName"),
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

  const submitNow = getString("submitNow") === "true";
  const removeAttachment = getString("removeAttachment") === "true";
  const removeAttachmentIds = parseRemoveAttachmentIds(
    getString("removeAttachmentIds")
  );

  if (submitNow) {
    if (!parsed.data.approver1Email || !parsed.data.approver2Email) {
      return {
        ok: false,
        error:
          "Email Atasan 1 dan Atasan 2 wajib diisi sebelum mengirim memo untuk approval.",
      };
    }
    if (parsed.data.approver3Title && !parsed.data.approver3Email) {
      return {
        ok: false,
        error:
          "Email Atasan 3 wajib diisi sebelum mengirim memo untuk approval.",
      };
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
      submitNow,
      removeAttachment,
      removeAttachmentIds,
      attachments,
    },
  };
}

export async function issueStepTokenAndDispatchEmail(params: {
  memoId: bigint;
  step: 1 | 2 | 3;
  approverEmail: string;
  approverTitle: string;
  companyName: string;
  isReminder?: boolean;
  isResubmission?: boolean;
}): Promise<{ emailResult: EmailSendResult; devApprovalUrl?: string }> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  const memo = await prisma.$transaction(async (tx) => {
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

    return tx.memo.findUniqueOrThrow({
      where: { id: params.memoId },
      include: {
        attachments: {
          select: { fileName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  });

  const totalSteps = getTotalApprovalSteps(memo);

  const emailResult = await sendApprovalRequestEmail({
    to: params.approverEmail,
    approverTitle: params.approverTitle,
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
      attachmentNames: memo.attachments.map((a) => a.fileName),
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

  const showDevLink =
    process.env.NODE_ENV !== "production" && !isSmtpConfigured();

  return {
    emailResult,
    ...(showDevLink ? { devApprovalUrl: `/approve/${rawToken}` } : {}),
  };
}

export function buildDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}
