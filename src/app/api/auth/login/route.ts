import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { createSessionJwt, setSessionCookie } from "@/lib/auth";
import {
  checkRateLimitPersistent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { loginSchema } from "@/lib/validation";

const DUMMY_PASSWORD_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO9u6Q7V9V7dC8o/V5p9zM7M8r.N7V6xG";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const ip = getClientIp(request);
  const limit = await checkRateLimitPersistent(`login:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data permintaan tidak valid." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input login tidak valid." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const emailLimit = await checkRateLimitPersistent(
    `login-email:${email}`,
    10,
    15 * 60 * 1000
  );
  if (!emailLimit.allowed) {
    return NextResponse.json(
      {
        error: `Akun ini sementara dikunci karena terlalu banyak percobaan login gagal. Coba lagi dalam ${emailLimit.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user || !user.isActive) {
    await bcrypt.compare(parsed.data.password, DUMMY_PASSWORD_HASH);
    await recordAuditLog({
      category: "AUTH",
      action: "LOGIN_FAILED",
      actorName: email,
      actorEmail: email,
      targetLabel: email,
      summary: "Percobaan login gagal (akun tidak ditemukan atau nonaktif).",
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "Email atau kata sandi salah." },
      { status: 401 }
    );
  }

  const passwordValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!passwordValid) {
    await recordAuditLog({
      category: "AUTH",
      action: "LOGIN_FAILED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: user.email,
      summary: "Percobaan login gagal (kata sandi salah).",
      ipAddress: ip,
    });
    return NextResponse.json(
      { error: "Email atau kata sandi salah." },
      { status: 401 }
    );
  }

  const jwt = await createSessionJwt({
    userId: user.id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  await setSessionCookie(jwt);

  await recordAuditLog({
    category: "AUTH",
    action: "LOGIN_SUCCESS",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: user.email,
    summary: `Berhasil masuk ke portal HRD sebagai ${user.role === "ADMIN" ? "Admin HRD" : "Staf HRD"}.`,
    ipAddress: ip,
  });

  return NextResponse.json({
    user: {
      id: user.id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    },
  });
}
