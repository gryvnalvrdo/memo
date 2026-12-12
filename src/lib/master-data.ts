import { MemoStatus } from "@prisma/client";
import { revalidateTag, unstable_cache } from "next/cache";
import { prisma, withDbRetry } from "@/lib/prisma";
import {
  serializeMemoRow,
  serializeNotification,
  serializeSettings,
} from "@/lib/serializers";

export interface MasterClusterItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface MasterScopeItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface MasterCostCategoryItem {
  id: string;
  code: string;
  name: string;
  value: string;
  isActive: boolean;
  sortOrder: number;
}

export interface MasterUnitItem {
  id: string;
  name: string;
  kind: string;
  isActive: boolean;
  sortOrder: number;
}

export interface MasterApproverItem {
  id: string;
  step: number;
  clusterName: string;
  title: string;
  name: string;
  email: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface MasterDataBundle {
  clusters: MasterClusterItem[];
  scopes: MasterScopeItem[];
  costCategories: MasterCostCategoryItem[];
  units: MasterUnitItem[];
  approvers: MasterApproverItem[];
}

export const getMasterDataCached = unstable_cache(
  async (): Promise<MasterDataBundle> =>
    withDbRetry(async () => {
      const rows = await prisma.$queryRaw<Array<{ payload: MasterDataBundle }>>`
        SELECT json_build_object(
          'clusters', COALESCE((
            SELECT json_agg(json_build_object(
              'id', c."id"::text,
              'name', c."name",
              'isActive', c."isActive",
              'sortOrder', c."sortOrder"
            ) ORDER BY c."sortOrder" ASC, c."id" ASC)
            FROM "MasterCluster" c
          ), '[]'::json),
          'scopes', COALESCE((
            SELECT json_agg(json_build_object(
              'id', s."id"::text,
              'name', s."name",
              'isActive', s."isActive",
              'sortOrder', s."sortOrder"
            ) ORDER BY s."sortOrder" ASC, s."id" ASC)
            FROM "MasterScope" s
          ), '[]'::json),
          'costCategories', COALESCE((
            SELECT json_agg(json_build_object(
              'id', cat."id"::text,
              'code', cat."code",
              'name', cat."name",
              'value', cat."value",
              'isActive', cat."isActive",
              'sortOrder', cat."sortOrder"
            ) ORDER BY cat."sortOrder" ASC, cat."id" ASC)
            FROM "MasterCostCategory" cat
          ), '[]'::json),
          'units', COALESCE((
            SELECT json_agg(json_build_object(
              'id', u."id"::text,
              'name', u."name",
              'kind', u."kind",
              'isActive', u."isActive",
              'sortOrder', u."sortOrder"
            ) ORDER BY u."sortOrder" ASC, u."id" ASC)
            FROM "MasterUnit" u
          ), '[]'::json),
          'approvers', COALESCE((
            SELECT json_agg(json_build_object(
              'id', a."id"::text,
              'step', a."step",
              'clusterName', a."clusterName",
              'title', a."title",
              'name', a."name",
              'email', a."email",
              'isDefault', a."isDefault",
              'isActive', a."isActive",
              'sortOrder', a."sortOrder"
            ) ORDER BY a."clusterName" ASC, a."step" ASC, a."sortOrder" ASC, a."id" ASC)
            FROM "MasterApprover" a
          ), '[]'::json)
        ) AS payload
      `;

      const payload = rows[0]?.payload;
      return {
        clusters: payload?.clusters ?? [],
        scopes: payload?.scopes ?? [],
        costCategories: payload?.costCategories ?? [],
        units: payload?.units ?? [],
        approvers: payload?.approvers ?? [],
      };
    }),
  ["master-data-v1"],
  { revalidate: 300, tags: ["master-data"] }
);

export async function getActiveMasterDataCached(): Promise<MasterDataBundle> {
  const all = await getMasterDataCached();
  return {
    clusters: all.clusters.filter((c) => c.isActive),
    scopes: all.scopes.filter((s) => s.isActive),
    costCategories: all.costCategories.filter((c) => c.isActive),
    units: all.units.filter((u) => u.isActive),
    approvers: all.approvers.filter((a) => a.isActive),
  };
}

export const getAppSettingsCached = unstable_cache(
  async () =>
    withDbRetry(async () => {
      const existing = await prisma.appSetting.findUnique({ where: { id: 1 } });
      if (existing) return serializeSettings(existing);

      const created = await prisma.appSetting.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1 },
      });
      return serializeSettings(created);
    }),
  ["app-settings-v2"],
  { revalidate: 300, tags: ["app-settings"] }
);

