import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { ApprovalActionClient } from "@/components/ApprovalActionClient";
import { getPendingStepFromMemo, isPendingApprovalStatus } from "@/lib/constants";
import { getAppSettingsCached } from "@/lib/master-data";
import { resolveApproversFromMemo } from "@/lib/memo-service";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/security";
import { sanitizeMemoForApprover, serializeMemo } from "@/lib/serializers";

export const dynamic = "force-dynamic";

function TokenStateMessage({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: "used" | "expired" | "invalid";
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f6f4] px-4 py-12">
      <div className="w-full max-w-md rounded-lg border border-[#e5e5e0] bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#fafaf8] border border-[#e5e5e0]">
          {icon === "used" ? (
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-[#1e6f50]" />
          ) : icon === "expired" ? (
            <Clock aria-hidden="true" className="h-5 w-5 text-[#b4690e]" />
          ) : (
            <AlertCircle aria-hidden="true" className="h-5 w-5 text-[#b43c3c]" />
          )}
        </div>
        <h1 className="text-base font-semibold text-[#141517]">{title}</h1>
        <p className="mt-2 text-sm text-[#575b61] leading-relaxed">
          {description}
        </p>
      </div>
    </div>
  );
}

export default async function ApproveTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ intent?: string }>;
}) {
  const { token } = await params;
  const resolvedSearch = await searchParams;

  if (!token || token.length < 20) {
    return (
      <TokenStateMessage
        icon="invalid"
        title="Tautan Tidak Valid"
        description="Tautan persetujuan memo tidak ditemukan atau formatnya tidak lengkap."
      />
    );
  }

  const [tokenRow, settings] = await Promise.all([
    prisma.approvalToken.findUnique({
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
    }),
    getAppSettingsCached(),
  ]);

  if (!tokenRow) {
    return (
      <TokenStateMessage
        icon="invalid"
        title="Tautan Tidak Ditemukan"
        description="Tautan persetujuan ini tidak valid atau sudah tidak tersedia."
      />
    );
  }

  if (tokenRow.usedAt) {
    return (
      <TokenStateMessage
        icon="used"
        title="Keputusan Sudah Tercatat"
        description={`Tautan untuk memo ${tokenRow.memo.nomorSurat} sudah pernah digunakan sebelumnya.`}
      />
    );
  }

  if (tokenRow.expiresAt < new Date()) {
    return (
      <TokenStateMessage
        icon="expired"
        title="Tautan Kedaluwarsa"
        description="Masa berlaku tautan persetujuan ini telah habis. Silakan minta HRD mengirim pengingat baru."
      />
    );
  }

  const isValidPending =
    isPendingApprovalStatus(tokenRow.memo.status) &&
    getPendingStepFromMemo(tokenRow.memo) === tokenRow.step;

  if (tokenRow.revokedAt || !isValidPending) {
    return (
      <TokenStateMessage
        icon="expired"
        title="Tautan Sudah Tidak Berlaku"
        description="Memo ini telah diperbarui atau dikirim ulang oleh HRD. Gunakan tautan email terbaru."
      />
    );
  }

  return (
    <ApprovalActionClient
      token={token}
      companyName={settings.companyName}
      step={tokenRow.step}
      totalSteps={resolveApproversFromMemo(tokenRow.memo).length}
      approverTitle={tokenRow.approverTitle}
      memo={sanitizeMemoForApprover(serializeMemo(tokenRow.memo))}
      initialIntent={resolvedSearch.intent}
    />
  );
}
