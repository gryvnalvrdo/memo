import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import {
  invalidateAppSettingsCache,
  invalidateMasterDataCache,
} from "@/lib/master-data";
import {
  buildCostCategoryValue,
  handleMasterDbError,
  parseMasterEntity,
  syncDefaultApproverToSettings,
} from "@/lib/master-data-api";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import {
  masterApproverSchema,
  masterClusterSchema,
  masterCostCategorySchema,
  masterScopeSchema,
  masterUnitSchema,
} from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Tidak terautentikasi." },
      { status: 401 }
    );
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan melakukan perubahan Data Master." },
      { status: 403 }
    );
  }

  const { entity: rawEntity } = await context.params;
  const entity = parseMasterEntity(rawEntity);
  if (!entity) {
    return NextResponse.json(
      { error: "Jenis Data Master tidak ditemukan." },
      { status: 404 }
    );
  }

  const limit = checkRateLimit(
    `master:${user.id.toString()}`,
    60,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak perubahan Data Master. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format data permintaan tidak valid." },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);

  try {
    if (entity === "clusters") {
      const parsed = masterClusterSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data cluster tidak valid." },
          { status: 400 }
        );
      }
      const maxSort = await prisma.masterCluster.aggregate({
        _max: { sortOrder: true },
      });
      const created = await prisma.masterCluster.create({
        data: {
          name: parsed.data.name,
          isActive: parsed.data.isActive ?? true,
          sortOrder: parsed.data.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_CREATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Cluster: ${created.name}`,
        summary: `Menambahkan cluster baru "${created.name}".`,
        ipAddress: clientIp,
      });
      return NextResponse.json(
        {
          item: {
            id: created.id.toString(),
            name: created.name,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
        { status: 201 }
      );
    }

    if (entity === "scopes") {
      const parsed = masterScopeSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data lingkup tidak valid." },
          { status: 400 }
        );
      }
      const maxSort = await prisma.masterScope.aggregate({
        _max: { sortOrder: true },
      });
      const created = await prisma.masterScope.create({
        data: {
          name: parsed.data.name,
          isActive: parsed.data.isActive ?? true,
          sortOrder: parsed.data.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_CREATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Lingkup: ${created.name}`,
        summary: `Menambahkan lingkup surat "${created.name}".`,
        ipAddress: clientIp,
      });
      return NextResponse.json(
        {
          item: {
            id: created.id.toString(),
            name: created.name,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
        { status: 201 }
      );
    }

    if (entity === "cost-categories") {
      const parsed = masterCostCategorySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error:
              parsed.error.issues[0]?.message ?? "Data kategori biaya tidak valid.",
          },
          { status: 400 }
        );
      }
      const value = buildCostCategoryValue(parsed.data.code, parsed.data.name);
      const maxSort = await prisma.masterCostCategory.aggregate({
        _max: { sortOrder: true },
      });
      const created = await prisma.masterCostCategory.create({
        data: {
          code: parsed.data.code,
          name: parsed.data.name,
          value,
          isActive: parsed.data.isActive ?? true,
          sortOrder: parsed.data.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_CREATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: created.value,
        summary: `Menambahkan kategori biaya "${created.value}".`,
        ipAddress: clientIp,
      });
      return NextResponse.json(
        {
          item: {
            id: created.id.toString(),
            code: created.code,
            name: created.name,
            value: created.value,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
        { status: 201 }
      );
    }

    if (entity === "units") {
      const parsed = masterUnitSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data unit tidak valid." },
          { status: 400 }
        );
      }
      const maxSort = await prisma.masterUnit.aggregate({
        _max: { sortOrder: true },
      });
      const created = await prisma.masterUnit.create({
        data: {
          name: parsed.data.name,
          kind: parsed.data.kind,
          isActive: parsed.data.isActive ?? true,
          sortOrder: parsed.data.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_CREATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Unit: ${created.name}`,
        summary: `Menambahkan divisi/unit "${created.name}" (${created.kind}).`,
        ipAddress: clientIp,
      });
      return NextResponse.json(
        {
          item: {
            id: created.id.toString(),
            name: created.name,
            kind: created.kind,
            isActive: created.isActive,
            sortOrder: created.sortOrder,
          },
        },
        { status: 201 }
      );
    }

    // approvers
    const parsed = masterApproverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data atasan tidak valid." },
        { status: 400 }
      );
    }

    const clusterName = parsed.data.clusterName.trim();
    const isDefault = parsed.data.isDefault ?? false;
    const isActive = isDefault ? true : (parsed.data.isActive ?? true);
    const shouldSyncSettings =
      isDefault && (clusterName === "" || clusterName === "Head Office");

    const created = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.masterApprover.updateMany({
          where: {
            step: parsed.data.step,
            clusterName,
            isDefault: true,
          },
          data: { isDefault: false },
        });
        if (shouldSyncSettings) {
          await syncDefaultApproverToSettings(
            tx,
            parsed.data.step,
            parsed.data.title,
            parsed.data.email
          );
        }
      }
      const maxSort = await tx.masterApprover.aggregate({
        _max: { sortOrder: true },
      });
      return tx.masterApprover.create({
        data: {
          step: parsed.data.step,
          clusterName,
          title: parsed.data.title,
          name: parsed.data.name,
          email: parsed.data.email,
          isDefault,
          isActive,
          sortOrder: parsed.data.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
    });

    invalidateMasterDataCache();
    if (shouldSyncSettings) invalidateAppSettingsCache();

    await recordAuditLog({
      category: "MASTER_DATA",
      action: "MASTER_CREATED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: `${created.title} (${clusterName || "Umum"})`,
      summary: `Menambahkan Atasan Tahap ${created.step} "${created.title}" untuk ${clusterName || "Semua Cluster"}${created.email ? ` (${created.email})` : ""}.`,
      ipAddress: clientIp,
    });

    return NextResponse.json(
      {
        item: {
          id: created.id.toString(),
          step: created.step,
          clusterName: created.clusterName,
          title: created.title,
          name: created.name,
          email: created.email,
          isDefault: created.isDefault,
          isActive: created.isActive,
          sortOrder: created.sortOrder,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleMasterDbError(error);
  }
}
