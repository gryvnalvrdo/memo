import { notFound } from "next/navigation";
import { MemoDetailClient } from "@/components/MemoDetailClient";
import { getAppSettingsCached } from "@/lib/master-data";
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
  const { id } = await params;
  const resolvedSearch = await searchParams;
  if (!/^\d+$/.test(id)) notFound();

  const [memo, settings] = await Promise.all([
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
  ]);

  if (!memo) notFound();

  const safeDevLink =
    process.env.NODE_ENV !== "production" &&
    resolvedSearch.devLink?.startsWith("/approve/")
      ? resolvedSearch.devLink
      : undefined;

  return (
    <MemoDetailClient
      initialMemo={serializeMemo(memo)}
      companyName={settings.companyName}
      closingText={memo.closingText || settings.closingText}
      initialDevLink={safeDevLink}
    />
  );
}
