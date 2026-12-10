import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { generateMemoPdf } from "@/lib/pdf";
import { prisma } from "@/lib/prisma";
import { hashToken, sanitizeFilename } from "@/lib/security";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID memo tidak valid." }, { status: 400 });
  }
  const memoId = BigInt(id);

  const sessionUser = await getSessionUser();
  const rawToken = request.nextUrl.searchParams.get("token")?.trim();

  if (!sessionUser) {
    if (!rawToken) {
      return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
    }
    const tokenRow = await prisma.approvalToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (
      !tokenRow ||
      tokenRow.memoId !== memoId ||
      tokenRow.revokedAt !== null ||
      tokenRow.expiresAt < new Date()
    ) {
      return NextResponse.json({ error: "Akses PDF ditolak." }, { status: 403 });
    }
  }

  const [memo, settings] = await Promise.all([
    prisma.memo.findUnique({
      where: { id: memoId },
      include: {
        attachments: {
          select: { fileName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.appSetting.findUnique({ where: { id: 1 } }),
  ]);

  if (!memo) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  const pdfBytes = await generateMemoPdf(
    {
      nomorSurat: memo.nomorSurat,
      tanggalSurat: memo.tanggalSurat,
      suratDitujukan: memo.suratDitujukan,
      suratDari: memo.suratDari,
      perihalSurat: memo.perihalSurat,
      pengantar: memo.pengantar,
      kategoriBiaya: memo.kategoriBiaya,
      totalBiaya: memo.totalBiaya.toString(),
      isiTujuan: memo.isiTujuan,
      createdByName: memo.createdByName,
      approver1Title: memo.approver1Title,
      approver1ApprovedAt: memo.approver1ApprovedAt,
      approver2Title: memo.approver2Title,
      approver2ApprovedAt: memo.approver2ApprovedAt,
      attachments: memo.attachments,
    },
    {
      companyName: settings?.companyName ?? "PT. GMM",
      closingText:
        settings?.closingText ??
        "Apabila di kemudian hari ternyata terdapat kekeliruan dalam Memo Internal ini, maka akan diadakan pembetulan sebagaimana mestinya. Demikian yang dapat saya sampaikan, akan persetujuannya diucapkan terima kasih.",
    }
  );

  const downloadMode = request.nextUrl.searchParams.get("download") === "1";
  const safeFileName = sanitizeFilename(
    `Memo-${memo.nomorSurat.replace(/[/\\]/g, "-")}.pdf`
  );

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${downloadMode ? "attachment" : "inline"}; filename="${safeFileName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
