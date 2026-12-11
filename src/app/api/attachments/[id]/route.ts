import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashToken, sanitizeFilename } from "@/lib/security";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID lampiran tidak valid." }, { status: 400 });
  }
  const attachmentId = BigInt(id);

  const sessionUser = await getSessionUser();
  const rawToken = request.nextUrl.searchParams.get("token")?.trim();

  let authorizedMemoId: bigint | null = null;
  if (!sessionUser) {
    if (!rawToken) {
      return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
    }
    const tokenRow = await prisma.approvalToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      select: {
        memoId: true,
        usedAt: true,
        revokedAt: true,
        expiresAt: true,
      },
    });
    if (
      !tokenRow ||
      tokenRow.usedAt !== null ||
      tokenRow.revokedAt !== null ||
      tokenRow.expiresAt < new Date()
    ) {
      return NextResponse.json({ error: "Akses lampiran ditolak." }, { status: 403 });
    }
    authorizedMemoId = tokenRow.memoId;
  }

  const attachment = await prisma.memoAttachment.findUnique({
    where: { id: attachmentId },
  });

  if (!attachment) {
    if (authorizedMemoId !== null) {
      return NextResponse.json({ error: "Akses lampiran ditolak." }, { status: 403 });
    }
    return NextResponse.json({ error: "Lampiran tidak ditemukan." }, { status: 404 });
  }

  if (authorizedMemoId !== null && attachment.memoId !== authorizedMemoId) {
    return NextResponse.json({ error: "Akses lampiran ditolak." }, { status: 403 });
  }

  const safeName = sanitizeFilename(attachment.fileName);

  return new NextResponse(Buffer.from(attachment.data), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "Cache-Control": "no-store",
    },
  });
}
