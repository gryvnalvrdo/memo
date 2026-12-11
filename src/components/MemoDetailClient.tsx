"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileDown,
  Paperclip,
  Printer,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { MemoDocumentSheet } from "@/components/MemoDocumentSheet";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatDateTimeWita,
  getClusterLabel,
  isPendingApprovalStatus,
} from "@/lib/constants";
import type { SerializedMemo } from "@/lib/serializers";

interface MemoDetailClientProps {
  initialMemo: SerializedMemo;
  companyName: string;
  closingText: string;
  initialDevLink?: string;
}

const LOG_ACTION_LABELS: Record<string, string> = {
  CREATED: "Memo dibuat",
  SUBMITTED: "Dikirim ke Atasan 1",
  RESUBMITTED: "Diajukan ulang ke Atasan 1",
  APPROVED: "Disetujui",
  REVISION_REQUESTED: "Diminta Revisi",
  REJECTED: "Ditolak",
  WITHDRAWN: "Ditarik ke Draf",
  REMINDER_SENT: "Pengingat dikirim",
  EMAIL_SENT: "Email terkirim",
  EMAIL_FAILED: "Email tidak terkirim",
};

export function MemoDetailClient({
  initialMemo,
  companyName,
  closingText,
  initialDevLink,
}: MemoDetailClientProps) {
  const router = useRouter();
  const [memo, setMemo] = useState<SerializedMemo>(initialMemo);
  const [devLink, setDevLink] = useState<string>(initialDevLink ?? "");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [printingPdf, setPrintingPdf] = useState(false);

  useEffect(() => {
    if (!isPendingApprovalStatus(memo.status)) return;
    const step = memo.currentApprovalStep;
    if (step < 1) return;
    const hasEmailDispatchLog = memo.logs?.some(
      (log) =>
        log.step === step &&
        (log.action === "EMAIL_SENT" || log.action === "EMAIL_FAILED")
    );
    if (hasEmailDispatchLog) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/memos/${memo.id}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { memo?: SerializedMemo };
        if (data.memo && !cancelled) {
          setMemo(data.memo);
        }
      } catch {
        // Abaikan jika refresh otomatis log email gagal sementara
      }
    }, 3500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [memo.id, memo.status, memo.currentApprovalStep, memo.logs]);

  const canEdit =
    memo.status === "DRAFT" || memo.status === "REVISION_REQUESTED";
  const canSubmit =
    memo.status === "DRAFT" || memo.status === "REVISION_REQUESTED";
  const canRemind = isPendingApprovalStatus(memo.status);
  const canDelete = memo.status === "DRAFT";

  const approversList =
    memo.approvers && memo.approvers.length > 0
      ? memo.approvers
      : [
          {
            step: 1,
            title: memo.approver1Title,
            email: memo.approver1Email,
            approvedAt: memo.approver1ApprovedAt,
          },
          ...(memo.approver2Title
            ? [
                {
                  step: 2,
                  title: memo.approver2Title,
                  email: memo.approver2Email,
                  approvedAt: memo.approver2ApprovedAt,
                },
              ]
            : []),
          ...(memo.approver3Title?.trim()
            ? [
                {
                  step: 3,
                  title: memo.approver3Title,
                  email: memo.approver3Email ?? "",
                  approvedAt: memo.approver3ApprovedAt,
                },
              ]
            : []),
        ];

  async function handlePrintPdf() {
    setPrintingPdf(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/memos/${memo.id}/pdf`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("PDF_FETCH_FAILED");
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.setAttribute("aria-hidden", "true");
      iframe.src = blobUrl;

      const cleanup = () => {
        setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          iframe.remove();
        }, 60000);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          cleanup();
        } catch {
          cleanup();
          window.open(`/api/memos/${memo.id}/pdf`, "_blank", "noopener,noreferrer");
        } finally {
          setPrintingPdf(false);
        }
      };

      iframe.onerror = () => {
        URL.revokeObjectURL(blobUrl);
        iframe.remove();
        setPrintingPdf(false);
        window.open(`/api/memos/${memo.id}/pdf`, "_blank", "noopener,noreferrer");
      };

      document.body.appendChild(iframe);
    } catch {
      setPrintingPdf(false);
      window.open(`/api/memos/${memo.id}/pdf`, "_blank", "noopener,noreferrer");
    }
  }

  async function handleSubmitToApprover() {
    setBusyAction("submit");
    setFeedback(null);
    try {
      const res = await fetch(`/api/memos/${memo.id}/submit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal mengirim memo ke Atasan 1.",
        });
        return;
      }
      setMemo(data.memo);
      if (data.devApprovalUrl) setDevLink(data.devApprovalUrl);
      const emailMsg = data.emailResult?.sent
        ? "Email persetujuan terkirim ke Atasan 1."
        : data.emailResult?.queued
          ? "Memo berhasil diajukan. Email persetujuan sedang dikirim ke Atasan 1."
          : `Memo masuk antrean Atasan 1 (${data.emailResult?.reason ?? "SMTP belum aktif"}).`;
      setFeedback({ type: "success", text: emailMsg });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRemind() {
    setBusyAction("remind");
    setFeedback(null);
    try {
      const res = await fetch(`/api/memos/${memo.id}/remind`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal mengirim pengingat.",
        });
        return;
      }
      setMemo(data.memo);
      if (data.devApprovalUrl) setDevLink(data.devApprovalUrl);
      setFeedback({
        type: "success",
        text: data.emailResult?.sent
          ? "Pengingat berhasil dikirim ke email atasan."
          : `Pengingat dicatat (${data.emailResult?.reason ?? "SMTP belum aktif"}).`,
      });
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDelete() {
    if (!confirm("Hapus draf memo ini secara permanen?")) return;
    setBusyAction("delete");
    try {
      const res = await fetch(`/api/memos/${memo.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus draf memo.",
        });
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWithdraw() {
    setBusyAction("withdraw");
    setFeedback(null);
    try {
      const res = await fetch(`/api/memos/${memo.id}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: withdrawReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menarik memo kembali ke draf.",
        });
        return;
      }
      setMemo(data.memo);
      setWithdrawOpen(false);
      setWithdrawReason("");
      setFeedback({
        type: "success",
        text: "Memo ditarik kembali ke Draf. Tautan persetujuan atasan sebelumnya sudah dicabut.",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyAction(null);
    }
  }

  async function copyDevLink() {
    if (!devLink) return;
    const full = `${window.location.origin}${devLink}`;
    await navigator.clipboard.writeText(full);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 print:hidden lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575b61] hover:text-[#141517]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-[#141517] tabular-nums">
              {memo.nomorSurat}
            </h1>
            <StatusBadge status={memo.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={printingPdf}
            onClick={handlePrintPdf}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-60"
          >
            <Printer aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
            {printingPdf ? "Menyiapkan cetak…" : "Cetak Langsung"}
          </button>
          <a
            href={`/api/memos/${memo.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
          >
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
            Pratinjau PDF
          </a>
          <a
            href={`/api/memos/${memo.id}/pdf?download=1`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
          >
            <FileDown aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
            Unduh PDF
          </a>

          {canEdit && (
            <Link
              href={`/memos/${memo.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
            >
              <Edit3 aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
              Ubah Memo
            </Link>
          )}

          {canSubmit && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSubmitToApprover}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#18191c] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
            >
              <Send aria-hidden="true" className="h-3.5 w-3.5" />
              {busyAction === "submit"
                ? "Mengirim…"
                : memo.status === "REVISION_REQUESTED"
                  ? "Ajukan Ulang ke Atasan 1"
                  : "Kirim ke Atasan 1"}
            </button>
          )}

          {canRemind && (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleRemind}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-60"
              >
                <BellRing aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
                {busyAction === "remind" ? "Mengirim…" : "Kirim Pengingat"}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setWithdrawOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f2dec0] bg-[#fdf6ea] px-3 py-2 text-xs font-medium text-[#8f5109] hover:bg-[#fbf0da] disabled:opacity-60"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                Tarik ke Draf
              </button>
            </>
          )}

          {canDelete && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDelete}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f2d0d0] bg-white px-3 py-2 text-xs font-medium text-[#8f2d2d] hover:bg-[#fdf0f0] disabled:opacity-60"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              Hapus Draf
            </button>
          )}
        </div>
      </div>

      {withdrawOpen && canRemind && (
        <div className="rounded-lg border border-[#f2dec0] bg-[#fdf9f2] p-4 space-y-3 print:hidden">
          <div className="text-xs font-semibold text-[#8f5109]">
            Tarik Memo Kembali ke Draf
          </div>
          <p className="text-xs text-[#575b61]">
            Tindakan ini akan membatalkan tautan persetujuan email yang sedang aktif sehingga memo dapat Anda ubah kembali.
          </p>
          <input
            type="text"
            maxLength={500}
            value={withdrawReason}
            onChange={(e) => setWithdrawReason(e.target.value)}
            placeholder="Alasan penarikan (opsional, misal: koreksi nominal atau lampiran)…"
            className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs text-[#141517] focus:border-[#18191c] focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleWithdraw}
              className="cursor-pointer rounded-lg bg-[#18191c] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
            >
              {busyAction === "withdraw"
                ? "Menarik memo…"
                : "Konfirmasi Tarik ke Draf"}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setWithdrawOpen(false)}
              className="cursor-pointer rounded-lg border border-[#d6d6d0] bg-white px-3 py-1.5 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border px-4 py-3 text-sm print:hidden ${
            feedback.type === "success"
              ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
              : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {devLink && (
        <div className="rounded-lg border border-[#dcdcd6] bg-[#fafaf8] p-4 text-xs text-[#141517] print:hidden">
          <div className="font-semibold">
            Mode Pengujian Lokal (SMTP Gmail belum diisi di .env.local)
          </div>
          <p className="mt-1 text-[#575b61]">
            Gunakan tautan persetujuan berikut untuk menguji tampilan Atasan secara langsung:
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Link
              href={devLink}
              target="_blank"
              className="rounded-md border border-[#d6d6d0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#141517] underline underline-offset-2"
            >
              {devLink}
            </Link>
            <button
              type="button"
              onClick={copyDevLink}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#d6d6d0] bg-white px-2.5 py-1.5 font-medium text-[#141517] hover:bg-[#f2f2ee]"
            >
              <Copy aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
              {copied ? "Tersalin" : "Salin Tautan"}
            </button>
          </div>
        </div>
      )}

      {(memo.status === "REVISION_REQUESTED" || memo.status === "REJECTED") &&
        memo.lastRevisionNote && (
          <div
            className={`flex items-start gap-3 rounded-lg border p-4 text-sm print:hidden ${
              memo.status === "REVISION_REQUESTED"
                ? "border-[#f2dec0] bg-[#fdf6ea] text-[#8f5109]"
                : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
            }`}
          >
            {memo.status === "REVISION_REQUESTED" ? (
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-[#b4690e]"
              />
            ) : (
              <XCircle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-[#b43c3c]"
              />
            )}
            <div>
              <div className="font-semibold">
                {memo.status === "REVISION_REQUESTED"
                  ? `Catatan Revisi dari ${memo.lastRevisionBy ?? "Atasan"}`
                  : `Alasan Penolakan dari ${memo.lastRevisionBy ?? "Atasan"}`}
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                {memo.lastRevisionNote}
              </p>
            </div>
          </div>
        )}

      <div className="grid grid-cols-1 gap-6 print:block lg:grid-cols-3 lg:items-start">
        {/* Kiri: Dokumen Memo Resmi (ikut tercetak bersih saat Cetak Langsung) */}
        <div id="memo-print-sheet" className="lg:col-span-2">
          <MemoDocumentSheet
            companyName={companyName}
            nomorSurat={memo.nomorSurat}
            cluster={memo.cluster}
            tanggalSurat={memo.tanggalSurat}
            suratDitujukan={memo.suratDitujukan}
            suratDari={memo.suratDari}
            perihalSurat={memo.perihalSurat}
            pengantar={memo.pengantar}
            kategoriBiaya={memo.kategoriBiaya}
            totalBiaya={memo.totalBiaya}
            isiTujuan={memo.isiTujuan}
            closingText={closingText}
            createdByName={memo.createdByName}
            approver1Title={memo.approver1Title}
            approver1ApprovedAt={memo.approver1ApprovedAt}
            approver2Title={memo.approver2Title}
            approver2ApprovedAt={memo.approver2ApprovedAt}
            approver3Title={memo.approver3Title}
            approver3ApprovedAt={memo.approver3ApprovedAt}
            approvers={approversList}
            currentApprovalStep={memo.currentApprovalStep}
            status={memo.status}
            attachments={memo.attachments}
          />
        </div>

        {/* Kanan: Progres Persetujuan & Riwayat */}
        <div className="space-y-6 print:hidden">
          <div className="rounded-lg border border-[#e5e5e0] bg-white">
            <div className="border-b border-[#e5e5e0] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#141517]">
                Progres Persetujuan
              </h2>
            </div>

            <div className="divide-y divide-[#efefec]">
              {approversList.map((app) => {
                const isWaiting =
                  canRemind &&
                  (memo.currentApprovalStep === app.step ||
                    memo.status === `PENDING_APPROVAL_${app.step}`);
                return (
                  <div key={app.step} className="p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#141517]">
                        Tahap {app.step}: {app.title}
                      </span>
                      {app.approvedAt ? (
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 text-[#1e6f50]"
                        />
                      ) : (
                        <Clock
                          aria-hidden="true"
                          className="h-4 w-4 text-[#787d85]"
                        />
                      )}
                    </div>
                    {app.name && (
                      <div className="mt-1 text-xs font-medium text-[#141517]">
                        {app.name}
                      </div>
                    )}
                    <div className="mt-0.5 text-xs text-[#575b61]">
                      {app.email || "Email belum diisi"}
                    </div>
                    <div className="mt-1.5 text-[11px] font-medium text-[#575b61]">
                      {app.approvedAt
                        ? `Disetujui ${formatDateTimeWita(app.approvedAt)} WITA`
                        : isWaiting
                          ? `Menunggu respons Atasan ${app.step}`
                          : app.step === 1
                            ? "Belum disetujui"
                            : "Menunggu tahap sebelumnya"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-[#e5e5e0] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#141517]">
              Riwayat Aktivitas
            </h2>

            {!memo.logs || memo.logs.length === 0 ? (
              <p className="text-xs text-[#787d85]">Belum ada riwayat.</p>
            ) : (
              <ol className="space-y-3 border-l border-[#e5e5e0] pl-4">
                {memo.logs.map((log) => (
                  <li key={log.id} className="relative text-xs">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#b8b8ae]"
                    />
                    <div className="font-semibold text-[#141517]">
                      {LOG_ACTION_LABELS[log.action] ?? log.action}
                    </div>
                    <div className="text-[11px] text-[#787d85]">
                      {log.actorName} — {formatDateTimeWita(log.createdAt)} WITA
                    </div>
                    {log.note && (
                      <p className="mt-1 text-[#575b61] leading-relaxed">
                        {log.note}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
