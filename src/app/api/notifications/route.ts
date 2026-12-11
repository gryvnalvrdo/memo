import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getTopNotificationsCached } from "@/lib/master-data";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const data = await getTopNotificationsCached();

  return NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
