import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getRecentAuditLogsCached, serializeAuditLogRow } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { prisma, withDbRetry } from "@/lib/prisma";

const VALID_CATEGORIES = new Set([
  "AUTH",
  "MEMO",
  "MASTER_DATA",
  "SETTINGS",
  "USERS",
]);

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan melihat Log Aktivitas." },
      { status: 403 }
    );
  }

  const category = request.nextUrl.searchParams.get("category")?.trim() ?? "ALL";
  const search = (request.nextUrl.searchParams.get("search")?.trim() ?? "").slice(
    0,
    120
  );

  if ((category === "ALL" || !VALID_CATEGORIES.has(category)) && !search) {
    const bundle = await getRecentAuditLogsCached();
    return NextResponse.json(bundle, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const where: Prisma.AuditLogWhereInput = {};
  if (VALID_CATEGORIES.has(category)) {
    where.category = category;
  }
  if (search) {
    where.OR = [
      { actorName: { contains: search, mode: "insensitive" } },
      { actorEmail: { contains: search, mode: "insensitive" } },
      { targetLabel: { contains: search, mode: "insensitive" } },
      { summary: { contains: search, mode: "insensitive" } },
      { action: { contains: search, mode: "insensitive" } },
    ];
  }

  const [rows, bundle] = await Promise.all([
    withDbRetry(() =>
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 200,
      })
    ),
    getRecentAuditLogsCached(),
  ]);

  return NextResponse.json(
    {
      logs: rows.map(serializeAuditLogRow),
      counts: bundle.counts,
    },
    {
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
