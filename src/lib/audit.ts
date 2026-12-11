import { revalidateTag, unstable_cache } from "next/cache";
import { prisma, withDbRetry } from "@/lib/prisma";

export type AuditCategory =
  | "AUTH"
  | "MEMO"
  | "MASTER_DATA"
  | "SETTINGS"
  | "USERS";

export interface SerializedAuditLog {
  id: string;
  category: string;
  action: string;
  actorId: string | null;
  actorName: string;
  actorEmail: string | null;
  actorRole: string | null;
  targetLabel: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogCounts {
  all: number;
  auth: number;
  memo: number;
  masterData: number;
  settings: number;
  users: number;
}

export interface AuditLogBundle {
  logs: SerializedAuditLog[];
  counts: AuditLogCounts;
}

export function invalidateAuditLogsCache() {
  revalidateTag("audit-logs");
}

export async function recordAuditLog(input: {
  category: AuditCategory;
  action: string;
  actorId?: bigint | string | null;
  actorName: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  targetLabel?: string | null;
  summary: string;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    let parsedActorId: bigint | null = null;
    if (typeof input.actorId === "bigint") {
      parsedActorId = input.actorId;
    } else if (
      typeof input.actorId === "string" &&
      /^\d+$/.test(input.actorId)
    ) {
      parsedActorId = BigInt(input.actorId);
    }

    await prisma.auditLog.create({
      data: {
        category: input.category,
        action: input.action.slice(0, 60),
        actorId: parsedActorId,
        actorName: input.actorName.slice(0, 120) || "Sistem",
        actorEmail: input.actorEmail ? input.actorEmail.slice(0, 160) : null,
        actorRole: input.actorRole ? input.actorRole.slice(0, 30) : null,
        targetLabel: input.targetLabel ? input.targetLabel.slice(0, 160) : null,
        summary: input.summary.slice(0, 500),
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
      },
    });
    invalidateAuditLogsCache();
  } catch {
    // Jangan pernah gagalkan aksi utama bila pencatatan audit log mengalami gangguan sementara
  }
}

export function serializeAuditLogRow(row: {
  id: bigint;
  category: string;
  action: string;
  actorId: bigint | null;
  actorName: string;
  actorEmail: string | null;
  actorRole: string | null;
  targetLabel: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: Date;
}): SerializedAuditLog {
  return {
    id: row.id.toString(),
    category: row.category,
    action: row.action,
    actorId: row.actorId ? row.actorId.toString() : null,
    actorName: row.actorName,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole,
    targetLabel: row.targetLabel,
    summary: row.summary,
    ipAddress: row.ipAddress,
    createdAt: row.createdAt.toISOString(),
  };
}

export const getRecentAuditLogsCached = unstable_cache(
  async (): Promise<AuditLogBundle> =>
    withDbRetry(async () => {
      const [rows, grouped] = await Promise.all([
        prisma.auditLog.findMany({
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 200,
        }),
        prisma.auditLog.groupBy({
          by: ["category"],
          _count: { _all: true },
        }),
      ]);

      const map = new Map<string, number>();
      for (const g of grouped) {
        map.set(g.category, g._count._all);
      }

      const auth = map.get("AUTH") ?? 0;
      const memo = map.get("MEMO") ?? 0;
      const masterData = map.get("MASTER_DATA") ?? 0;
      const settings = map.get("SETTINGS") ?? 0;
      const users = map.get("USERS") ?? 0;

      return {
        logs: rows.map(serializeAuditLogRow),
        counts: {
          all: auth + memo + masterData + settings + users,
          auth,
          memo,
          masterData,
          settings,
          users,
        },
      };
    }),
  ["audit-logs-v1"],
  { revalidate: 30, tags: ["audit-logs"] }
);
