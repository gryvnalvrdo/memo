import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { sendTestEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { testEmailSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const limit = checkRateLimit(`test-email:${user.id.toString()}`, 5, 10 * 60 * 1000);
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

  const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
  const result = await sendTestEmail(
    parsed.data.to,
    settings?.companyName ?? "PT. GMM"
  );

  if (!result.sent) {
    return NextResponse.json(
      { ok: false, skipped: result.skipped, error: result.reason },
      { status: result.skipped ? 400 : 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
