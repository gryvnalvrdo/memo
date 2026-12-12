import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  createSessionJwt,
  getSessionUser,
  invalidateAuthUserCache,
  setSessionCookie,
} from "@/lib/auth";
import { isSmtpConfigured } from "@/lib/email";
import {
  getAppSettingsCached,
  getMemoCounterCached,
  invalidateAppSettingsCache,
  invalidateMemoCounterCache,
  invalidateUsersListCache,
} from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  checkRateLimitPersistent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { serializeSettings } from "@/lib/serializers";
import {
  changePasswordSchema,
  notificationEmailSettingsSchema,
  parseEmailList,
  profileUpdateSchema,
  settingsSchema,
} from "@/lib/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const [settings, lastNumber] = await Promise.all([
    getAppSettingsCached(),
    getMemoCounterCached(),
  ]);

  return NextResponse.json(
    {
      settings,
      nextSequenceNumber: lastNumber + 1,
      smtpConfigured: isSmtpConfigured(),
      gmailUser:
        user.role === "ADMIN" ? process.env.GMAIL_USER?.trim() || "" : "",
      profile: {
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
    {
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}

export async function PATCH(request: NextRequest) {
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

  const limit = checkRateLimit(
    `settings-update:${user.id.toString()}`,
    20,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak perubahan pengaturan. Coba lagi dalam ${limit.retryAfterSec} detik.`,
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

  if (body.mode === "password") {
    const pwdLimit = await checkRateLimitPersistent(
      `password-change:${user.id.toString()}`,
      10,
      15 * 60 * 1000
    );
    if (!pwdLimit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan ubah kata sandi. Coba lagi dalam ${pwdLimit.retryAfterSec} detik.`,
        },
        { status: 429 }
      );
    }

    const parsedPwd = changePasswordSchema.safeParse(body);
    if (!parsedPwd.success) {
      return NextResponse.json(
        { error: parsedPwd.error.issues[0]?.message ?? "Input kata sandi tidak valid." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    const ok = await bcrypt.compare(parsedPwd.data.currentPassword, dbUser.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Kata sandi saat ini tidak sesuai." },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsedPwd.data.newPassword, 12);
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        tokenVersion: true,
      },
    });

    const freshJwt = await createSessionJwt({
      userId: updatedUser.id.toString(),
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      tokenVersion: updatedUser.tokenVersion,
    });
    await setSessionCookie(freshJwt);
    invalidateAuthUserCache();

    await recordAuditLog({
      category: "SETTINGS",
      action: "PASSWORD_CHANGED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: user.email,
      summary: "Mengubah kata sandi akun dan mencabut sesi perangkat lain.",
      ipAddress: clientIp,
    });

    return NextResponse.json({ ok: true });
  }

  if (body.mode === "profile") {
    const parsedProfile = profileUpdateSchema.safeParse(body);
    if (!parsedProfile.success) {
      return NextResponse.json(
        { error: parsedProfile.error.issues[0]?.message ?? "Nama profil tidak valid." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name: parsedProfile.data.name },
      select: { name: true },
    });

    invalidateAuthUserCache();
    invalidateUsersListCache();

    await recordAuditLog({
      category: "SETTINGS",
      action: "PROFILE_UPDATED",
      actorId: user.id,
      actorName: updated.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: user.email,
      summary: `Mengubah nama profil menjadi "${updated.name}".`,
      ipAddress: clientIp,
    });

    return NextResponse.json({ ok: true, profileName: updated.name });
  }

  if (body.mode === "revoke-sessions") {
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        tokenVersion: true,
      },
    });

    const freshJwt = await createSessionJwt({
      userId: updatedUser.id.toString(),
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      tokenVersion: updatedUser.tokenVersion,
    });
    await setSessionCookie(freshJwt);
    invalidateAuthUserCache();

    await recordAuditLog({
      category: "AUTH",
      action: "SESSIONS_REVOKED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: user.email,
      summary: "Mencabut paksa seluruh sesi login di perangkat lain.",
      ipAddress: clientIp,
    });

    return NextResponse.json({ ok: true });
  }

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan mengubah pengaturan sistem." },
      { status: 403 }
    );
  }

  if (body.mode === "notification-email") {
    const parsedNotif = notificationEmailSettingsSchema.safeParse(body);
    if (!parsedNotif.success) {
      return NextResponse.json(
        {
          error:
            parsedNotif.error.issues[0]?.message ??
            "Daftar email notifikasi HRD tidak valid.",
        },
        { status: 400 }
      );
    }

    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const email of parseEmailList(parsedNotif.data.hrdNotificationEmail)) {
      const lower = email.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        deduped.push(email);
      }
    }
    const normalized = deduped.join(", ");

    await prisma.appSetting.upsert({
      where: { id: 1 },
      update: { hrdNotificationEmail: normalized },
      create: { id: 1, hrdNotificationEmail: normalized },
    });

    invalidateAppSettingsCache();

    await recordAuditLog({
      category: "SETTINGS",
      action: "SETTINGS_UPDATED",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: normalized || "Otomatis",
      summary: normalized
        ? `Mengatur Email Notifikasi HRD ke: ${normalized}.`
        : "Mengosongkan Email Notifikasi HRD (menggunakan email pembuat memo / fallback SMTP).",
      ipAddress: clientIp,
    });

    return NextResponse.json({
      ok: true,
      hrdNotificationEmail: normalized,
    });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid." },
      { status: 400 }
    );
  }

  const { profileName, nextSequenceNumber, ...settingData } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      let updatedNextSeq: number | undefined;

      if (nextSequenceNumber !== undefined) {
        const agg = await tx.memo.aggregate({
          _max: { sequenceNumber: true },
        });
        const maxExisting = agg._max.sequenceNumber ?? 0;
        if (nextSequenceNumber <= maxExisting) {
          throw new Error(
            `SEQ_TOO_LOW:Nomor urut berikutnya harus lebih besar dari nomor memo terakhir yang sudah ada (${maxExisting}).`
          );
        }
        await tx.memoCounter.upsert({
          where: { id: 1 },
          update: { lastNumber: nextSequenceNumber - 1 },
          create: { id: 1, lastNumber: nextSequenceNumber - 1 },
        });
        updatedNextSeq = nextSequenceNumber;
      }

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

      return { savedSettings, updatedNextSeq };
    });

    invalidateAppSettingsCache();
    if (result.updatedNextSeq !== undefined) {
      invalidateMemoCounterCache();
    }
    if (profileName && profileName.trim() !== user.name) {
      invalidateAuthUserCache();
      invalidateUsersListCache();
    }

    await recordAuditLog({
      category: "SETTINGS",
      action: "SETTINGS_UPDATED",
      actorId: user.id,
      actorName: profileName?.trim() || user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: settingData.companyName,
      summary: `Memperbarui Kop PDF/penomoran (${settingData.memoPrefix}, divisi ${settingData.defaultDivision.toUpperCase()})${result.updatedNextSeq !== undefined ? `, nomor urut berikutnya diset ke ${result.updatedNextSeq}` : ""}.`,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      settings: serializeSettings(result.savedSettings),
      profileName: profileName?.trim() || user.name,
      ...(result.updatedNextSeq !== undefined
        ? { nextSequenceNumber: result.updatedNextSeq }
        : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SEQ_TOO_LOW:")) {
      return NextResponse.json(
        { error: error.message.replace("SEQ_TOO_LOW:", "") },
        { status: 400 }
      );
    }
    throw error;
  }
}
