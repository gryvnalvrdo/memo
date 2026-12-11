import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { invalidateNotificationsCache } from "@/lib/master-data";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/security";

const readSchema = z.object({
  id: z.string().regex(/^\d+$/).optional(),
  all: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak diizinkan." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = readSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data permintaan tidak valid." }, { status: 400 });
  }

  if (parsed.data.id) {
    await prisma.notification.updateMany({
      where: { id: BigInt(parsed.data.id) },
      data: { isRead: true },
    });
  } else {
    await prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
  }

  const unreadCount = await prisma.notification.count({
    where: { isRead: false },
  });

  invalidateNotificationsCache();

  return NextResponse.json({ ok: true, unreadCount });
}
