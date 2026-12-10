"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Paperclip,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { formatDateId, formatRupiah, getClusterLabel } from "@/lib/constants";
import type { SerializedMemo } from "@/lib/serializers";

interface ApprovalActionClientProps {
  token: string;
  companyName: string;
  step: number;
  approverTitle: string;
  memo: SerializedMemo;
  initialIntent?: string;
}

type Choice = "APPROVE" | "REVISION" | "REJECT";

function mapIntent(intent?: string): Choice {
  if (intent === "revision") return "REVISION";
  if (intent === "reject") return "REJECT";
  return "APPROVE";
}

export function ApprovalActionClient({
  token,
  companyName,
  step,
  approverTitle,
  memo,
  initialIntent,
}: ApprovalActionClientProps) {
  const [action, setAction] = useState<Choice>(mapIntent(initialIntent));
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneResult, setDoneResult] = useState<{
    action: Choice;
    nextStepDevUrl?: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (
      (action === "REVISION" || action === "REJECT") &&
      note.trim().length < 5
    ) {
      setError(
        "Mohon isi catatan atau alasan minimal 5 karakter agar HRD mengetahui detailnya."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/approvals/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memproses keputusan Anda.");
        return;
      }
      setDoneResult({
        action,
        nextStepDevUrl: data.nextStepDevUrl,
      });
    } catch {
      setError("Terjadi kesalahan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (doneResult) {
    const labelMap: Record<Choice, { title: string; desc: string }> = {
      APPROVE: {
        title: "Memo Berhasil Disetujui",
        desc:
          step === 1
            ? "Keputusan Anda telah dicatat. Sistem otomatis mengirimkan permohonan persetujuan ke Atasan 2 dan memberi notifikasi di portal HRD."
            : "Persetujuan final Anda telah dicatat. Status memo di portal HRD kini Disetujui dan PDF resmi siap dicetak.",
      },
      REVISION: {
        title: "Permintaan Revisi Terkirim",
        desc:
          step === 2
            ? "Memo dikembalikan ke HRD melalui notifikasi portal, dan email informasi (FYI) beserta catatan Anda telah dikirim ke Atasan 1."
            : "Memo dikembalikan ke HRD melalui notifikasi portal beserta catatan revisi Anda.",
      },
      REJECT: {
        title: "Memo Ditolak",
        desc:
          step === 2
            ? "Penolakan telah dicatat di portal HRD dan email informasi (FYI) beserta alasan Anda telah dikirim ke Atasan 1."
            : "Penolakan telah dicatat di portal HRD beserta alasan Anda.",
      },
    };

    const copy = labelMap[doneResult.action];

    return (
      <div className="min-h-screen bg-[#f8fafc] px-4 py-12">
        <div className="mx-auto max-w-lg rounded-lg border border-slate-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
            {companyName}
          </p>
          <h1 className="mt-1 text-lg font-semibold text-slate-900">
            {copy.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {copy.desc}
          </p>
          <div className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Nomor Memo: <strong className="text-slate-900">{memo.nomorSurat}</strong>
          </div>

          {doneResult.nextStepDevUrl && (
            <div className="mt-5 rounded-md border border-sky-200 bg-sky-50 p-3 text-left text-xs text-sky-900">
              <div className="font-semibold">Mode Uji Lokal · Link Atasan 2:</div>
              <Link
                href={doneResult.nextStepDevUrl}
                className="mt-1 inline-block font-mono text-blue-700 underline break-all"
              >
                {doneResult.nextStepDevUrl}
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] px-4 py-8 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 text-white">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {companyName}
                </p>
                <h1 className="text-base font-semibold text-slate-900">
                  Konfirmasi Persetujuan Memo Internal
                </h1>
              </div>
            </div>
            <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
              Tahap {step} dari 2 · {approverTitle}
            </span>
          </div>
        </header>

        {/* Memo Overview */}
        <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs text-slate-500">Nomor Surat</div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {memo.nomorSurat}
              </div>
            </div>
            <a
              href={`/api/memos/${memo.id}/pdf?token=${encodeURIComponent(token)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Lihat Format PDF
            </a>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-slate-500">Tanggal Surat</div>
              <div className="font-medium text-slate-900 tabular-nums">
                {formatDateId(memo.tanggalSurat)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Cluster / Divisi</div>
              <div className="font-medium text-slate-900">
                {getClusterLabel(memo.cluster)} · {memo.divisi}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Surat Ditujukan Kepada</div>
              <div className="font-medium text-slate-900">
                {memo.suratDitujukan}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Surat Dari</div>
              <div className="font-medium text-slate-900">{memo.suratDari}</div>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div>
              <div className="text-xs text-slate-500">Perihal Surat</div>
              <div className="font-medium text-slate-900">
                {memo.perihalSurat}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Pengantar</div>
              <div className="whitespace-pre-line text-slate-800 leading-relaxed">
                {memo.pengantar}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-500">Kategori Biaya</div>
                <div className="font-medium text-slate-900">
                  {memo.kategoriBiaya}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Biaya</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {formatRupiah(memo.totalBiaya)}
                </div>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Isi / Tujuan</div>
              <div className="whitespace-pre-line text-slate-800 leading-relaxed">
                {memo.isiTujuan}
              </div>
            </div>
            {memo.attachments.length > 0 && (
              <div>
                <div className="text-xs text-slate-500">Lampiran</div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {memo.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/attachments/${att.id}?token=${encodeURIComponent(token)}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-slate-100"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>{att.fileName}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Decision Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-200 bg-white p-6 space-y-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Pilih Keputusan Anda
          </h2>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setAction("APPROVE")}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                action === "APPROVE"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="text-xs font-semibold">Setujui (Approve)</div>
                <div className="text-[11px] opacity-80">Lanjutkan proses</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAction("REVISION")}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                action === "REVISION"
                  ? "border-amber-500 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <RotateCcw className="h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <div className="text-xs font-semibold">Minta Revisi</div>
                <div className="text-[11px] opacity-80">Kembalikan ke HRD</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAction("REJECT")}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                action === "REJECT"
                  ? "border-rose-500 bg-rose-50 text-rose-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <div className="text-xs font-semibold">Tolak (Reject)</div>
                <div className="text-[11px] opacity-80">Hentikan pengajuan</div>
              </div>
            </button>
          </div>

          <div>
            <label
              htmlFor="approvalNote"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Catatan / Alasan{" "}
              {action === "APPROVE" ? "(Opsional)" : "(Wajib diisi)"}
            </label>
            <textarea
              id="approvalNote"
              rows={3}
              required={action !== "APPROVE"}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                action === "APPROVE"
                  ? "Tambahkan catatan singkat jika perlu..."
                  : "Tuliskan bagian yang perlu direvisi atau alasan penolakan..."
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full cursor-pointer rounded-md px-4 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-60 ${
              action === "APPROVE"
                ? "bg-emerald-600 hover:bg-emerald-700"
                : action === "REVISION"
                  ? "bg-amber-600 hover:bg-amber-700"
                  : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            {submitting
              ? "Memproses Keputusan..."
              : action === "APPROVE"
                ? "Konfirmasi Setujui Memo"
                : action === "REVISION"
                  ? "Konfirmasi Kirim Revisi ke HRD"
                  : "Konfirmasi Tolak Memo"}
          </button>
        </form>
      </div>
    </div>
  );
}
