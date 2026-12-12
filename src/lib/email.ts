import nodemailer from "nodemailer";
import type SMTPPool from "nodemailer/lib/smtp-pool";
import { getAppBaseUrl } from "@/lib/app-url";
import {
  formatDateId,
  formatDateTimeWita,
  formatRupiah,
  getClusterLabel,
} from "@/lib/constants";
import { escapeHtml } from "@/lib/security";
import { isLocalOrReservedEmailDomain, parseEmailList } from "@/lib/validation";

export interface EmailSendResult {
  sent: boolean;
  skipped: boolean;
  queued?: boolean;
  reason?: string;
}

export interface EmailMemoSummary {
  nomorSurat: string;
  divisi: string;
  cluster: string;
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
  approver1ApprovedAt?: Date | string | null;
  approver2Title?: string;
  approver2ApprovedAt?: Date | string | null;
  priorApprovals?: Array<{
    step: number;
    title: string;
    approvedAt: Date | string;
  }>;
  attachmentNames?: string[];
  attachments?: Array<{ fileName: string; url: string }>;
}

function getGmailUser(): string {
  return process.env.GMAIL_USER?.trim() || "";
}

function getGmailAppPassword(): string {
  return process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "").trim() || "";
}

export function isSmtpConfigured(): boolean {
  return Boolean(getGmailUser() && getGmailAppPassword());
}

let cachedTransporter: {
  key: string;
  transporter: ReturnType<typeof nodemailer.createTransport>;
} | null = null;

function isSafeRecipientEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (/[\r\n\0,;<>()[\]"\\\s]/.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function createTransporter() {
  const user = getGmailUser();
  const pass = getGmailAppPassword();
  if (!user || !pass) return null;

  const key = `${user}:${pass}`;
  if (cachedTransporter && cachedTransporter.key === key) {
    return cachedTransporter.transporter;
  }

  const transporter = nodemailer.createTransport(
    {
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      disableFileAccess: true,
      disableUrlAccess: true,
      auth: { user, pass },
    } as SMTPPool.Options,
    {
      // Penanda standar untuk email notifikasi sistem (transaksional)
      headers: {
        "Auto-Submitted": "auto-generated",
        "X-Auto-Response-Suppress": "OOF, AutoReply",
      },
    }
  );

  cachedTransporter = { key, transporter };
  return transporter;
}

function getFromAddress(): string {
  const user = getGmailUser();
  const fromName = (process.env.EMAIL_FROM_NAME?.trim() || "HRD Memo Internal").replace(
    /["\r\n]/g,
    ""
  );
  return `"${fromName}" <${user}>`;
}

function getReplyToAddress(): string | undefined {
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || getGmailUser();
  return replyTo || undefined;
}

function buildMemoRowsPlainText(memo: EmailMemoSummary): string {
  // Email hanya memuat nama lampiran (tanpa tautan) agar jumlah link minimal;
  // lampiran dapat dibuka dari halaman peninjauan.
  const attachmentText =
    memo.attachmentNames && memo.attachmentNames.length > 0
      ? memo.attachmentNames.join(", ")
      : memo.attachments && memo.attachments.length > 0
        ? memo.attachments.map((a) => a.fileName).join(", ")
        : "Tidak ada lampiran";

  return [
    `Nomor Surat      : ${memo.nomorSurat}`,
    `Divisi / Cluster : ${memo.divisi} / ${getClusterLabel(memo.cluster)}`,
    `Tanggal Surat    : ${formatDateId(memo.tanggalSurat)}`,
    `Ditujukan Kepada : ${memo.suratDitujukan}`,
    `Surat Dari       : ${memo.suratDari}`,
    `Perihal          : ${memo.perihalSurat}`,
    `Kategori Biaya   : ${memo.kategoriBiaya}`,
    `Total Biaya      : ${formatRupiah(memo.totalBiaya)}`,
    `Pengantar        : ${memo.pengantar}`,
    `Isi / Tujuan     : ${memo.isiTujuan}`,
    `Lampiran         : ${attachmentText}`,
    `Pembuat Memo     : ${memo.createdByName}`,
  ].join("\n");
}

function buildMemoRowsHtml(memo: EmailMemoSummary): string {
  const attachmentText =
    memo.attachmentNames && memo.attachmentNames.length > 0
      ? memo.attachmentNames.map(escapeHtml).join(", ")
      : memo.attachments && memo.attachments.length > 0
        ? memo.attachments.map((a) => escapeHtml(a.fileName)).join(", ")
        : "Tidak ada lampiran";

  const rows: Array<[string, string]> = [
    ["Nomor Surat", escapeHtml(memo.nomorSurat)],
    ["Divisi / Cluster", `${escapeHtml(memo.divisi)} / ${escapeHtml(getClusterLabel(memo.cluster))}`],
    ["Tanggal Surat", escapeHtml(formatDateId(memo.tanggalSurat))],
    ["Ditujukan Kepada", escapeHtml(memo.suratDitujukan)],
    ["Surat Dari", escapeHtml(memo.suratDari)],
    ["Perihal", escapeHtml(memo.perihalSurat)],
    ["Kategori Biaya", escapeHtml(memo.kategoriBiaya)],
    ["Total Biaya", escapeHtml(formatRupiah(memo.totalBiaya))],
    ["Pengantar", escapeHtml(memo.pengantar)],
    ["Isi / Tujuan", escapeHtml(memo.isiTujuan)],
    ["Lampiran", attachmentText],
    ["Pembuat Memo", escapeHtml(memo.createdByName)],
  ];

  return rows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;width:165px;vertical-align:top;font-weight:600;">${label}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;vertical-align:top;line-height:1.5;">${value}</td>
        </tr>`
    )
    .join("");
}

export async function sendApprovalRequestEmail(params: {
  to: string;
  approverTitle: string;
  step: number;
  totalSteps?: number;
  memo: EmailMemoSummary;
  rawToken: string;
  companyName: string;
  isReminder?: boolean;
  isResubmission?: boolean;
}): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      skipped: true,
      reason: "SMTP Gmail belum dikonfigurasi di .env.local",
    };
  }

  const transporter = createTransporter();
  if (!transporter) {
    return { sent: false, skipped: true, reason: "Transporter SMTP tidak tersedia." };
  }

  const recipient = params.to.trim();
  if (!isSafeRecipientEmail(recipient)) {
    return { sent: false, skipped: false, reason: "Alamat email penerima tidak valid." };
  }

  const baseUrl = getAppBaseUrl();
  const reviewUrl = `${baseUrl}/approve/${encodeURIComponent(params.rawToken)}`;

  const prefixTag = params.isReminder
    ? "Pengingat: "
    : params.isResubmission
      ? "Pengajuan Ulang: "
      : "";

  const subject = `${prefixTag}Persetujuan Memo Internal (${params.memo.nomorSurat}) - ${params.memo.perihalSurat}`;

  const totalSteps = params.totalSteps ?? 2;
  const approvedNotes: string[] = [];
  if (params.memo.priorApprovals && params.memo.priorApprovals.length > 0) {
    for (const prior of params.memo.priorApprovals) {
      approvedNotes.push(
        `<strong>Status Tahap ${prior.step}:</strong> Telah disetujui oleh <strong>${escapeHtml(prior.title)}</strong> pada ${escapeHtml(formatDateTimeWita(prior.approvedAt))} WITA.`
      );
    }
  } else {
    if (params.step >= 2 && params.memo.approver1ApprovedAt) {
      approvedNotes.push(
        `<strong>Status Tahap 1:</strong> Telah disetujui oleh <strong>${escapeHtml(params.memo.approver1Title)}</strong> pada ${escapeHtml(formatDateTimeWita(params.memo.approver1ApprovedAt))} WITA.`
      );
    }
    if (
      params.step >= 3 &&
      params.memo.approver2ApprovedAt &&
      params.memo.approver2Title
    ) {
      approvedNotes.push(
        `<strong>Status Tahap 2:</strong> Telah disetujui oleh <strong>${escapeHtml(params.memo.approver2Title)}</strong> pada ${escapeHtml(formatDateTimeWita(params.memo.approver2ApprovedAt))} WITA.`
      );
    }
  }

  const stepInfoHtml =
    approvedNotes.length > 0
      ? `<div style="margin:0 0 16px 0;padding:10px 14px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;color:#065f46;font-size:13px;line-height:1.5;">
           ${approvedNotes.join("<br/>")}
         </div>`
      : "";

  const introNote = params.isReminder
    ? `Ini adalah pengingat untuk meninjau Memo Internal berikut (Persetujuan Tahap ${params.step} dari ${totalSteps}).`
    : params.isResubmission
      ? `Memo Internal berikut telah direvisi oleh HRD dan diajukan kembali untuk persetujuan Anda (Tahap ${params.step} dari ${totalSteps}).`
      : `Mohon tinjauan dan keputusan Anda untuk Memo Internal berikut (Persetujuan Tahap ${params.step} dari ${totalSteps}).`;

  const text = [
    `${params.companyName} — Permohonan Persetujuan Memo Internal`,
    "",
    `Yth. ${params.approverTitle},`,
    introNote,
    "",
    buildMemoRowsPlainText(params.memo),
    "",
    `Untuk menyetujui, meminta revisi, atau menolak memo ini, buka tautan berikut:`,
    reviewUrl,
    "",
    `Pesan sistem internal ${params.companyName}. Tautan konfirmasi ini hanya berlaku satu kali selama 30 hari.`,
  ].join("\n");

  const html = `
  <!DOCTYPE html>
  <html lang="id">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;">
          <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(params.companyName)}</p>
          <h1 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">Permohonan Persetujuan Memo Internal</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px 0;font-size:14px;color:#0f172a;">Yth. <strong>${escapeHtml(params.approverTitle)}</strong>,</p>
          <p style="margin:0 0 18px 0;font-size:14px;color:#334155;line-height:1.5;">${escapeHtml(introNote)}</p>
          ${stepInfoHtml}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:collapse;margin-bottom:22px;">
            ${buildMemoRowsHtml(params.memo)}
          </table>
          <p style="margin:0 0 12px 0;font-size:13px;color:#334155;line-height:1.5;">Untuk menyetujui, meminta revisi, atau menolak memo ini, silakan buka halaman peninjauan:</p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:18px;">
            <tr>
              <td>
                <a href="${reviewUrl}" style="display:inline-block;padding:11px 22px;background-color:#18191c;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;">Tinjau Memo</a>
              </td>
            </tr>
          </table>
          <p style="margin:0 0 8px 0;font-size:12px;color:#64748b;line-height:1.5;">
            Tautan konfirmasi ini hanya berlaku satu kali selama 30 hari.
          </p>
          <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.5;">
            Pesan sistem internal ${escapeHtml(params.companyName)}.
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      replyTo: getReplyToAddress(),
      to: recipient,
      subject,
      text,
      html,
    });
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim email.";
    console.error("Email approval send failed:", message);
    return { sent: false, skipped: false, reason: message };
  }
}

