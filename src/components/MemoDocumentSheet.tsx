"use client";

import { Paperclip } from "lucide-react";
import {
  formatDateId,
  formatDateTimeWita,
  formatRupiah,
  getClusterLabel,
} from "@/lib/constants";

export interface MemoDocumentSheetProps {
  companyName: string;
  nomorSurat: string;
  cluster: string;
  tanggalSurat: string;
  suratDitujukan: string;
  suratDari: string;
  perihalSurat: string;
  pengantar: string;
  kategoriBiaya: string;
  totalBiaya: string | number;
  isiTujuan: string;
  closingText: string;
  createdByName: string;
  approver1Title: string;
  approver1ApprovedAt?: string | null;
  approver2Title: string;
  approver2ApprovedAt?: string | null;
  approver3Title?: string | null;
  approver3ApprovedAt?: string | null;
  approvers?: Array<{
    step: number;
    title: string;
    name?: string | null;
    approvedAt?: string | null;
  }>;
  currentApprovalStep?: number;
  status?: string;
  attachments?: Array<{ id?: string; fileName: string }>;
  compact?: boolean;
}

function renderApprovalStatus(
  approvedAt: string | null | undefined,
  step: number,
  currentApprovalStep?: number,
  currentStatus?: string
) {
  if (approvedAt) {
    return (
      <span className="font-medium text-[#17573e] tabular-nums">
        Disetujui • {formatDateTimeWita(approvedAt)} WITA
      </span>
    );
  }
  const isWaitingThisStep =
    currentApprovalStep === step ||
    currentStatus === `PENDING_APPROVAL_${step}`;
  if (isWaitingThisStep) {
    return (
      <span className="italic text-[#8f5109]">Menunggu Persetujuan</span>
    );
  }
  return <span className="italic text-[#787d85]">Belum Disetujui</span>;
}

