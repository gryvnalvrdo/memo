import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser, invalidateAuthUserCache } from "@/lib/auth";
import { invalidateUsersListCache } from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { userUpdateSchema } from "@/lib/validation";

function parseBigIntId(raw: string): bigint | null {
  if (!/^\d+$/.test(raw)) return null;
  try {
    const val = BigInt(raw);
    return val > 0n ? val : null;
  } catch {
    return null;
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const currentUser = await getSessionUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (currentUser.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan mengubah akun pengguna." },
      { status: 403 }
    );
  }

  const limit = checkRateLimit(
    `users-update:${currentUser.id.toString()}`,
    30,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak pembaruan akun. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const targetId = parseBigIntId(id);
  if (!targetId) {
    return NextResponse.json({ error: "ID akun tidak valid." }, { status: 400 });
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

  const parsed = userUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { id: targetId } });
  if (!existing) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  if (targetId === currentUser.id && parsed.data.isActive === false) {
    return NextResponse.json(
      { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
      { status: 409 }
    );
  }

  const becomingNonAdmin =
    existing.role === "ADMIN" &&
    existing.isActive &&
    ((parsed.data.role !== undefined && parsed.data.role !== "ADMIN") ||
      parsed.data.isActive === false);

  if (becomingNonAdmin) {
    const activeAdmins = await prisma.user.count({
      where: { role: "ADMIN", isActive: true },
    });
    if (activeAdmins <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada satu Admin HRD yang aktif." },
        { status: 409 }
      );
    }
  }

  const shouldBumpTokenVersion =
    parsed.data.isActive !== undefined ||
    parsed.data.role !== undefined ||
    Boolean(parsed.data.newPassword);

  const newHash = parsed.data.newPassword
    ? await bcrypt.hash(parsed.data.newPassword, 12)
    : undefined;

  const updated = await prisma.user.update({
    where: { id: targetId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.isActive !== undefined
        ? { isActive: parsed.data.isActive }
        : {}),
      ...(newHash ? { passwordHash: newHash } : {}),
      ...(shouldBumpTokenVersion ? { tokenVersion: { increment: 1 } } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  invalidateAuthUserCache();
  invalidateUsersListCache();

  const changes: string[] = [];
  if (parsed.data.role !== undefined && parsed.data.role !== existing.role) {
    changes.push(`peran -> ${parsed.data.role === "ADMIN" ? "Admin HRD" : "Staf HRD"}`);
  }
  if (
    parsed.data.isActive !== undefined &&
    parsed.data.isActive !== existing.isActive
  ) {
    changes.push(parsed.data.isActive ? "diaktifkan" : "dinonaktifkan");
  }
  if (parsed.data.newPassword) {
    changes.push("sandi direset");
  }
  if (parsed.data.name !== undefined && parsed.data.name !== existing.name) {
    changes.push(`nama -> "${updated.name}"`);
  }

  await recordAuditLog({
    category: "USERS",
    action: "USER_UPDATED",
    actorId: currentUser.id,
    actorName: currentUser.name,
    actorEmail: currentUser.email,
    actorRole: currentUser.role,
    targetLabel: updated.email,
    summary: `Memperbarui akun ${updated.email}${changes.length > 0 ? ` (${changes.join(", ")})` : ""}.`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({
    user: {
      id: updated.id.toString(),
      email: updated.email,
      name: updated.name,
      role: updated.role,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}
