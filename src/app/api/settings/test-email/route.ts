import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { sendTestEmail } from "@/lib/email";
import { getAppSettingsCached } from "@/lib/master-data";
import {
  checkRateLimitPersistent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { testEmailSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin HRD yang diizinkan melakukan perubahan ini." },
      { status: 403 }
    );
  }

  const limit = await checkRateLimitPersistent(
    `test-email:${user.id.toString()}`,
    5,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Coba lagi dalam ${limit.retryAfterSec} detik.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data permintaan tidak valid." }, { status: 400 });
  }

  const parsed = testEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Email tujuan tidak valid." },
      { status: 400 }
    );
  }

  const settings = await getAppSettingsCached();
  const result = await sendTestEmail(parsed.data.to, settings.companyName);

  if (!result.sent) {
    return NextResponse.json(
      { ok: false, skipped: result.skipped, error: result.reason },
      { status: result.skipped ? 400 : 502 }
    );
  }

  await recordAuditLog({
    category: "SETTINGS",
    action: "TEST_EMAIL_SENT",
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    targetLabel: parsed.data.to,
    summary: `Mengirim email uji coba SMTP ke ${parsed.data.to}.`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
