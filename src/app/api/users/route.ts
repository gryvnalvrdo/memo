import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import {
  getUsersListCached,
  invalidateUsersListCache,
} from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { userCreateSchema } from "@/lib/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan mengakses daftar akun." },
      { status: 403 }
    );
  }

  const users = await getUsersListCached();
  return NextResponse.json(
    { users },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan menambahkan akun." },
      { status: 403 }
    );
  }

  const limit = checkRateLimit(
    `users-create:${user.id.toString()}`,
    20,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak permintaan pembuatan akun. Coba lagi dalam ${limit.retryAfterSec} detik.`,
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

  const parsed = userCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." },
      { status: 400 }
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    const created = await prisma.user.create({
      data: {
        email: parsed.data.email.toLowerCase(),
        name: parsed.data.name,
        role: parsed.data.role,
        passwordHash,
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

    invalidateUsersListCache();

    await recordAuditLog({
      category: "USERS",
      action: "USER_CREATED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: created.email,
      summary: `Membuat akun baru "${created.name}" (${created.email}) sebagai ${created.role === "ADMIN" ? "Admin HRD" : "Staf HRD"}.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      {
        user: {
          id: created.id.toString(),
          email: created.email,
          name: created.name,
          role: created.role,
          isActive: created.isActive,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Email tersebut sudah terdaftar." },
        { status: 409 }
      );
    }
    throw err;
  }
}