export async function sendPreviousApproverFyiEmail(params: {
  to: string;
  recipientTitle: string;
  deciderTitle: string;
  action: "REVISION" | "REJECT";
  note: string;
  memo: EmailMemoSummary;
  companyName: string;
}): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      skipped: true,
      reason: "SMTP Gmail belum dikonfigurasi di .env.local",
    };
  }

  const transporter = createTransporter();
  if (!transporter) {
    return { sent: false, skipped: true, reason: "Transporter SMTP tidak tersedia." };
  }

  const recipient = params.to.trim();
  if (!isSafeRecipientEmail(recipient)) {
    return { sent: false, skipped: false, reason: "Alamat email penerima tidak valid." };
  }

  const isRevision = params.action === "REVISION";
  const actionLabel = isRevision ? "Diminta Revisi" : "Ditolak";
  const badgeBg = isRevision ? "#fffbeb" : "#fef2f2";
  const badgeBorder = isRevision ? "#fde68a" : "#fecaca";
  const badgeText = isRevision ? "#92400e" : "#991b1b";

  const subject = `[Pemberitahuan Status] Memo ${params.memo.nomorSurat} ${actionLabel} oleh ${params.deciderTitle}`;

  const html = `
  <!DOCTYPE html>
  <html lang="id">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
          <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(params.companyName)}</p>
          <h1 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">Pemberitahuan Status Memo Internal</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px 0;font-size:14px;">Yth. <strong>${escapeHtml(params.recipientTitle)}</strong>,</p>
          <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.5;">
            Sebagai informasi, Memo Internal yang sebelumnya Anda setujui telah <strong>${escapeHtml(actionLabel)}</strong> oleh <strong>${escapeHtml(params.deciderTitle)}</strong> dan dikembalikan ke HRD.
          </p>
          <div style="margin:0 0 18px 0;padding:12px 14px;background-color:${badgeBg};border:1px solid ${badgeBorder};border-radius:6px;color:${badgeText};font-size:13px;line-height:1.5;">
            <strong>Catatan ${escapeHtml(params.deciderTitle)}:</strong><br/>
            ${escapeHtml(params.note)}
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:collapse;margin-bottom:16px;">
            ${buildMemoRowsHtml(params.memo)}
          </table>
          <p style="margin:0;font-size:12px;color:#64748b;">
            Email ini bersifat pemberitahuan dan tidak memerlukan tindakan dari Anda saat ini.
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const text = [
    `${params.companyName} — Pemberitahuan Status Memo Internal`,
    "",
    `Yth. ${params.recipientTitle},`,
    `Memo Internal ${params.memo.nomorSurat} yang sebelumnya Anda setujui telah ${actionLabel} oleh ${params.deciderTitle} dan dikembalikan ke HRD.`,
    `Catatan ${params.deciderTitle}: ${params.note}`,
    "",
    buildMemoRowsPlainText(params.memo),
    "",
    `Email ini dikirim otomatis oleh sistem Memo Internal ${params.companyName}.`,
  ].join("\n");

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      replyTo: getReplyToAddress(),
      to: recipient,
      subject,
      text,
      html,
    });
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim email pemberitahuan.";
    console.error("Email FYI send failed:", message);
    return { sent: false, skipped: false, reason: message };
  }
}

export function resolveHrdNotificationRecipients(params: {
  creatorEmail?: string | null;
  hrdNotificationEmail?: string | null;
}): { recipients: string[]; usedFallbackGmailUser: boolean } {
  const seen = new Set<string>();
  const recipients: string[] = [];

  const addIfDeliverable = (raw?: string | null): boolean => {
    const trimmed = raw?.trim() ?? "";
    if (!trimmed) return false;
    if (!isSafeRecipientEmail(trimmed)) return false;
    if (isLocalOrReservedEmailDomain(trimmed)) return false;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) return false;
    seen.add(lower);
    recipients.push(trimmed);
    return true;
  };

  addIfDeliverable(params.creatorEmail);
  for (const email of parseEmailList(params.hrdNotificationEmail ?? "")) {
    addIfDeliverable(email);
  }

  if (recipients.length === 0 && addIfDeliverable(getGmailUser())) {
    return { recipients, usedFallbackGmailUser: true };
  }

  return { recipients, usedFallbackGmailUser: false };
}

export async function sendMemoFinalApprovedEmail(params: {
  to: string;
  memoId: string;
  memo: EmailMemoSummary;
  approvals: Array<{
    step: number;
    title: string;
    approvedAt: Date | string;
  }>;
  companyName: string;
  pdfAttachment?: {
    filename: string;
    content: Buffer;
  };
}): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      skipped: true,
      reason: "SMTP Gmail belum dikonfigurasi di .env.local",
    };
  }

  const transporter = createTransporter();
  if (!transporter) {
    return { sent: false, skipped: true, reason: "Transporter SMTP tidak tersedia." };
  }

  const recipient = params.to.trim();
  if (!isSafeRecipientEmail(recipient)) {
    return { sent: false, skipped: false, reason: "Alamat email penerima tidak valid." };
  }

  const baseUrl = getAppBaseUrl();
  const memoUrl = `${baseUrl}/memos/${encodeURIComponent(params.memoId)}`;
  const subject = `Memo Internal Disetujui Penuh (${params.memo.nomorSurat}) - ${params.memo.perihalSurat}`;

  const approvalsHtmlLines = params.approvals.map(
    (a) =>
      `<strong>Tahap ${a.step}:</strong> Disetujui oleh <strong>${escapeHtml(a.title)}</strong> pada ${escapeHtml(formatDateTimeWita(a.approvedAt))} WITA.`
  );
  const approvalsBoxHtml =
    approvalsHtmlLines.length > 0
      ? `<div style="margin:0 0 18px 0;padding:12px 14px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;color:#065f46;font-size:13px;line-height:1.6;">
           ${approvalsHtmlLines.join("<br/>")}
         </div>`
      : "";

  const introText = params.pdfAttachment
    ? "Seluruh atasan telah menyetujui Memo Internal berikut. Dokumen PDF resmi yang telah disetujui terlampir pada email ini."
    : "Seluruh atasan telah menyetujui Memo Internal berikut. Dokumen PDF resmi sudah tersedia untuk diunduh atau dicetak di portal HRD.";

  const html = `
  <!DOCTYPE html>
  <html lang="id">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;">
          <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(params.companyName)}</p>
          <h1 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">Memo Internal Disetujui Penuh</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px 0;font-size:14px;color:#0f172a;">Yth. Tim HRD / <strong>${escapeHtml(params.memo.createdByName)}</strong>,</p>
          <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.5;">${escapeHtml(introText)}</p>
          ${approvalsBoxHtml}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:collapse;margin-bottom:22px;">
            ${buildMemoRowsHtml(params.memo)}
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:18px;">
            <tr>
              <td>
                <a href="${memoUrl}" style="display:inline-block;padding:11px 22px;background-color:#18191c;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;">Lihat Detail Memo</a>
              </td>
            </tr>
          </table>
          <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.5;">
            Email ini dikirim otomatis oleh sistem Memo Internal ${escapeHtml(params.companyName)}.
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const approvalPlainLines = params.approvals.map(
    (a) => `- Tahap ${a.step}: Disetujui oleh ${a.title} pada ${formatDateTimeWita(a.approvedAt)} WITA`
  );

  const text = [
    `${params.companyName} — Memo Internal Disetujui Penuh`,
    "",
    `Yth. Tim HRD / ${params.memo.createdByName},`,
    introText,
    "",
    ...(approvalPlainLines.length > 0 ? ["Riwayat Persetujuan:", ...approvalPlainLines, ""] : []),
    buildMemoRowsPlainText(params.memo),
    "",
    `Lihat detail memo di portal HRD: ${memoUrl}`,
    "",
    `Email ini dikirim otomatis oleh sistem Memo Internal ${params.companyName}.`,
  ].join("\n");

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      replyTo: getReplyToAddress(),
      to: recipient,
      subject,
      text,
      html,
      ...(params.pdfAttachment
        ? {
            attachments: [
              {
                filename: params.pdfAttachment.filename,
                content: params.pdfAttachment.content,
                contentType: "application/pdf",
              },
            ],
          }
        : {}),
    });
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim email persetujuan final.";
    console.error("Email final approved send failed:", message);
    return { sent: false, skipped: false, reason: message };
  }
}

