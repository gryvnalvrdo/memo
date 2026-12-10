import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  formatDateId,
  formatDateTimeWita,
  formatPdfAmount,
} from "@/lib/constants";

export interface PdfMemoInput {
  nomorSurat: string;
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
  attachments: Array<{ fileName: string }>;
}

export interface PdfSettingsInput {
  companyName: string;
  closingText: string;
}

const PAGE_WIDTH = 595.28; // A4 portrait
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 52;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 54;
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

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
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
        // Hard-break long unbroken token (e.g. long filename)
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

  const black = rgb(0.06, 0.09, 0.14);
  const muted = rgb(0.28, 0.33, 0.41);
  const ruleColor = rgb(0.45, 0.49, 0.55);
  const linkBlue = rgb(0.11, 0.31, 0.78);

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN_BOTTOM) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - MARGIN_TOP;
    }
  };

  const drawCenteredLine = (text: string, size: number, font: PDFFont, gapAfter: number) => {
    const safe = toWinAnsiSafe(text);
    const width = font.widthOfTextAtSize(safe, size);
    const x = Math.max(MARGIN_X, (PAGE_WIDTH - width) / 2);
    ensureSpace(size + gapAfter);
    page.drawText(safe, { x, y: cursorY, size, font, color: black });
    cursorY -= size + gapAfter;
  };

  const drawRule = (gapBefore = 6, gapAfter = 14) => {
    cursorY -= gapBefore;
    ensureSpace(gapAfter + 4);
    page.drawLine({
      start: { x: MARGIN_X, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
      thickness: 1.1,
      color: ruleColor,
    });
    cursorY -= gapAfter;
  };

  // Header matching Image 2
  drawCenteredLine(settings.companyName || "PT. GMM", 14, fontBold, 6);
  drawCenteredLine("Memo Internal", 13, fontBold, 6);
  drawCenteredLine(memo.nomorSurat, 12.5, fontBold, 8);
  drawRule(4, 14);

  // Approvals section
  const drawApprovalRow = (
    label: string,
    title: string,
    approvedAt: Date | string | null
  ) => {
    const size = 10.5;
    const lineHeight = 16;
    ensureSpace(lineHeight);

    const prefix = `${label} : `;
    page.drawText(toWinAnsiSafe(prefix), {
      x: MARGIN_X,
      y: cursorY,
      size,
      font: fontBold,
      color: black,
    });

    const prefixWidth = fontBold.widthOfTextAtSize(toWinAnsiSafe(prefix), size);
    const titlePart = `${toWinAnsiSafe(title)} - `;
    page.drawText(titlePart, {
      x: MARGIN_X + prefixWidth,
      y: cursorY,
      size,
      font: fontRegular,
      color: black,
    });

    const titleWidth = fontRegular.widthOfTextAtSize(titlePart, size);
    const datePart = approvedAt
      ? formatDateTimeWita(approvedAt)
      : "Menunggu Persetujuan";

    page.drawText(toWinAnsiSafe(datePart), {
      x: MARGIN_X + prefixWidth + titleWidth,
      y: cursorY,
      size,
      font: fontItalic,
      color: approvedAt ? black : muted,
    });

    cursorY -= lineHeight;
  };

  drawApprovalRow("Approval 1", memo.approver1Title, memo.approver1ApprovedAt);
  drawApprovalRow("Approval 2", memo.approver2Title, memo.approver2ApprovedAt);
  drawRule(6, 16);

  // Key-Value sections
  const labelWidth = 148;
  const colonX = MARGIN_X + labelWidth;
  const valueX = colonX + 12;
  const valueWidth = PAGE_WIDTH - MARGIN_X - valueX;

  const drawKeyValueRow = (
    label: string,
    value: string,
    options?: { isBlueLink?: boolean }
  ) => {
    const size = 10.5;
    const lineHeight = 15.5;
    const lines = wrapText(value || "-", fontRegular, size, valueWidth);

    ensureSpace(lines.length * lineHeight + 6);

    page.drawText(toWinAnsiSafe(label), {
      x: MARGIN_X,
      y: cursorY,
      size,
      font: fontBold,
      color: black,
    });

    page.drawText(":", {
      x: colonX,
      y: cursorY,
      size,
      font: fontBold,
      color: black,
    });

    for (let i = 0; i < lines.length; i += 1) {
      if (i > 0 && cursorY - lineHeight < MARGIN_BOTTOM) {
        page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        cursorY = PAGE_HEIGHT - MARGIN_TOP;
      }

      const line = lines[i] ?? "";
      const textColor = options?.isBlueLink && value !== "-" ? linkBlue : black;
      page.drawText(line, {
        x: valueX,
        y: cursorY,
        size,
        font: fontRegular,
        color: textColor,
      });

      if (options?.isBlueLink && value !== "-" && line.trim()) {
        const lineW = fontRegular.widthOfTextAtSize(line, size);
        page.drawLine({
          start: { x: valueX, y: cursorY - 2 },
          end: { x: valueX + lineW, y: cursorY - 2 },
          thickness: 0.75,
          color: linkBlue,
        });
      }

      cursorY -= lineHeight;
    }

    cursorY -= 4;
  };

  drawKeyValueRow("Surat Ditujukan Kepada", memo.suratDitujukan);
  drawKeyValueRow("Surat Dari", memo.suratDari);
  drawKeyValueRow("Perihal Surat", memo.perihalSurat);
  drawKeyValueRow("Tanggal", formatDateId(memo.tanggalSurat));

  drawRule(4, 16);

  drawKeyValueRow("Pengantar", memo.pengantar);
  drawKeyValueRow("Kategori Biaya", memo.kategoriBiaya);
  drawKeyValueRow("Total Biaya", formatPdfAmount(memo.totalBiaya));
  drawKeyValueRow("Isi/tujuan", memo.isiTujuan);

  const attachmentDisplay =
    memo.attachments.length > 0
      ? memo.attachments.map((a) => a.fileName).join(", ")
      : "-";
  drawKeyValueRow("Lampiran", attachmentDisplay, { isBlueLink: memo.attachments.length > 0 });

  drawRule(6, 18);

  // Closing paragraph
  const closingLines = wrapText(settings.closingText, fontRegular, 10.5, CONTENT_WIDTH);
  ensureSpace(closingLines.length * 16 + 52);
  for (const line of closingLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 10.5,
      font: fontRegular,
      color: black,
    });
    cursorY -= 16;
  }

  cursorY -= 26;
  ensureSpace(20);
  page.drawText(toWinAnsiSafe(memo.createdByName), {
    x: MARGIN_X,
    y: cursorY,
    size: 11,
    font: fontBold,
    color: black,
  });

  return doc.save();
}
