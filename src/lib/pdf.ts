import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import {
  formatDateId,
  formatDateTimeWita,
  formatRupiah,
  getClusterLabel,
} from "@/lib/constants";

export interface PdfMemoInput {
  nomorSurat: string;
  cluster?: string;
  tanggalSurat: Date | string;
  suratDitujukan: string;
  suratDari: string;
  perihalSurat: string;
  pengantar: string;
  kategoriBiaya: string;
  totalBiaya: number | string;
  isiTujuan: string;
  createdByName: string;
  approver1Title: string;
  approver1ApprovedAt: Date | string | null;
  approver2Title: string;
  approver2ApprovedAt: Date | string | null;
  approver3Title?: string | null;
  approver3ApprovedAt?: Date | string | null;
  approvers?: Array<{
    step: number;
    title: string;
    name?: string | null;
    approvedAt: Date | string | null;
  }>;
  attachments: Array<{ fileName: string; url?: string }>;
}

export interface PdfSettingsInput {
  companyName: string;
  closingText: string;
}

const PAGE_WIDTH = 595.28; // A4 portrait
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 50;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 58;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

function toWinAnsiSafe(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ");
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = toWinAnsiSafe(text);
  const paragraphs = safe.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        currentLine = word;
      } else {
        let chunk = "";
        for (const ch of word) {
          const nextChunk = chunk + ch;
          if (font.widthOfTextAtSize(nextChunk, fontSize) <= maxWidth) {
            chunk = nextChunk;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [""];
}

export async function generateMemoPdf(
  memo: PdfMemoInput,
  settings: PdfSettingsInput
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const ink = rgb(0.08, 0.08, 0.09);
  const muted = rgb(0.34, 0.36, 0.38);
  const lightMuted = rgb(0.47, 0.49, 0.52);
  const ruleDark = rgb(0.09, 0.1, 0.11);
  const ruleLight = rgb(0.84, 0.84, 0.82);
  const boxBg = rgb(0.98, 0.98, 0.97);
  const approvedGreen = rgb(0.09, 0.34, 0.24);
  const linkBlue = rgb(0.07, 0.27, 0.55);

  const resolvedCompany = settings.companyName || "PT Global Megaputra Mandiri";

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN_BOTTOM) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - MARGIN_TOP;
    }
  };

  // Top dark accent bar with generous breathing room above the letterhead
  page.drawRectangle({
    x: MARGIN_X,
    y: PAGE_HEIGHT - 36,
    width: CONTENT_WIDTH,
    height: 3,
    color: ruleDark,
  });

  const drawCenteredLine = (
    text: string,
    size: number,
    font: PDFFont,
    color: ReturnType<typeof rgb>,
    gapAfter: number
  ) => {
    const safe = toWinAnsiSafe(text);
    const width = font.widthOfTextAtSize(safe, size);
    const x = Math.max(MARGIN_X, (PAGE_WIDTH - width) / 2);
    ensureSpace(size + gapAfter);
    page.drawText(safe, { x, y: cursorY, size, font, color });
    cursorY -= size + gapAfter;
  };

  // Letterhead
  drawCenteredLine(resolvedCompany, 15.5, fontBold, ink, 6);
  drawCenteredLine("MEMO INTERNAL", 9.5, fontBold, muted, 7);
  drawCenteredLine(memo.nomorSurat, 11, fontBold, ink, 14);

  // Double divider rule
  ensureSpace(18);
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
    thickness: 1.2,
    color: ruleDark,
  });
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY - 3 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY - 3 },
    thickness: 0.5,
    color: ruleLight,
  });
  cursorY -= 18;

  // Shaded Approval Card (supports 1..N dynamic approval steps)
  const approvalRows: Array<{
    step: number;
    title: string;
    name?: string | null;
    approvedAt: Date | string | null;
  }> =
    memo.approvers && memo.approvers.length > 0
      ? [...memo.approvers].sort((a, b) => a.step - b.step)
      : [
          {
            step: 1,
            title: memo.approver1Title,
            approvedAt: memo.approver1ApprovedAt,
          },
          ...(memo.approver2Title.trim()
            ? [
                {
                  step: 2,
                  title: memo.approver2Title,
                  approvedAt: memo.approver2ApprovedAt,
                },
              ]
            : []),
          ...(memo.approver3Title?.trim()
            ? [
                {
                  step: 3,
                  title: memo.approver3Title,
                  approvedAt: memo.approver3ApprovedAt ?? null,
                },
              ]
            : []),
        ];

  const approvalBoxHeight = 28 + approvalRows.length * 16;
  ensureSpace(approvalBoxHeight + 14);
  const boxBottomY = cursorY - approvalBoxHeight + 10;
  page.drawRectangle({
    x: MARGIN_X,
    y: boxBottomY,
    width: CONTENT_WIDTH,
    height: approvalBoxHeight,
    color: boxBg,
    borderColor: ruleLight,
    borderWidth: 0.75,
  });

  let cardY = cursorY - 2;
  page.drawText("STATUS PERSETUJUAN", {
    x: MARGIN_X + 12,
    y: cardY,
    size: 8,
    font: fontBold,
    color: lightMuted,
  });
  cardY -= 18;

  const drawApprovalCardRow = (
    label: string,
    title: string,
    name: string | null | undefined,
    approvedAt: Date | string | null
  ) => {
    const size = 9.5;
    const prefix = toWinAnsiSafe(`${label} : `);
    const cleanTitle = toWinAnsiSafe(title.trim() || "-");
    const cleanNameRaw = toWinAnsiSafe(name?.trim() ?? "");
    const includeName =
      cleanNameRaw.length > 0 &&
      !cleanTitle.toLowerCase().includes(cleanNameRaw.toLowerCase());

    const statusText = toWinAnsiSafe(
      approvedAt
        ? `Disetujui - ${formatDateTimeWita(approvedAt)} WITA`
        : "Menunggu Persetujuan"
    );
    const statusFont = approvedAt ? fontBold : fontItalic;
    const statusColor = approvedAt ? approvedGreen : lightMuted;
    const statusW = statusFont.widthOfTextAtSize(statusText, size);
    const statusX = PAGE_WIDTH - MARGIN_X - 12 - statusW;

    page.drawText(prefix, {
      x: MARGIN_X + 12,
      y: cardY,
      size,
      font: fontBold,
      color: ink,
    });

    const prefixW = fontBold.widthOfTextAtSize(prefix, size);
    const titleStartX = MARGIN_X + 12 + prefixW;
    const maxLeftW = Math.max(80, statusX - titleStartX - 10);

    let titleToDraw = cleanTitle;
    let suffixToDraw = includeName ? ` (${cleanNameRaw})` : "";

    const fitWithEllipsis = (txt: string, limitW: number) => {
      if (fontRegular.widthOfTextAtSize(txt, size) <= limitW) return txt;
      let cut = txt;
      while (cut.length > 3 && fontRegular.widthOfTextAtSize(`${cut}...`, size) > limitW) {
        cut = cut.slice(0, -1);
      }
      return `${cut}...`;
    };

    const titleW = fontRegular.widthOfTextAtSize(titleToDraw, size);
    const suffixW = suffixToDraw
      ? fontRegular.widthOfTextAtSize(suffixToDraw, size)
      : 0;

    if (titleW + suffixW > maxLeftW) {
      if (titleW < maxLeftW - 28 && suffixToDraw) {
        suffixToDraw = fitWithEllipsis(suffixToDraw, maxLeftW - titleW);
      } else {
        suffixToDraw = "";
        titleToDraw = fitWithEllipsis(titleToDraw, maxLeftW);
      }
    }

    page.drawText(titleToDraw, {
      x: titleStartX,
      y: cardY,
      size,
      font: fontRegular,
      color: ink,
    });

    if (suffixToDraw) {
      const drawnTitleW = fontRegular.widthOfTextAtSize(titleToDraw, size);
      page.drawText(suffixToDraw, {
        x: titleStartX + drawnTitleW,
        y: cardY,
        size,
        font: fontRegular,
        color: muted,
      });
    }

    page.drawText(statusText, {
      x: Math.max(titleStartX + 12, statusX),
      y: cardY,
      size,
      font: statusFont,
      color: statusColor,
    });

    cardY -= 16;
  };

  for (const row of approvalRows) {
    drawApprovalCardRow(`Approval ${row.step}`, row.title, row.name, row.approvedAt);
  }

  cursorY = boxBottomY - 18;

  const drawLightRule = (gapBefore = 4, gapAfter = 14) => {
    cursorY -= gapBefore;
    ensureSpace(gapAfter + 4);
    page.drawLine({
      start: { x: MARGIN_X, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
      thickness: 0.75,
      color: ruleLight,
    });
    cursorY -= gapAfter;
  };

  const labelWidth = 148;
  const colonX = MARGIN_X + labelWidth;
  const valueX = colonX + 12;
  const valueWidth = PAGE_WIDTH - MARGIN_X - valueX;

  const drawKeyValueRow = (
    label: string,
    value: string,
    options?: { boldValue?: boolean }
  ) => {
    const size = 10;
    const lineHeight = 15;
    const valFont = options?.boldValue ? fontBold : fontRegular;
    const lines = wrapText(value || "-", valFont, size, valueWidth);

    ensureSpace(lineHeight + 4);

    page.drawText(toWinAnsiSafe(label), {
      x: MARGIN_X,
      y: cursorY,
      size,
      font: fontBold,
      color: ink,
    });

    page.drawText(":", {
      x: colonX,
      y: cursorY,
      size,
      font: fontBold,
      color: ink,
    });

    for (let i = 0; i < lines.length; i += 1) {
      if (i > 0 && cursorY - lineHeight < MARGIN_BOTTOM) {
        page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        cursorY = PAGE_HEIGHT - MARGIN_TOP;
      }

      const line = lines[i] ?? "";
      page.drawText(line, {
        x: valueX,
        y: cursorY,
        size,
        font: valFont,
        color: ink,
      });

      cursorY -= lineHeight;
    }

    cursorY -= 4;
  };

  // Identitas Surat
  drawKeyValueRow("Surat Ditujukan Kepada", memo.suratDitujukan);
  drawKeyValueRow("Surat Dari", memo.suratDari);
  drawKeyValueRow("Perihal Surat", memo.perihalSurat);
  drawKeyValueRow("Tanggal", formatDateId(memo.tanggalSurat));
  if (memo.cluster) {
    drawKeyValueRow("Cluster", getClusterLabel(memo.cluster));
  }

  drawLightRule(4, 14);

  // Rincian & Biaya
  drawKeyValueRow("Pengantar", memo.pengantar);
  drawKeyValueRow("Kategori Biaya", memo.kategoriBiaya);
  drawKeyValueRow("Total Biaya", formatRupiah(memo.totalBiaya), {
    boldValue: true,
  });
  drawKeyValueRow("Isi / Tujuan", memo.isiTujuan);

  const addUriLinkAnnotation = (
    targetPage: PDFPage,
    x: number,
    y: number,
    width: number,
    url: string
  ) => {
    const existingAnnots = targetPage.node.lookupMaybe(
      PDFName.of("Annots"),
      PDFArray
    );
    const annotsArray = existingAnnots ?? doc.context.obj([]);
    if (!existingAnnots) {
      targetPage.node.set(PDFName.of("Annots"), annotsArray);
    }
    const linkAnnot = doc.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [x, y - 3, x + width, y + 11],
      Border: [0, 0, 0],
      A: {
        Type: "Action",
        S: "URI",
        URI: PDFString.of(url),
      },
    });
    const linkAnnotRef = doc.context.register(linkAnnot);
    annotsArray.push(linkAnnotRef);
  };

  if (memo.attachments.length === 0) {
    drawKeyValueRow("Lampiran", "-");
  } else {
    const size = 10;
    const lineHeight = 15;
    ensureSpace(lineHeight + 4);

    page.drawText("Lampiran", {
      x: MARGIN_X,
      y: cursorY,
      size,
      font: fontBold,
      color: ink,
    });
    page.drawText(":", {
      x: colonX,
      y: cursorY,
      size,
      font: fontBold,
      color: ink,
    });

    const multiple = memo.attachments.length > 1;
    memo.attachments.forEach((att, attIdx) => {
      const display = multiple ? `- ${att.fileName}` : att.fileName;
      const lines = wrapText(display, fontRegular, size, valueWidth);
      const hasUrl = Boolean(att.url);
      const textColor = hasUrl ? linkBlue : ink;

      lines.forEach((line, lineIdx) => {
        if ((attIdx > 0 || lineIdx > 0) && cursorY - lineHeight < MARGIN_BOTTOM) {
          page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
          cursorY = PAGE_HEIGHT - MARGIN_TOP;
        }

        page.drawText(line, {
          x: valueX,
          y: cursorY,
          size,
          font: fontRegular,
          color: textColor,
        });

        if (hasUrl && att.url && line.trim()) {
          const lineW = fontRegular.widthOfTextAtSize(line, size);
          if (lineW > 0) {
            page.drawLine({
              start: { x: valueX, y: cursorY - 2 },
              end: { x: valueX + lineW, y: cursorY - 2 },
              thickness: 0.6,
              color: linkBlue,
            });
            addUriLinkAnnotation(page, valueX, cursorY, lineW, att.url);
          }
        }

        cursorY -= lineHeight;
      });
    });

    cursorY -= 4;
  }

  drawLightRule(6, 16);

  // Closing paragraph & signature
  const closingLines = wrapText(
    settings.closingText,
    fontRegular,
    10,
    CONTENT_WIDTH
  );
  ensureSpace(closingLines.length * 15 + 78);
  for (const line of closingLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 10,
      font: fontRegular,
      color: ink,
    });
    cursorY -= 15;
  }

  cursorY -= 18;
  page.drawText("Dibuat oleh,", {
    x: MARGIN_X,
    y: cursorY,
    size: 9.5,
    font: fontRegular,
    color: muted,
  });

  cursorY -= 38;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY + 11 },
    end: { x: MARGIN_X + 180, y: cursorY + 11 },
    thickness: 0.75,
    color: ruleLight,
  });
  page.drawText(toWinAnsiSafe(memo.createdByName || "Admin HRD"), {
    x: MARGIN_X,
    y: cursorY,
    size: 10.5,
    font: fontBold,
    color: ink,
  });

  // Footer across all pages
  const pages = doc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 38 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 38 },
      thickness: 0.5,
      color: ruleLight,
    });
    const leftFooter = toWinAnsiSafe(`${resolvedCompany} - ${memo.nomorSurat}`);
    p.drawText(leftFooter, {
      x: MARGIN_X,
      y: 26,
      size: 8,
      font: fontRegular,
      color: lightMuted,
    });
    const rightFooter = toWinAnsiSafe(`Halaman ${idx + 1} dari ${totalPages}`);
    const rightW = fontRegular.widthOfTextAtSize(rightFooter, 8);
    p.drawText(rightFooter, {
      x: PAGE_WIDTH - MARGIN_X - rightW,
      y: 26,
      size: 8,
      font: fontRegular,
      color: lightMuted,
    });
  });

  return doc.save();
}
