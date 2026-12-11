import { notFound, redirect } from "next/navigation";
import { MemoStatus } from "@prisma/client";
import { MemoForm } from "@/components/MemoForm";
import { getSessionUser } from "@/lib/auth";
import {
  getActiveMasterDataCached,
  getAppSettingsCached,
} from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { serializeMemo } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function EditMemoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");

  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const [memo, settings, masterData] = await Promise.all([
    prisma.memo.findUnique({
      where: { id: BigInt(id) },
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
    }),
    getAppSettingsCached(),
    getActiveMasterDataCached(),
  ]);

  if (!memo) notFound();

  if (
    memo.status !== MemoStatus.DRAFT &&
    memo.status !== MemoStatus.REVISION_REQUESTED
  ) {
    redirect(`/memos/${id}`);
  }

  return (
    <MemoForm
      mode="edit"
      userRole={user?.role ?? "HRD"}
      nextSequenceNumber={memo.sequenceNumber}
      memoPrefix={settings.memoPrefix}
      defaultDivision={settings.defaultDivision}
      companyName={settings.companyName}
      closingText={settings.closingText}
      creatorName={memo.createdByName || user?.name || "Admin HRD"}
      defaultApprovers={{
        approver1Title: settings.approver1Title,
        approver1Email: settings.approver1Email,
        approver2Title: settings.approver2Title,
        approver2Email: settings.approver2Email,
        approver3Title: "",
        approver3Email: "",
      }}
      masterData={masterData}
      initialMemo={serializeMemo(memo)}
    />
  );
}
