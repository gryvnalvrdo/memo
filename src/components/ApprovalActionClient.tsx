"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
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
  totalSteps?: number;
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
  totalSteps = 2,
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
          step < totalSteps
            ? `Keputusan Anda telah dicatat. Sistem otomatis mengirimkan permohonan persetujuan ke Atasan ${step + 1} dan memberi notifikasi di portal HRD.`
            : "Persetujuan akhir Anda telah dicatat. Status memo di portal HRD kini Disetujui Penuh, dan email pemberitahuan beserta dokumen PDF resmi telah dikirim ke HRD.",
      },
      REVISION: {
        title: "Permintaan Revisi Terkirim",
        desc:
          step >= 2
            ? "Memo dikembalikan ke HRD melalui notifikasi portal dan email, serta email pemberitahuan beserta catatan Anda telah dikirim ke Atasan tahap sebelumnya."
            : "Memo dikembalikan ke HRD melalui notifikasi portal dan email beserta catatan revisi Anda.",
      },
      REJECT: {
        title: "Memo Ditolak",
        desc:
          step >= 2
            ? "Penolakan telah dicatat dan dikirim ke HRD melalui portal dan email, serta email pemberitahuan beserta alasan Anda telah dikirim ke Atasan tahap sebelumnya."
            : "Penolakan telah dicatat dan dikirim ke HRD melalui portal dan email beserta alasan Anda.",
      },
    };

    const copy = labelMap[doneResult.action];

    return (
      <div className="min-h-screen bg-[#f6f6f4] px-4 py-12">
        <div className="mx-auto max-w-lg rounded-lg border border-[#e5e5e0] bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#edf7f2] text-[#17573e]">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
          </div>
          <p className="text-xs font-medium text-[#787d85]">{companyName}</p>
          <h1 className="mt-1 text-lg font-semibold text-[#141517]">
            {copy.title}
          </h1>
          <p className="mt-2 text-sm text-[#575b61] leading-relaxed">
            {copy.desc}
          </p>
          <div className="mt-5 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-3 py-2 text-xs text-[#575b61]">
            Nomor Memo:{" "}
            <strong className="font-semibold text-[#141517] tabular-nums">
              {memo.nomorSurat}
            </strong>
          </div>

          {doneResult.nextStepDevUrl && (
            <div className="mt-5 rounded-lg border border-[#dcdcd6] bg-[#fafaf8] p-3 text-left text-xs text-[#141517]">
              <div className="font-semibold">
                Mode Pengujian Lokal: Tautan Atasan {step + 1}
              </div>
              <Link
                href={doneResult.nextStepDevUrl}
                className="mt-1 inline-block font-mono text-[#141517] underline break-all"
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
    <div className="min-h-screen bg-[#f6f6f4] px-4 py-8 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-lg border border-[#e5e5e0] bg-white p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#575b61]">{companyName}</p>
              <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#141517]">
                Konfirmasi Persetujuan Memo Internal
              </h1>
            </div>
            <span className="inline-flex items-center rounded-full border border-[#dcdcd6] bg-[#f4f4f1] px-3 py-1 text-xs font-medium text-[#141517]">
              Tahap {step} dari {totalSteps}: {approverTitle}
            </span>
          </div>
        </header>

        {/* Ringkasan Memo */}
        <section className="rounded-lg border border-[#e5e5e0] bg-white p-6 space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efefec] pb-3.5">
            <div>
              <div className="text-xs text-[#787d85]">Nomor Surat</div>
              <div className="font-semibold text-[#141517] tabular-nums">
                {memo.nomorSurat}
              </div>
            </div>
            <a
              href={`/api/memos/${memo.id}/pdf?token=${encodeURIComponent(token)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
            >
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
              Lihat Format PDF
            </a>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-[#787d85]">Tanggal Surat</div>
              <div className="font-medium text-[#141517] tabular-nums">
                {formatDateId(memo.tanggalSurat)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#787d85]">Cluster dan Divisi</div>
              <div className="font-medium text-[#141517]">
                {getClusterLabel(memo.cluster)} ({memo.divisi})
              </div>
            </div>
            <div>
              <div className="text-xs text-[#787d85]">Surat Ditujukan Kepada</div>
              <div className="font-medium text-[#141517]">
                {memo.suratDitujukan}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#787d85]">Surat Dari</div>
              <div className="font-medium text-[#141517]">{memo.suratDari}</div>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#efefec] pt-4">
            <div>
              <div className="text-xs text-[#787d85]">Perihal Surat</div>
              <div className="font-medium text-[#141517]">
                {memo.perihalSurat}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#787d85]">Pengantar</div>
              <div className="whitespace-pre-line text-[#141517] leading-relaxed">
                {memo.pengantar}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-[#787d85]">Kategori Biaya</div>
                <div className="font-medium text-[#141517]">
                  {memo.kategoriBiaya}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#787d85]">Total Biaya</div>
                <div className="font-semibold text-[#141517] tabular-nums">
                  {formatRupiah(memo.totalBiaya)}
                </div>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#787d85]">Isi / Tujuan</div>
              <div className="whitespace-pre-line text-[#141517] leading-relaxed">
                {memo.isiTujuan}
              </div>
            </div>
            {memo.attachments.length > 0 && (
              <div>
                <div className="text-xs text-[#787d85]">Lampiran</div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {memo.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/attachments/${att.id}?token=${encodeURIComponent(token)}&view=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#f0f0eb]"
                    >
                      <Paperclip aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
                      <span>{att.fileName}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Formulir Keputusan */}
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#e5e5e0] bg-white p-6 space-y-5"
        >
          <h2 className="text-sm font-semibold text-[#141517]">
            Pilih Keputusan Anda
          </h2>

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-lg border border-[#f2d0d0] bg-[#fdf0f0] px-3.5 py-2.5 text-xs text-[#8f2d2d]"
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
                  ? "border-[#1e6f50] bg-[#edf7f2] text-[#17573e]"
                  : "border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#fafaf8]"
              }`}
            >
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-[#1e6f50]" />
              <div>
                <div className="text-xs font-semibold">Setujui</div>
                <div className="text-[11px] opacity-85">Lanjutkan proses</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAction("REVISION")}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                action === "REVISION"
                  ? "border-[#b4690e] bg-[#fdf6ea] text-[#8f5109]"
                  : "border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#fafaf8]"
              }`}
            >
              <RotateCcw aria-hidden="true" className="h-5 w-5 shrink-0 text-[#b4690e]" />
              <div>
                <div className="text-xs font-semibold">Minta Revisi</div>
                <div className="text-[11px] opacity-85">Kembalikan ke HRD</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAction("REJECT")}
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors ${
                action === "REJECT"
                  ? "border-[#b43c3c] bg-[#fdf0f0] text-[#8f2d2d]"
                  : "border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#fafaf8]"
              }`}
            >
              <XCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-[#b43c3c]" />
              <div>
                <div className="text-xs font-semibold">Tolak</div>
                <div className="text-[11px] opacity-85">Hentikan pengajuan</div>
              </div>
            </button>
          </div>

          <div>
            <label
              htmlFor="approvalNote"
              className="mb-1.5 block text-xs font-medium text-[#575b61]"
            >
              Catatan atau Alasan{" "}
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
                  ? "Tambahkan catatan singkat jika diperlukan…"
                  : "Tuliskan bagian yang perlu direvisi atau alasan penolakan…"
              }
              className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full cursor-pointer rounded-lg px-4 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-60 ${
              action === "APPROVE"
                ? "bg-[#1e6f50] hover:bg-[#17573e]"
                : action === "REVISION"
                  ? "bg-[#b4690e] hover:bg-[#8f5109]"
                  : "bg-[#992f2f] hover:bg-[#7d2525]"
            }`}
          >
            {submitting
              ? "Memproses Keputusan…"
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
