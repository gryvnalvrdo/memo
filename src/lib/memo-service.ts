import { LogAction, Prisma } from "@prisma/client";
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
  attachment: (FileValidationResult & { buffer: Buffer }) | null;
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
    approver1Title: getString("approver1Title"),
    approver1Email: getString("approver1Email"),
    approver2Title: getString("approver2Title"),
    approver2Email: getString("approver2Email"),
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

  if (submitNow) {
    if (!parsed.data.approver1Email || !parsed.data.approver2Email) {
      return {
        ok: false,
        error:
          "Email Atasan 1 dan Atasan 2 wajib diisi sebelum mengirim memo untuk approval.",
      };
    }
  }

  let attachment: (FileValidationResult & { buffer: Buffer }) | null = null;
  const fileEntry = formData.get("lampiran");
  if (fileEntry instanceof File && fileEntry.size > 0) {
    if (fileEntry.size > 5 * 1024 * 1024) {
      return {
        ok: false,
        error: "Ukuran file lampiran melebihi batas maksimal 5 MB.",
      };
    }
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const validated = validateUploadedFile(buffer, fileEntry.type, fileEntry.name);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }
    attachment = { ...validated, buffer };
  }

  return {
    ok: true,
    payload: {
      data: parsed.data,
      submitNow,
      removeAttachment,
      attachment,
    },
  };
}

export async function issueStepTokenAndDispatchEmail(params: {
  memoId: bigint;
  step: 1 | 2;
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

  const emailResult = await sendApprovalRequestEmail({
    to: params.approverEmail,
    approverTitle: params.approverTitle,
    step: params.step,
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
