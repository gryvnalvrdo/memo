import { MemoStatus } from "@prisma/client";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { ApprovalActionClient } from "@/components/ApprovalActionClient";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/security";
import { serializeMemo } from "@/lib/serializers";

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
    <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4 py-12">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
          {icon === "used" ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          ) : icon === "expired" ? (
            <Clock className="h-6 w-6 text-amber-600" />
          ) : (
            <AlertCircle className="h-6 w-6 text-rose-600" />
          )}
        </div>
        <h1 className="text-base font-semibold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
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
    prisma.appSetting.findUnique({ where: { id: 1 } }),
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

  const expectedStatus =
    tokenRow.step === 1
      ? MemoStatus.PENDING_APPROVAL_1
      : MemoStatus.PENDING_APPROVAL_2;

  if (tokenRow.revokedAt || tokenRow.memo.status !== expectedStatus) {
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
      companyName={settings?.companyName ?? "PT. GMM"}
      step={tokenRow.step}
      approverTitle={tokenRow.approverTitle}
      memo={serializeMemo(tokenRow.memo)}
      initialIntent={resolvedSearch.intent}
    />
  );
}
