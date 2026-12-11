import { NextResponse, type NextRequest } from "next/server";
import { getAppBaseUrl } from "@/lib/app-url";
import { getSessionUser } from "@/lib/auth";
import { resolveApproverDisplayName } from "@/lib/constants";
import { getAppSettingsCached, getMasterDataCached } from "@/lib/master-data";
import { resolveApproversFromMemo } from "@/lib/memo-service";
import { generateMemoPdf } from "@/lib/pdf";
import { prisma } from "@/lib/prisma";
import {
  buildSignedAttachmentUrl,
  hashToken,
  sanitizeFilename,
} from "@/lib/security";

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
      tokenRow.usedAt !== null ||
      tokenRow.revokedAt !== null ||
      tokenRow.expiresAt < new Date()
    ) {
      return NextResponse.json({ error: "Akses PDF ditolak." }, { status: 403 });
    }
  }

  const [memo, settings, masterData] = await Promise.all([
    prisma.memo.findUnique({
      where: { id: memoId },
      include: {
        approvers: {
          orderBy: { step: "asc" },
        },
        attachments: {
          select: { id: true, fileName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    getAppSettingsCached(),
    getMasterDataCached(),
  ]);

  if (!memo) {
    return NextResponse.json({ error: "Memo tidak ditemukan." }, { status: 404 });
  }

  const baseUrl = getAppBaseUrl();
  const pdfBytes = await generateMemoPdf(
    {
      nomorSurat: memo.nomorSurat,
      cluster: memo.cluster,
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
      approver3Title: memo.approver3Title,
      approver3ApprovedAt: memo.approver3ApprovedAt,
      approvers: resolveApproversFromMemo(memo).map((a) => ({
        step: a.step,
        title: a.title,
        name: resolveApproverDisplayName(a, masterData.approvers, memo.cluster),
        approvedAt: a.approvedAt,
      })),
      attachments: memo.attachments.map((a) => ({
        fileName: a.fileName,
        url: buildSignedAttachmentUrl(baseUrl, a.id, memo.id, { view: true }),
      })),
    },
    {
      companyName: settings.companyName,
      closingText: memo.closingText || settings.closingText,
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