export async function sendMemoStatusAlertEmail(params: {
  to: string;
  memoId: string;
  action: "REVISION" | "REJECT";
  step: number;
  deciderTitle: string;
  note: string;
  memo: EmailMemoSummary;
  companyName: string;
}): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      skipped: true,
      reason: "SMTP Gmail belum dikonfigurasi di .env.local",
    };
  }

  const transporter = createTransporter();
  if (!transporter) {
    return { sent: false, skipped: true, reason: "Transporter SMTP tidak tersedia." };
  }

  const recipient = params.to.trim();
  if (!isSafeRecipientEmail(recipient)) {
    return { sent: false, skipped: false, reason: "Alamat email penerima tidak valid." };
  }

  const baseUrl = getAppBaseUrl();
  const memoUrl = `${baseUrl}/memos/${encodeURIComponent(params.memoId)}`;
  const isRevision = params.action === "REVISION";

  const subject = isRevision
    ? `Perlu Revisi Memo Internal (${params.memo.nomorSurat}) - ${params.memo.perihalSurat}`
    : `Memo Internal Ditolak (${params.memo.nomorSurat}) - ${params.memo.perihalSurat}`;

  const headerTitle = isRevision
    ? "Permintaan Revisi Memo Internal"
    : "Pemberitahuan Penolakan Memo Internal";

  const statusPhrase = isRevision ? "diminta revisi" : "ditolak";
  const introText = isRevision
    ? `Memo Internal berikut telah ${statusPhrase} oleh ${params.deciderTitle} (Tahap ${params.step}). Silakan lakukan revisi melalui portal HRD dan ajukan kembali untuk persetujuan.`
    : `Memo Internal berikut telah ${statusPhrase} oleh ${params.deciderTitle} (Tahap ${params.step}).`;

  const badgeBg = isRevision ? "#fffbeb" : "#fef2f2";
  const badgeBorder = isRevision ? "#fde68a" : "#fecaca";
  const badgeText = isRevision ? "#92400e" : "#991b1b";
  const ctaLabel = isRevision ? "Buka & Revisi Memo" : "Lihat Detail Memo";

  const html = `
  <!DOCTYPE html>
  <html lang="id">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
          <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(params.companyName)}</p>
          <h1 style="margin:0;font-size:18px;font-weight:700;color:#0f172a;">${escapeHtml(headerTitle)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px 0;font-size:14px;">Yth. Tim HRD / <strong>${escapeHtml(params.memo.createdByName)}</strong>,</p>
          <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.5;">
            ${escapeHtml(introText)}
          </p>
          <div style="margin:0 0 18px 0;padding:12px 14px;background-color:${badgeBg};border:1px solid ${badgeBorder};border-radius:6px;color:${badgeText};font-size:13px;line-height:1.5;">
            <strong>Catatan ${escapeHtml(params.deciderTitle)}:</strong><br/>
            ${escapeHtml(params.note)}
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:6px;border-collapse:collapse;margin-bottom:22px;">
            ${buildMemoRowsHtml(params.memo)}
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:18px;">
            <tr>
              <td>
                <a href="${memoUrl}" style="display:inline-block;padding:11px 22px;background-color:#18191c;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:600;">${escapeHtml(ctaLabel)}</a>
              </td>
            </tr>
          </table>
          <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.5;">
            Email ini dikirim otomatis oleh sistem Memo Internal ${escapeHtml(params.companyName)}.
          </p>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const text = [
    `${params.companyName} — ${headerTitle}`,
    "",
    `Yth. Tim HRD / ${params.memo.createdByName},`,
    introText,
    `Catatan ${params.deciderTitle}: ${params.note}`,
    "",
    buildMemoRowsPlainText(params.memo),
    "",
    `Lihat detail memo di portal HRD: ${memoUrl}`,
    "",
    `Email ini dikirim otomatis oleh sistem Memo Internal ${params.companyName}.`,
  ].join("\n");

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      replyTo: getReplyToAddress(),
      to: recipient,
      subject,
      text,
      html,
    });
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim email notifikasi status.";
    console.error("Email status alert send failed:", message);
    return { sent: false, skipped: false, reason: message };
  }
}

export async function sendTestEmail(to: string, companyName: string): Promise<EmailSendResult> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      skipped: true,
      reason: "Variabel GMAIL_USER dan GMAIL_APP_PASSWORD belum diisi di .env.local.",
    };
  }

  const transporter = createTransporter();
  if (!transporter) {
    return { sent: false, skipped: true, reason: "Transporter SMTP tidak tersedia." };
  }

  const recipient = to.trim();
  if (!isSafeRecipientEmail(recipient)) {
    return { sent: false, skipped: false, reason: "Alamat email tujuan tidak valid." };
  }

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      replyTo: getReplyToAddress(),
      to: recipient,
      subject: `[Uji Coba Email] Sistem Memo Internal - ${companyName}`,
      text: `Koneksi Gmail SMTP berhasil. Sistem Memo Internal (${companyName}) siap mengirim notifikasi persetujuan otomatis.`,
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;color:#0f172a;">
          <h2 style="margin:0 0 8px 0;">Koneksi Gmail SMTP Berhasil</h2>
          <p style="margin:0;color:#475569;font-size:14px;">
            Sistem Memo Internal (${escapeHtml(companyName)}) siap mengirim notifikasi persetujuan otomatis.
          </p>
        </div>`,
    });
    return { sent: true, skipped: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim email uji coba.";
    return { sent: false, skipped: false, reason: message };
  }
}