export function invalidateMasterDataCache() {
  revalidateTag("master-data");
}

export function invalidateAppSettingsCache() {
  revalidateTag("app-settings");
}

export const getTopNotificationsCached = unstable_cache(
  async () =>
    withDbRetry(async () => {
      const [notifications, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        prisma.notification.count({
          where: { isRead: false },
        }),
      ]);

      return {
        notifications: notifications.map(serializeNotification),
        unreadCount,
      };
    }),
  ["notifications-top25-v1"],
  { revalidate: 30, tags: ["notifications"] }
);

export function invalidateNotificationsCache() {
  revalidateTag("notifications");
}

export const getMemoCounterCached = unstable_cache(
  async (): Promise<number> =>
    withDbRetry(async () => {
      const counter = await prisma.memoCounter.findUnique({ where: { id: 1 } });
      return counter?.lastNumber ?? 0;
    }),
  ["memo-counter-v1"],
  { revalidate: 30, tags: ["memo-counter"] }
);

export function invalidateMemoCounterCache() {
  revalidateTag("memo-counter");
}

export const getDashboardSnapshotCached = unstable_cache(
  async () =>
    withDbRetry(async () => {
      const [memos, groupedCounts] = await Promise.all([
        prisma.memo.findMany({
          select: {
            id: true,
            nomorSurat: true,
            cluster: true,
            tanggalSurat: true,
            suratDitujukan: true,
            suratDari: true,
            perihalSurat: true,
            totalBiaya: true,
            status: true,
            currentApprovalStep: true,
            lastRevisionNote: true,
            lastRevisionBy: true,
            updatedAt: true,
          },
          orderBy: [{ updatedAt: "desc" }],
          take: 200,
        }),
        prisma.memo.groupBy({
          by: ["status"],
          _count: { _all: true },
        }),
      ]);

      const sorted = [...memos].sort((a, b) => {
        const aRev = a.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
        const bRev = b.status === MemoStatus.REVISION_REQUESTED ? 0 : 1;
        if (aRev !== bRev) return aRev - bRev;
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });

      const countMap = new Map<MemoStatus, number>();
      for (const row of groupedCounts) {
        countMap.set(row.status, row._count._all);
      }

      const draft = countMap.get(MemoStatus.DRAFT) ?? 0;
      const revision = countMap.get(MemoStatus.REVISION_REQUESTED) ?? 0;
      const pending1 = countMap.get(MemoStatus.PENDING_APPROVAL_1) ?? 0;
      const pending2 = countMap.get(MemoStatus.PENDING_APPROVAL_2) ?? 0;
      const pending3 = countMap.get(MemoStatus.PENDING_APPROVAL_3) ?? 0;
      const pendingMore = countMap.get(MemoStatus.PENDING_APPROVAL) ?? 0;
      const approved = countMap.get(MemoStatus.APPROVED) ?? 0;
      const rejected = countMap.get(MemoStatus.REJECTED) ?? 0;
      const total =
        draft +
        revision +
        pending1 +
        pending2 +
        pending3 +
        pendingMore +
        approved +
        rejected;

      return {
        initialMemos: sorted.map(serializeMemoRow),
        initialCounts: {
          total,
          needAction: draft + revision,
          revision,
          draft,
          pending1,
          pending2,
          pending3: pending3 + pendingMore,
          approved,
          rejected,
        },
      };
    }),
  ["dashboard-memos-v1"],
  { revalidate: 30, tags: ["memos"] }
);

export function invalidateMemosCache() {
  revalidateTag("memos");
}

export const getUsersListCached = unstable_cache(
  async () =>
    withDbRetry(async () => {
      const users = await prisma.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      return users.map((u) => ({
        id: u.id.toString(),
        email: u.email,
        name: u.name,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
      }));
    }),
  ["users-list-v1"],
  { revalidate: 60, tags: ["users-list"] }
);

export function invalidateUsersListCache() {
  revalidateTag("users-list");
}
