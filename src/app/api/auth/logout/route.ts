import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { getClientIp, verifySameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }
  const user = await getSessionUser();
  await clearSessionCookie();
  if (user) {
    await recordAuditLog({
      category: "AUTH",
      action: "LOGOUT",
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      targetLabel: user.email,
      summary: "Keluar dari portal HRD.",
      ipAddress: getClientIp(request),
    });
  }
  return NextResponse.json({ ok: true });
}
