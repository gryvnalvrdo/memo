import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/security";
import { serializeSettings } from "@/lib/serializers";
import { changePasswordSchema, settingsSchema } from "@/lib/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const [settings, counter] = await Promise.all([
    prisma.appSetting.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    }),
    prisma.memoCounter.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, lastNumber: 0 },
    }),
  ]);

  return NextResponse.json({
    settings: serializeSettings(settings),
    nextSequenceNumber: counter.lastNumber + 1,
    smtpConfigured: isSmtpConfigured(),
    gmailUser: process.env.GMAIL_USER?.trim() || "",
    profile: {
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
}

export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Format data permintaan tidak valid." }, { status: 400 });
  }

  if (body.mode === "password") {
    const parsedPwd = changePasswordSchema.safeParse(body);
    if (!parsedPwd.success) {
      return NextResponse.json(
        { error: parsedPwd.error.issues[0]?.message ?? "Input password tidak valid." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
    }

    const ok = await bcrypt.compare(parsedPwd.data.currentPassword, dbUser.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Kata sandi saat ini tidak sesuai." },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsedPwd.data.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ ok: true });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid." },
      { status: 400 }
    );
  }

  const { profileName, ...settingData } = parsed.data;

  const updated = await prisma.$transaction(async (tx) => {
    const savedSettings = await tx.appSetting.upsert({
      where: { id: 1 },
      update: {
        companyName: settingData.companyName,
        memoPrefix: settingData.memoPrefix,
        defaultDivision: settingData.defaultDivision.toUpperCase(),
        approver1Title: settingData.approver1Title,
        approver1Email: settingData.approver1Email,
        approver2Title: settingData.approver2Title,
        approver2Email: settingData.approver2Email,
        closingText: settingData.closingText,
      },
      create: {
        id: 1,
        companyName: settingData.companyName,
        memoPrefix: settingData.memoPrefix,
        defaultDivision: settingData.defaultDivision.toUpperCase(),
        approver1Title: settingData.approver1Title,
        approver1Email: settingData.approver1Email,
        approver2Title: settingData.approver2Title,
        approver2Email: settingData.approver2Email,
        closingText: settingData.closingText,
      },
    });

    if (profileName && profileName.trim() !== user.name) {
      await tx.user.update({
        where: { id: user.id },
        data: { name: profileName.trim() },
      });
    }

    return savedSettings;
  });

  return NextResponse.json({
    settings: serializeSettings(updated),
    profileName: profileName?.trim() || user.name,
  });
}