export function MemoDocumentSheet({
  companyName,
  nomorSurat,
  cluster,
  tanggalSurat,
  suratDitujukan,
  suratDari,
  perihalSurat,
  pengantar,
  kategoriBiaya,
  totalBiaya,
  isiTujuan,
  closingText,
  createdByName,
  approver1Title,
  approver1ApprovedAt,
  approver2Title,
  approver2ApprovedAt,
  approver3Title,
  approver3ApprovedAt,
  approvers,
  currentApprovalStep,
  status,
  attachments = [],
  compact = false,
}: MemoDocumentSheetProps) {
  const rowGridClass = compact
    ? "grid grid-cols-[105px_8px_1fr] items-start gap-x-1"
    : "grid grid-cols-[148px_10px_1fr] items-start gap-x-1.5";
  const textSizeClass = compact ? "text-[11px]" : "text-[13px]";
  const padClass = compact ? "p-4 sm:p-5" : "p-6 sm:p-8";

  const approvalRows: Array<{
    step: number;
    title: string;
    name?: string | null;
    approvedAt?: string | null;
  }> =
    approvers && approvers.length > 0
      ? approvers
      : [
          { step: 1, title: approver1Title, approvedAt: approver1ApprovedAt },
          ...(approver2Title?.trim()
            ? [
                {
                  step: 2,
                  title: approver2Title,
                  approvedAt: approver2ApprovedAt,
                },
              ]
            : []),
          ...(approver3Title?.trim()
            ? [
                {
                  step: 3,
                  title: approver3Title,
                  approvedAt: approver3ApprovedAt,
                },
              ]
            : []),
        ];

  const hasAmount =
    totalBiaya !== "" &&
    totalBiaya !== null &&
    totalBiaya !== undefined &&
    Number.isFinite(Number(totalBiaya));

  return (
    <article
      className={`overflow-hidden rounded-lg border border-[#e5e5e0] bg-white text-[#141517] print:rounded-none print:border-0 ${textSizeClass}`}
    >
      <div className="h-[3px] w-full bg-[#18191c]" aria-hidden="true" />

      <div
        className={`${padClass} space-y-4 print:flex print:min-h-[268mm] print:flex-col print:justify-between print:p-0`}
      >
        <div className="space-y-4">
          {/* Kop Surat Eksekutif */}
        <header className="text-center">
          <div
            className={`font-bold tracking-tight text-[#141517] ${
              compact ? "text-sm" : "text-lg"
            }`}
          >
            {companyName || "PT Global Megaputra Mandiri"}
          </div>
          <div
            className={`mt-0.5 font-semibold tracking-[0.14em] text-[#575b61] uppercase ${
              compact ? "text-[10px]" : "text-xs"
            }`}
          >
            MEMO INTERNAL
          </div>
          <div
            className={`mt-1 font-bold text-[#141517] tabular-nums ${
              compact ? "text-xs" : "text-sm"
            }`}
          >
            {nomorSurat || "-"}
          </div>
        </header>

        {/* Garis Ganda */}
        <div aria-hidden="true">
          <div className="border-t-2 border-[#18191c]" />
          <div className="mt-[2px] border-t border-[#d6d6d0]" />
        </div>

        {/* Kotak Status Persetujuan */}
        <section
          aria-label="Status Persetujuan"
          className="rounded-md border border-[#e5e5e0] bg-[#fafaf8] px-3.5 py-2.5"
        >
          <div className="mb-1.5 text-[10px] font-semibold tracking-[0.06em] text-[#787d85] uppercase">
            Status Persetujuan
          </div>
          <div className="space-y-1">
            {approvalRows.map((row) => (
              <div
                key={row.step}
                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
              >
                <div>
                  <span className="font-semibold text-[#141517]">
                    Approval {row.step} :
                  </span>{" "}
                  <span className="text-[#141517]">{row.title || "-"}</span>
                  {row.name?.trim() &&
                    !(row.title || "")
                      .toLowerCase()
                      .includes(row.name.trim().toLowerCase()) && (
                      <span className="text-[#575b61]">
                        {" "}
                        ({row.name.trim()})
                      </span>
                    )}
                </div>
                <div className={compact ? "text-[10px]" : "text-xs"}>
                  {renderApprovalStatus(
                    row.approvedAt,
                    row.step,
                    currentApprovalStep,
                    status
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bagian 1: Identitas Surat */}
        <section aria-label="Identitas Surat" className="space-y-1.5">
          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">
              Surat Ditujukan Kepada
            </div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517] break-words">
              {suratDitujukan || "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Surat Dari</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517] break-words">{suratDari || "-"}</div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Perihal Surat</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="font-medium text-[#141517] break-words">
              {perihalSurat || "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Tanggal</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517] tabular-nums">
              {tanggalSurat ? formatDateId(tanggalSurat) : "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Cluster</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517]">
              {cluster ? getClusterLabel(cluster) : "-"}
            </div>
          </div>
        </section>

        <div className="border-t border-[#e5e5e0]" aria-hidden="true" />

        {/* Bagian 2: Rincian & Biaya */}
        <section aria-label="Rincian dan Biaya" className="space-y-1.5">
          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Pengantar</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="whitespace-pre-line leading-relaxed text-[#141517] break-words">
              {pengantar || "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Kategori Biaya</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517] break-words">
              {kategoriBiaya || "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Total Biaya</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="font-semibold text-[#141517] tabular-nums">
              {hasAmount ? formatRupiah(totalBiaya) : "Rp0"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Isi / Tujuan</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="whitespace-pre-line leading-relaxed text-[#141517] break-words">
              {isiTujuan || "-"}
            </div>
          </div>

          <div className={rowGridClass}>
            <div className="font-semibold text-[#141517]">Lampiran</div>
            <div className="font-semibold text-[#141517]">:</div>
            <div className="text-[#141517] break-words">
              {attachments.length === 0 ? (
                <span className="text-[#787d85]">-</span>
              ) : (
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {attachments.map((att, index) =>
                    att.id ? (
                      <a
                        key={`${att.id}-${index}`}
                        href={`/api/attachments/${att.id}?view=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#141517] underline underline-offset-2 hover:text-[#575b61] print:no-underline"
                      >
                        <Paperclip
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 text-[#575b61] print:hidden"
                        />
                        <span>{att.fileName}</span>
                      </a>
                    ) : (
                      <span
                        key={`${att.fileName}-${index}`}
                        className="font-medium text-[#141517]"
                      >
                        {att.fileName}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="border-t border-[#e5e5e0]" aria-hidden="true" />
        </div>

        {/* Penutup & Pengesahan */}
        <footer className="space-y-4">
          <p className="leading-relaxed text-[#141517] whitespace-pre-line">
            {closingText || "-"}
          </p>

          <div className="pt-1">
            <div className="text-[11px] text-[#575b61]">Dibuat oleh,</div>
            <div className={compact ? "mt-5" : "mt-8"}>
              <span className="inline-block min-w-[180px] border-t border-[#d6d6d0] pt-1.5 font-semibold text-[#141517]">
                {createdByName || "Admin HRD"}
              </span>
            </div>
          </div>

          <div className="hidden print:flex justify-between border-t border-[#e5e5e0] pt-2 text-[10px] text-[#575b61]">
            <span>
              {companyName || "PT Global Megaputra Mandiri"} — {nomorSurat || "-"}
            </span>
            <span>Dokumen Memo Internal Resmi</span>
          </div>
        </footer>
      </div>
    </article>
  );
}
