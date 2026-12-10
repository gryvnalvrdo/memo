"use client";

import { useState } from "react";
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
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatDateId,
  formatDateTimeWita,
  formatRupiah,
  getClusterLabel,
  getMonthRoman,
} from "@/lib/constants";
import type { SerializedMemo } from "@/lib/serializers";

interface MemoDetailClientProps {
  initialMemo: SerializedMemo;
  initialDevLink?: string;
}

const LOG_ACTION_LABELS: Record<string, string> = {
  CREATED: "Memo dibuat",
  SUBMITTED: "Dikirim ke Atasan 1",
  RESUBMITTED: "Diajukan ulang ke Atasan 1",
  APPROVED: "Disetujui",
  REVISION_REQUESTED: "Diminta Revisi",
  REJECTED: "Ditolak",
  REMINDER_SENT: "Pengingat dikirim",
  EMAIL_SENT: "Email terkirim",
  EMAIL_FAILED: "Email gagal / dilewati",
};

export function MemoDetailClient({
  initialMemo,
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

  const canEdit =
    memo.status === "DRAFT" || memo.status === "REVISION_REQUESTED";
  const canSubmit =
    memo.status === "DRAFT" || memo.status === "REVISION_REQUESTED";
  const canRemind =
    memo.status === "PENDING_APPROVAL_1" ||
    memo.status === "PENDING_APPROVAL_2";
  const canDelete = memo.status === "DRAFT";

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
        : `Memo masuk antrean Atasan 1. (${data.emailResult?.reason ?? "SMTP belum aktif"})`;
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
          : `Pengingat dicatat. (${data.emailResult?.reason ?? "SMTP belum aktif"})`,
      });
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDelete() {
    if (!confirm("Hapus draft memo ini secara permanen?")) return;
    setBusyAction("delete");
    try {
      const res = await fetch(`/api/memos/${memo.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus draft memo.",
        });
        return;
      }
      router.push("/");
      router.refresh();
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
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-900 tabular-nums">
              {memo.nomorSurat}
            </h1>
            <StatusBadge status={memo.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/memos/${memo.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Preview PDF
          </a>
          <a
            href={`/api/memos/${memo.id}/pdf?download=1`}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            Unduh PDF
          </a>

          {canEdit && (
            <Link
              href={`/memos/${memo.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Memo
            </Link>
          )}

          {canSubmit && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSubmitToApprover}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {busyAction === "submit"
                ? "Mengirim..."
                : memo.status === "REVISION_REQUESTED"
                  ? "Ajukan Ulang ke Atasan 1"
                  : "Kirim ke Atasan 1"}
            </button>
          )}

          {canRemind && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRemind}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <BellRing className="h-3.5 w-3.5" />
              {busyAction === "remind" ? "Mengirim..." : "Kirim Pengingat"}
            </button>
          )}

          {canDelete && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDelete}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {devLink && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">
          <div className="font-semibold">
            Mode Uji Lokal (SMTP Gmail belum diisi di .env.local)
          </div>
          <p className="mt-1 text-sky-800">
            Gunakan tautan persetujuan berikut untuk menguji tampilan Atasan secara langsung:
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Link
              href={devLink}
              target="_blank"
              className="rounded bg-white px-2.5 py-1.5 font-mono text-xs text-blue-700 underline border border-sky-200"
            >
              {devLink}
            </Link>
            <button
              type="button"
              onClick={copyDevLink}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-sky-300 bg-white px-2.5 py-1.5 font-medium text-sky-900 hover:bg-sky-100"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Tersalin" : "Salin Link"}
            </button>
          </div>
        </div>
      )}

      {(memo.status === "REVISION_REQUESTED" || memo.status === "REJECTED") &&
        memo.lastRevisionNote && (
          <div
            className={`flex items-start gap-3 rounded-lg border p-4 text-sm ${
              memo.status === "REVISION_REQUESTED"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {memo.status === "REVISION_REQUESTED" ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Overview Card matching Image 1 */}
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Overview</h2>
          </div>

          <div className="p-6 space-y-6 text-sm">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">Nomor Surat</div>
                <div className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {memo.nomorSurat}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Divisi</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {memo.divisi}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Cluster</div>
                <div className="mt-0.5 font-medium text-blue-700">
                  {getClusterLabel(memo.cluster)}
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-500">Tanggal Surat</div>
                <div className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {formatDateId(memo.tanggalSurat)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Bulan Surat</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {getMonthRoman(memo.bulanSurat)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Tahun Surat</div>
                <div className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {memo.tahunSurat}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-500">Surat Ditujukan Kepada</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {memo.suratDitujukan}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Surat Dari</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {memo.suratDari}
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div>
                <div className="text-xs text-slate-500">Perihal Surat</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {memo.perihalSurat}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Pengantar</div>
                <div className="mt-0.5 whitespace-pre-line text-slate-800 leading-relaxed">
                  {memo.pengantar}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-500">Total Biaya</div>
                <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                  {formatRupiah(memo.totalBiaya)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Kategori Biaya</div>
                <div className="mt-0.5 font-medium text-blue-700">
                  {memo.kategoriBiaya}
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div>
                <div className="text-xs text-slate-500">Isi/Tujuan</div>
                <div className="mt-0.5 whitespace-pre-line text-slate-800 leading-relaxed">
                  {memo.isiTujuan}
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-500">Lampiran</div>
                {memo.attachments.length === 0 ? (
                  <div className="mt-0.5 text-slate-500">Tidak ada lampiran</div>
                ) : (
                  <div className="mt-1 flex flex-wrap gap-2">
                    {memo.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`/api/attachments/${att.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-slate-100"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>{att.fileName}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4 text-xs text-slate-500">
                Pembuat Memo:{" "}
                <span className="font-medium text-slate-800">
                  {memo.createdByName}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Approval Progress & Timeline */}
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Progres Persetujuan
            </h2>

            <div className="space-y-3">
              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Tahap 1 · {memo.approver1Title}
                  </span>
                  {memo.approver1ApprovedAt ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-slate-400" />
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {memo.approver1Email || "Email belum diisi"}
                </div>
                <div className="mt-1.5 text-[11px] font-medium text-slate-700">
                  {memo.approver1ApprovedAt
                    ? `Disetujui ${formatDateTimeWita(memo.approver1ApprovedAt)} WITA`
                    : memo.status === "PENDING_APPROVAL_1"
                      ? "Menunggu respons Atasan 1"
                      : "Belum disetujui"}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Tahap 2 · {memo.approver2Title}
                  </span>
                  {memo.approver2ApprovedAt ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-slate-400" />
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {memo.approver2Email || "Email belum diisi"}
                </div>
                <div className="mt-1.5 text-[11px] font-medium text-slate-700">
                  {memo.approver2ApprovedAt
                    ? `Disetujui ${formatDateTimeWita(memo.approver2ApprovedAt)} WITA`
                    : memo.status === "PENDING_APPROVAL_2"
                      ? "Menunggu respons Atasan 2"
                      : "Menunggu tahap sebelumnya"}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Riwayat Aktivitas
            </h2>

            {!memo.logs || memo.logs.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada riwayat.</p>
            ) : (
              <ol className="space-y-3 border-l border-slate-200 pl-4">
                {memo.logs.map((log) => (
                  <li key={log.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-slate-400" />
                    <div className="font-semibold text-slate-800">
                      {LOG_ACTION_LABELS[log.action] ?? log.action}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {log.actorName} · {formatDateTimeWita(log.createdAt)} WITA
                    </div>
                    {log.note && (
                      <p className="mt-1 text-slate-600 leading-relaxed">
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
