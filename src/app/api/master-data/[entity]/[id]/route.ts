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
  parseBigIntId,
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ entity: string; id: string }> }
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

  const { entity: rawEntity, id: rawId } = await context.params;
  const entity = parseMasterEntity(rawEntity);
  const id = parseBigIntId(rawId);
  if (!entity || !id) {
    return NextResponse.json(
      { error: "Parameter Data Master tidak valid." },
      { status: 400 }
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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Format data permintaan tidak valid." },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);

  try {
    if (entity === "clusters") {
      const existing = await prisma.masterCluster.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Data cluster tidak ditemukan." },
          { status: 404 }
        );
      }
      const parsed = masterClusterSchema.safeParse({
        name: body.name ?? existing.name,
        isActive: body.isActive ?? existing.isActive,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data cluster tidak valid." },
          { status: 400 }
        );
      }

      if (existing.isActive && parsed.data.isActive === false) {
        const activeCount = await prisma.masterCluster.count({
          where: { isActive: true },
        });
        if (activeCount <= 1) {
          return NextResponse.json(
            { error: "Minimal harus ada satu pilihan aktif." },
            { status: 409 }
          );
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.masterCluster.update({
          where: { id },
          data: {
            name: parsed.data.name,
            isActive: parsed.data.isActive ?? existing.isActive,
            sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
          },
        });
        if (parsed.data.name !== existing.name) {
          await tx.masterApprover.updateMany({
            where: { clusterName: existing.name },
            data: { clusterName: parsed.data.name },
          });
        }
        return saved;
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_UPDATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Cluster: ${updated.name}`,
        summary: `Memperbarui cluster "${updated.name}" (${updated.isActive ? "Aktif" : "Nonaktif"}).`,
        ipAddress: clientIp,
      });
      return NextResponse.json({
        item: {
          id: updated.id.toString(),
          name: updated.name,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
      });
    }

    if (entity === "scopes") {
      const existing = await prisma.masterScope.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Data lingkup tidak ditemukan." },
          { status: 404 }
        );
      }
      const parsed = masterScopeSchema.safeParse({
        name: body.name ?? existing.name,
        isActive: body.isActive ?? existing.isActive,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data lingkup tidak valid." },
          { status: 400 }
        );
      }

      if (existing.isActive && parsed.data.isActive === false) {
        const activeCount = await prisma.masterScope.count({
          where: { isActive: true },
        });
        if (activeCount <= 1) {
          return NextResponse.json(
            { error: "Minimal harus ada satu pilihan aktif." },
            { status: 409 }
          );
        }
      }

      const updated = await prisma.masterScope.update({
        where: { id },
        data: {
          name: parsed.data.name,
          isActive: parsed.data.isActive ?? existing.isActive,
          sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_UPDATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Lingkup: ${updated.name}`,
        summary: `Memperbarui lingkup "${updated.name}" (${updated.isActive ? "Aktif" : "Nonaktif"}).`,
        ipAddress: clientIp,
      });
      return NextResponse.json({
        item: {
          id: updated.id.toString(),
          name: updated.name,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
      });
    }

    if (entity === "cost-categories") {
      const existing = await prisma.masterCostCategory.findUnique({
        where: { id },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Kategori biaya tidak ditemukan." },
          { status: 404 }
        );
      }
      const parsed = masterCostCategorySchema.safeParse({
        code: body.code !== undefined ? body.code : existing.code,
        name: body.name ?? existing.name,
        isActive: body.isActive ?? existing.isActive,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      });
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
      const updated = await prisma.masterCostCategory.update({
        where: { id },
        data: {
          code: parsed.data.code,
          name: parsed.data.name,
          value,
          isActive: parsed.data.isActive ?? existing.isActive,
          sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_UPDATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: updated.value,
        summary: `Memperbarui kategori biaya "${updated.value}" (${updated.isActive ? "Aktif" : "Nonaktif"}).`,
        ipAddress: clientIp,
      });
      return NextResponse.json({
        item: {
          id: updated.id.toString(),
          code: updated.code,
          name: updated.name,
          value: updated.value,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
      });
    }

    if (entity === "units") {
      const existing = await prisma.masterUnit.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Data unit tidak ditemukan." },
          { status: 404 }
        );
      }
      const parsed = masterUnitSchema.safeParse({
        name: body.name ?? existing.name,
        kind: body.kind ?? existing.kind,
        isActive: body.isActive ?? existing.isActive,
        sortOrder: body.sortOrder ?? existing.sortOrder,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Data unit tidak valid." },
          { status: 400 }
        );
      }
      const updated = await prisma.masterUnit.update({
        where: { id },
        data: {
          name: parsed.data.name,
          kind: parsed.data.kind,
          isActive: parsed.data.isActive ?? existing.isActive,
          sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
        },
      });
      invalidateMasterDataCache();
      await recordAuditLog({
        category: "MASTER_DATA",
        action: "MASTER_UPDATED",
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        targetLabel: `Unit: ${updated.name}`,
        summary: `Memperbarui divisi/unit "${updated.name}" (${updated.isActive ? "Aktif" : "Nonaktif"}).`,
        ipAddress: clientIp,
      });
      return NextResponse.json({
        item: {
          id: updated.id.toString(),
          name: updated.name,
          kind: updated.kind,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
      });
    }

    // approvers
    const existing = await prisma.masterApprover.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Data atasan tidak ditemukan." },
        { status: 404 }
      );
    }

    const parsed = masterApproverSchema.safeParse({
      step: body.step ?? existing.step,
      clusterName:
        body.clusterName !== undefined ? body.clusterName : existing.clusterName,
      title: body.title ?? existing.title,
      name: body.name !== undefined ? body.name : existing.name,
      email: body.email !== undefined ? body.email : existing.email,
      isDefault: body.isDefault ?? existing.isDefault,
      isActive: body.isActive ?? existing.isActive,
      sortOrder: body.sortOrder ?? existing.sortOrder,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data atasan tidak valid." },
        { status: 400 }
      );
    }

    const clusterName = parsed.data.clusterName.trim();
    const isDefault = parsed.data.isDefault ?? existing.isDefault;
    const isActive = isDefault ? true : (parsed.data.isActive ?? existing.isActive);
    const shouldSyncSettings =
      isDefault && (clusterName === "" || clusterName === "Head Office");

    const updated = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.masterApprover.updateMany({
          where: {
            step: parsed.data.step,
            clusterName,
            isDefault: true,
            id: { not: id },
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

      return tx.masterApprover.update({
        where: { id },
        data: {
          step: parsed.data.step,
          clusterName,
          title: parsed.data.title,
          name: parsed.data.name,
          email: parsed.data.email,
          isDefault,
          isActive,
          sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
        },
      });
    });

    invalidateMasterDataCache();
    if (shouldSyncSettings) invalidateAppSettingsCache();

    await recordAuditLog({
      category: "MASTER_DATA",
      action: "MASTER_UPDATED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: `${updated.title} (${clusterName || "Umum"})`,
      summary: `Memperbarui Atasan Tahap ${updated.step} "${updated.title}" untuk ${clusterName || "Semua Cluster"}${updated.email ? ` (${updated.email})` : ""}${updated.isDefault ? " [Bawaan]" : ""}.`,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      item: {
        id: updated.id.toString(),
        step: updated.step,
        clusterName: updated.clusterName,
        title: updated.title,
        name: updated.name,
        email: updated.email,
        isDefault: updated.isDefault,
        isActive: updated.isActive,
        sortOrder: updated.sortOrder,
      },
    });
  } catch (error) {
    return handleMasterDbError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ entity: string; id: string }> }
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

  const { entity: rawEntity, id: rawId } = await context.params;
  const entity = parseMasterEntity(rawEntity);
  const id = parseBigIntId(rawId);
  if (!entity || !id) {
    return NextResponse.json(
      { error: "Parameter Data Master tidak valid." },
      { status: 400 }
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

  const clientIp = getClientIp(request);

  try {
    let deletedLabel = "";
    if (entity === "clusters") {
      const existing = await prisma.masterCluster.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Data cluster tidak ditemukan." },
          { status: 404 }
        );
      }
      if (existing.isActive) {
        const activeCount = await prisma.masterCluster.count({
          where: { isActive: true },
        });
        if (activeCount <= 1) {
          return NextResponse.json(
            { error: "Minimal harus ada satu pilihan aktif." },
            { status: 409 }
          );
        }
      }
      deletedLabel = `Cluster: ${existing.name}`;
      await prisma.masterCluster.delete({ where: { id } });
    } else if (entity === "scopes") {
      const existing = await prisma.masterScope.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Data lingkup tidak ditemukan." },
          { status: 404 }
        );
      }
      if (existing.isActive) {
        const activeCount = await prisma.masterScope.count({
          where: { isActive: true },
        });
        if (activeCount <= 1) {
          return NextResponse.json(
            { error: "Minimal harus ada satu pilihan aktif." },
            { status: 409 }
          );
        }
      }
      deletedLabel = `Lingkup: ${existing.name}`;
      await prisma.masterScope.delete({ where: { id } });
    } else if (entity === "cost-categories") {
      const existing = await prisma.masterCostCategory.findUnique({ where: { id } });
      deletedLabel = existing?.value ?? `Kategori #${id.toString()}`;
      await prisma.masterCostCategory.delete({ where: { id } });
    } else if (entity === "units") {
      const existing = await prisma.masterUnit.findUnique({ where: { id } });
      deletedLabel = `Unit: ${existing?.name ?? id.toString()}`;
      await prisma.masterUnit.delete({ where: { id } });
    } else {
      const existing = await prisma.masterApprover.findUnique({ where: { id } });
      deletedLabel = existing
        ? `${existing.title} (${existing.clusterName || "Umum"})`
        : `Atasan #${id.toString()}`;
      await prisma.masterApprover.delete({ where: { id } });
    }

    invalidateMasterDataCache();
    await recordAuditLog({
      category: "MASTER_DATA",
      action: "MASTER_DELETED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: deletedLabel,
      summary: `Menghapus item Data Master "${deletedLabel}".`,
      ipAddress: clientIp,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleMasterDbError(error);
  }
}
