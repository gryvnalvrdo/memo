import { notFound, redirect } from "next/navigation";
import { MemoDetailClient } from "@/components/MemoDetailClient";
import { getSessionUser } from "@/lib/auth";
import { resolveApproverDisplayName } from "@/lib/constants";
import { getAppSettingsCached, getMasterDataCached } from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { serializeMemo } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function MemoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ devLink?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login?expired=1");

  const { id } = await params;
  const resolvedSearch = await searchParams;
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
        logs: {
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    getAppSettingsCached(),
    getMasterDataCached(),
  ]);

  if (!memo) notFound();

  const serializedMemo = serializeMemo(memo);
  if (serializedMemo.approvers) {
    serializedMemo.approvers = serializedMemo.approvers.map((a) => ({
      ...a,
      name: resolveApproverDisplayName(a, masterData.approvers, memo.cluster),
    }));
  }

  const safeDevLink =
    process.env.NODE_ENV !== "production" &&
    resolvedSearch.devLink?.startsWith("/approve/")
      ? resolvedSearch.devLink
      : undefined;

  return (
    <MemoDetailClient
      initialMemo={serializedMemo}
      companyName={settings.companyName}
      closingText={memo.closingText || settings.closingText}
      initialDevLink={safeDevLink}
    />
  );
}
