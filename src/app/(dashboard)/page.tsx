import { MemoStatus } from "@prisma/client";
import { DashboardClient } from "@/components/DashboardClient";
import { prisma } from "@/lib/prisma";
import { serializeMemo } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [memos, groupedCounts] = await Promise.all([
    prisma.memo.findMany({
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
      orderBy: [{ updatedAt: "desc" }],
      take: 200,
    }),
    prisma.memo.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  memos.sort((a, b) => {
    const aRev = a.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
    const bRev = b.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
    if (aRev !== bRev) return aRev - bRev;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  const countMap = new Map<MemoStatus, number>();
  for (const row of groupedCounts) {
    countMap.set(row.status, row._count._all);
  }

  const revision = countMap.get(MemoStatus.REVISION_REQUESTED) ?? 0;
  const draft = countMap.get(MemoStatus.DRAFT) ?? 0;
  const pending1 = countMap.get(MemoStatus.PENDING_APPROVAL_1) ?? 0;
  const pending2 = countMap.get(MemoStatus.PENDING_APPROVAL_2) ?? 0;
  const approved = countMap.get(MemoStatus.APPROVED) ?? 0;
  const rejected = countMap.get(MemoStatus.REJECTED) ?? 0;

  return (
    <DashboardClient
      initialMemos={memos.map((m) => serializeMemo(m))}
      initialCounts={{
        total: revision + draft + pending1 + pending2 + approved + rejected,
        needAction: revision + draft,
        revision,
        draft,
        pending1,
        pending2,
        approved,
        rejected,
      }}
    />
  );
}
