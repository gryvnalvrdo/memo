import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hashToken,
  sanitizeFilename,
  verifyAttachmentAccess,
} from "@/lib/security";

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
  const sig = request.nextUrl.searchParams.get("sig")?.trim();
  const viewInline = request.nextUrl.searchParams.get("view") === "1";

  if (!sessionUser && !rawToken && !sig) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const attachment = await prisma.memoAttachment.findUnique({
    where: { id: attachmentId },
  });

  if (!sessionUser) {
    if (sig) {
      if (
        !attachment ||
        !verifyAttachmentAccess(attachment.id, attachment.memoId, sig)
      ) {
        return NextResponse.json(
          { error: "Akses lampiran ditolak." },
          { status: 403 }
        );
      }
    } else if (rawToken) {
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
        tokenRow.expiresAt < new Date() ||
        !attachment ||
        attachment.memoId !== tokenRow.memoId
      ) {
        return NextResponse.json(
          { error: "Akses lampiran ditolak." },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
    }
  } else if (!attachment) {
    return NextResponse.json(
      { error: "Lampiran tidak ditemukan." },
      { status: 404 }
    );
  }

  const safeName = sanitizeFilename(attachment.fileName);
  const cspHeader =
    attachment.mimeType === "application/pdf"
      ? "default-src 'none'; form-action 'none'; frame-ancestors 'none'"
      : "sandbox";

  return new NextResponse(Buffer.from(attachment.data), {
    status: 200,
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Disposition": `${viewInline ? "inline" : "attachment"}; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": cspHeader,
      "Cache-Control": "private, no-store",
    },
  });
}
