"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  FileUp,
  Paperclip,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { CostCategorySelect } from "@/components/CostCategorySelect";
import {
  CLUSTER_OPTIONS,
  MONTH_OPTIONS,
  SCOPE_OPTIONS,
  formatDateId,
  formatMemoNumber,
  formatRupiah,
  formatSuratParty,
  getClusterLabel,
  getMonthRoman,
  type ScopeValue,
} from "@/lib/constants";
import type { SerializedMemo } from "@/lib/serializers";

interface MemoFormProps {
  mode: "create" | "edit";
  nextSequenceNumber: number;
  memoPrefix: string;
  defaultDivision: string;
  defaultApprovers: {
    approver1Title: string;
    approver1Email: string;
    approver2Title: string;
    approver2Email: string;
  };
  initialMemo?: SerializedMemo;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function MemoForm({
  mode,
  nextSequenceNumber,
  memoPrefix,
  defaultDivision,
  defaultApprovers,
  initialMemo,
}: MemoFormProps) {
  const router = useRouter();
  const today = new Date();
  const defaultDateStr = today.toISOString().slice(0, 10);

  const [divisi, setDivisi] = useState(
    initialMemo?.divisi ?? defaultDivision ?? "HRD"
  );
  const [cluster, setCluster] = useState(
    initialMemo?.cluster ?? "HEAD_OFFICE"
  );
  const [tanggalSurat, setTanggalSurat] = useState(
    initialMemo?.tanggalSurat ?? defaultDateStr
  );
  const [bulanSurat, setBulanSurat] = useState<number>(
    initialMemo?.bulanSurat ?? today.getMonth() + 1
  );
  const [tahunSurat, setTahunSurat] = useState<number>(
    initialMemo?.tahunSurat ?? today.getFullYear()
  );

  const [ditujukanUnit, setDitujukanUnit] = useState(
    initialMemo?.ditujukanUnit ?? "FA"
  );
  const [ditujukanScope, setDitujukanScope] = useState<ScopeValue>(
    (initialMemo?.ditujukanScope as ScopeValue) ?? "HO"
  );
  const [dariUnit, setDariUnit] = useState(initialMemo?.dariUnit ?? "HRD");
  const [dariScope, setDariScope] = useState<ScopeValue>(
    (initialMemo?.dariScope as ScopeValue) ?? "HO"
  );

  const [perihalSurat, setPerihalSurat] = useState(
    initialMemo?.perihalSurat ?? ""
  );
  const [pengantar, setPengantar] = useState(initialMemo?.pengantar ?? "");
  const [kategoriBiaya, setKategoriBiaya] = useState(
    initialMemo?.kategoriBiaya ?? ""
  );
  const [totalBiaya, setTotalBiaya] = useState(
    initialMemo ? String(Number(initialMemo.totalBiaya)) : ""
  );
  const [isiTujuan, setIsiTujuan] = useState(initialMemo?.isiTujuan ?? "");

  const [approver1Title, setApprover1Title] = useState(
    initialMemo?.approver1Title ?? defaultApprovers.approver1Title
  );
  const [approver1Email, setApprover1Email] = useState(
    initialMemo?.approver1Email ?? defaultApprovers.approver1Email
  );
  const [approver2Title, setApprover2Title] = useState(
    initialMemo?.approver2Title ?? defaultApprovers.approver2Title
  );
  const [approver2Email, setApprover2Email] = useState(
    initialMemo?.approver2Email ?? defaultApprovers.approver2Email
  );

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingAttachment, setRemoveExistingAttachment] = useState(false);
  const [error, setError] = useState("");
  const [submittingAction, setSubmittingAction] = useState<"draft" | "submit" | null>(
    null
  );

  const sequenceForPreview = initialMemo?.sequenceNumber ?? nextSequenceNumber;

  const nomorPreview = useMemo(
    () =>
      formatMemoNumber(
        sequenceForPreview,
        memoPrefix,
        divisi,
        bulanSurat,
        tahunSurat || today.getFullYear()
      ),
    [sequenceForPreview, memoPrefix, divisi, bulanSurat, tahunSurat, today]
  );

  const ditujukanPreview = formatSuratParty(ditujukanUnit, ditujukanScope);
  const dariPreview = formatSuratParty(dariUnit, dariScope);

  function handleTanggalChange(nextDate: string) {
    setTanggalSurat(nextDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const [y, m] = nextDate.split("-").map(Number);
      if (y >= 2020 && y <= 2100) setTahunSurat(y);
      if (m >= 1 && m <= 12) setBulanSurat(m);
    }
  }

  async function submitForm(submitNow: boolean) {
    setError("");

    if (!kategoriBiaya.trim()) {
      setError("Kategori Biaya wajib dipilih terlebih dahulu.");
      return;
    }

    setSubmittingAction(submitNow ? "submit" : "draft");

    try {
      const formData = new FormData();
      formData.set("divisi", divisi.trim());
      formData.set("cluster", cluster);
      formData.set("tanggalSurat", tanggalSurat);
      formData.set("bulanSurat", String(bulanSurat));
      formData.set("tahunSurat", String(tahunSurat));
      formData.set("ditujukanUnit", ditujukanUnit.trim());
      formData.set("ditujukanScope", ditujukanScope);
      formData.set("dariUnit", dariUnit.trim());
      formData.set("dariScope", dariScope);
      formData.set("perihalSurat", perihalSurat.trim());
      formData.set("pengantar", pengantar.trim());
      formData.set("kategoriBiaya", kategoriBiaya.trim());
      formData.set("totalBiaya", totalBiaya || "0");
      formData.set("isiTujuan", isiTujuan.trim());
      formData.set("approver1Title", approver1Title.trim());
      formData.set("approver1Email", approver1Email.trim());
      formData.set("approver2Title", approver2Title.trim());
      formData.set("approver2Email", approver2Email.trim());
      formData.set("removeAttachment", removeExistingAttachment ? "true" : "false");

      if (selectedFile) {
        formData.set("lampiran", selectedFile);
      }

      if (mode === "create") {
        formData.set("submitNow", submitNow ? "true" : "false");
        const res = await fetch("/api/memos", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Gagal menyimpan memo.");
          return;
        }
        const devParam = data.devApprovalUrl
          ? `?devLink=${encodeURIComponent(data.devApprovalUrl)}`
          : "";
        router.push(`/memos/${data.memo.id}${devParam}`);
        router.refresh();
        return;
      }

      if (!initialMemo) return;
      const patchRes = await fetch(`/api/memos/${initialMemo.id}`, {
        method: "PATCH",
        body: formData,
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        setError(patchData.error ?? "Gagal memperbarui memo.");
        return;
      }

      if (submitNow) {
        const submitRes = await fetch(`/api/memos/${initialMemo.id}/submit`, {
          method: "POST",
        });
        const submitData = await submitRes.json();
        if (!submitRes.ok) {
          setError(
            submitData.error ??
              "Perubahan tersimpan, namun gagal mengirim ke Atasan 1."
          );
          return;
        }
        const devParam = submitData.devApprovalUrl
          ? `?devLink=${encodeURIComponent(submitData.devApprovalUrl)}`
          : "";
        router.push(`/memos/${initialMemo.id}${devParam}`);
        router.refresh();
        return;
      }

      router.push(`/memos/${initialMemo.id}`);
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan memo.");
    } finally {
      setSubmittingAction(null);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitForm(true);
  }

  const existingAttachment =
    !removeExistingAttachment && initialMemo?.attachments?.[0]
      ? initialMemo.attachments[0]
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link
          href={initialMemo ? `/memos/${initialMemo.id}` : "/"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575b61] hover:text-[#141517]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Kembali
        </Link>
        <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-[#141517]">
          {mode === "create" ? "Buat Memo Internal Baru" : "Edit Memo Internal"}
        </h1>
      </div>

      {initialMemo?.status === "REVISION_REQUESTED" &&
        initialMemo.lastRevisionNote && (
          <div className="flex items-start gap-3 rounded-lg border border-[#f2dec0] bg-[#fdf6ea] p-4 text-sm text-[#8f5109]">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-[#b4690e]"
            />
            <div>
              <div className="font-semibold">
                Memo Diminta Revisi oleh {initialMemo.lastRevisionBy ?? "Atasan"}
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                {initialMemo.lastRevisionNote}
              </p>
              <p className="mt-1.5 text-[11px] opacity-90">
                Setelah diperbaiki dan diajukan ulang, persetujuan akan dimulai kembali dari Atasan 1.
              </p>
            </div>
          </div>
        )}

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-[#f2d0d0] bg-[#fdf0f0] px-4 py-3 text-sm text-[#8f2d2d]"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
      >
        {/* Left: Cohesive Document Form */}
        <div className="lg:col-span-8 divide-y divide-[#e5e5e0] rounded-lg border border-[#e5e5e0] bg-white">
          {/* Identitas & Waktu Surat */}
          <section className="p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#141517]">
              Identitas dan Waktu Surat
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="divisi"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Divisi
                </label>
                <input
                  id="divisi"
                  type="text"
                  required
                  value={divisi}
                  onChange={(e) => setDivisi(e.target.value.toUpperCase())}
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="cluster"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Cluster
                </label>
                <select
                  id="cluster"
                  value={cluster}
                  onChange={(e) => setCluster(e.target.value)}
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                >
                  {CLUSTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tanggalSurat"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Tanggal Surat
                </label>
                <input
                  id="tanggalSurat"
                  type="date"
                  required
                  value={tanggalSurat}
                  onChange={(e) => handleTanggalChange(e.target.value)}
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="bulanSurat"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Bulan Surat (1–12)
                </label>
                <select
                  id="bulanSurat"
                  value={bulanSurat}
                  onChange={(e) => setBulanSurat(Number(e.target.value))}
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tahunSurat"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Tahun Surat
                </label>
                <input
                  id="tahunSurat"
                  type="number"
                  min={2020}
                  max={2100}
                  required
                  value={tahunSurat}
                  onChange={(e) => setTahunSurat(Number(e.target.value))}
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                />
              </div>
            </div>
          </section>

          {/* Tujuan & Pengirim */}
          <section className="p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#141517]">
              Tujuan dan Pengirim Surat
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="ditujukanUnit"
                  className="block text-xs font-medium text-[#575b61]"
                >
                  Surat Ditujukan Kepada
                </label>
                <div className="flex gap-2">
                  <input
                    id="ditujukanUnit"
                    type="text"
                    required
                    value={ditujukanUnit}
                    onChange={(e) => setDitujukanUnit(e.target.value)}
                    placeholder="Contoh: FA, Finance, GA…"
                    className="min-w-0 flex-1 rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                  />
                  <div className="inline-flex rounded-md border border-[#d6d6d0] bg-[#fafaf8] p-0.5">
                    {SCOPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDitujukanScope(opt.value)}
                        className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          ditujukanScope === opt.value
                            ? "bg-white text-[#141517] border border-[#e5e5e0]"
                            : "text-[#575b61] hover:text-[#141517]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#787d85]">
                  Hasil di surat:{" "}
                  <strong className="font-medium text-[#141517]">
                    {ditujukanPreview}
                  </strong>
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="dariUnit"
                  className="block text-xs font-medium text-[#575b61]"
                >
                  Surat Dari
                </label>
                <div className="flex gap-2">
                  <input
                    id="dariUnit"
                    type="text"
                    required
                    value={dariUnit}
                    onChange={(e) => setDariUnit(e.target.value)}
                    placeholder="Contoh: HRD…"
                    className="min-w-0 flex-1 rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                  />
                  <div className="inline-flex rounded-md border border-[#d6d6d0] bg-[#fafaf8] p-0.5">
                    {SCOPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDariScope(opt.value)}
                        className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          dariScope === opt.value
                            ? "bg-white text-[#141517] border border-[#e5e5e0]"
                            : "text-[#575b61] hover:text-[#141517]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#787d85]">
                  Hasil di surat:{" "}
                  <strong className="font-medium text-[#141517]">
                    {dariPreview}
                  </strong>
                </p>
              </div>
            </div>
          </section>

          {/* Isi & Kategori Biaya */}
          <section className="p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#141517]">
              Detail Isi dan Biaya
            </h2>

            <div>
              <label
                htmlFor="perihalSurat"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Perihal Surat
              </label>
              <input
                id="perihalSurat"
                type="text"
                required
                value={perihalSurat}
                onChange={(e) => setPerihalSurat(e.target.value)}
                placeholder="Contoh: Pengajuan Pembayaran Tagihan Internet XL Home…"
                className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
              />
            </div>

            <div>
              <label
                htmlFor="pengantar"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Pengantar
              </label>
              <textarea
                id="pengantar"
                rows={2}
                required
                value={pengantar}
                onChange={(e) => setPengantar(e.target.value)}
                placeholder="Contoh: Sehubungan dengan adanya tagihan…"
                className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="kategoriBiaya"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Kategori Biaya (COA)
                </label>
                <CostCategorySelect
                  id="kategoriBiaya"
                  value={kategoriBiaya}
                  onChange={setKategoriBiaya}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="totalBiaya"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Total Biaya (Rp)
                </label>
                <input
                  id="totalBiaya"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={totalBiaya}
                  onChange={(e) => setTotalBiaya(e.target.value)}
                  placeholder="431790"
                  className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
                />
                {totalBiaya && (
                  <p className="mt-1 text-xs text-[#787d85] tabular-nums">
                    Terbaca: {formatRupiah(totalBiaya)}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="isiTujuan"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Isi / Tujuan
              </label>
              <textarea
                id="isiTujuan"
                rows={3}
                required
                value={isiTujuan}
                onChange={(e) => setIsiTujuan(e.target.value)}
                placeholder="Contoh: Maka dengan ini kami mengajukan permohonan pembayaran…"
                className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/15"
              />
            </div>

            <div>
              <label
                htmlFor="lampiran"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Lampiran (PDF, PNG, atau JPG, maksimal 5 MB)
              </label>

              {existingAttachment && !selectedFile && (
                <div className="mb-2 flex items-center justify-between rounded-md border border-[#e5e5e0] bg-[#fafaf8] px-3 py-2 text-xs">
                  <span className="inline-flex min-w-0 items-center gap-2 text-[#141517]">
                    <Paperclip
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[#575b61]"
                    />
                    <span className="truncate font-medium">
                      {existingAttachment.fileName}
                    </span>
                    <span className="shrink-0 text-[#787d85]">
                      ({formatBytes(existingAttachment.fileSize)})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRemoveExistingAttachment(true)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[#8f2d2d] hover:underline"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              )}

              {selectedFile ? (
                <div className="flex items-center justify-between rounded-md border border-[#d6d6d0] bg-[#fafaf8] px-3 py-2.5 text-xs">
                  <span className="inline-flex min-w-0 items-center gap-2 text-[#141517]">
                    <Paperclip
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[#2e5b74]"
                    />
                    <span className="truncate font-medium">
                      {selectedFile.name}
                    </span>
                    <span className="shrink-0 text-[#787d85]">
                      ({formatBytes(selectedFile.size)})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="cursor-pointer text-xs font-medium text-[#8f2d2d] hover:underline"
                  >
                    Ganti / Hapus
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="lampiran"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#d4d4cc] bg-[#fafaf8] px-4 py-4 text-xs text-[#575b61] transition-colors hover:border-[#b8b8ae] hover:bg-[#f3f3ef]"
                >
                  <FileUp aria-hidden="true" className="h-4 w-4 text-[#787d85]" />
                  <span>Klik untuk memilih file lampiran (opsional)</span>
                  <input
                    id="lampiran"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setSelectedFile(file);
                    }}
                  />
                </label>
              )}
            </div>
          </section>

          {/* Tujuan Persetujuan */}
          <section className="p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#141517]">
              Tujuan Persetujuan Atasan
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#141517]">
                  Atasan 1 (Tahap Pertama)
                </div>
                <div>
                  <label
                    htmlFor="approver1Title"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Jabatan Atasan 1
                  </label>
                  <input
                    id="approver1Title"
                    type="text"
                    required
                    value={approver1Title}
                    onChange={(e) => setApprover1Title(e.target.value)}
                    className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="approver1Email"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Email Gmail Atasan 1
                  </label>
                  <input
                    id="approver1Email"
                    type="email"
                    spellCheck={false}
                    value={approver1Email}
                    onChange={(e) => setApprover1Email(e.target.value)}
                    placeholder="atasan1@gmail.com…"
                    className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#141517]">
                  Atasan 2 (Tahap Akhir)
                </div>
                <div>
                  <label
                    htmlFor="approver2Title"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Jabatan Atasan 2
                  </label>
                  <input
                    id="approver2Title"
                    type="text"
                    required
                    value={approver2Title}
                    onChange={(e) => setApprover2Title(e.target.value)}
                    className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="approver2Email"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Email Gmail Atasan 2
                  </label>
                  <input
                    id="approver2Email"
                    type="email"
                    spellCheck={false}
                    value={approver2Email}
                    onChange={(e) => setApprover2Email(e.target.value)}
                    placeholder="atasan2@gmail.com…"
                    className="w-full rounded-md border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-col-reverse gap-3 bg-[#fafaf8] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              disabled={submittingAction !== null}
              onClick={() => submitForm(false)}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#d6d6d0] bg-white px-4 py-2 text-sm font-medium text-[#141517] transition-colors hover:bg-[#f3f3ef] disabled:opacity-60"
            >
              <Save aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
              {submittingAction === "draft"
                ? "Menyimpan…"
                : "Simpan sebagai Draft"}
            </button>

            <button
              type="submit"
              disabled={submittingAction !== null}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#18191c] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2b2d33] disabled:opacity-60"
            >
              <Send aria-hidden="true" className="h-4 w-4" />
              {submittingAction === "submit"
                ? "Mengirim…"
                : initialMemo?.status === "REVISION_REQUESTED"
                  ? "Simpan dan Ajukan Ulang"
                  : "Simpan dan Kirim ke Atasan 1"}
            </button>
          </div>
        </div>

        {/* Right: Sticky Live Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-lg border border-[#e5e5e0] bg-white p-5 space-y-4">
          <div className="border-b border-[#e5e5e0] pb-3">
            <div className="text-xs font-medium text-[#575b61]">
              Nomor Surat Otomatis
            </div>
            <div className="mt-1 text-base font-semibold text-[#141517] tabular-nums">
              {nomorPreview}
            </div>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-[#575b61]">Tanggal / Bulan</dt>
              <dd className="text-right font-medium text-[#141517] tabular-nums">
                {formatDateId(tanggalSurat)} ({getMonthRoman(bulanSurat)})
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#575b61]">Cluster</dt>
              <dd className="text-right font-medium text-[#2e5b74]">
                {getClusterLabel(cluster)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#575b61]">Ditujukan Kepada</dt>
              <dd className="text-right font-medium text-[#141517]">
                {ditujukanPreview}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#575b61]">Surat Dari</dt>
              <dd className="text-right font-medium text-[#141517]">
                {dariPreview}
              </dd>
            </div>
            <div className="border-t border-[#efefec] pt-3">
              <dt className="text-[#575b61]">Kategori Biaya</dt>
              <dd className="mt-0.5 font-medium text-[#2e5b74] break-words">
                {kategoriBiaya || "Belum dipilih"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#575b61]">Total Biaya</dt>
              <dd className="text-right font-semibold text-[#141517] tabular-nums">
                {totalBiaya ? formatRupiah(totalBiaya) : "Rp0"}
              </dd>
            </div>
          </dl>

          <div className="border-t border-[#e5e5e0] pt-3 space-y-2">
            <div className="text-xs font-medium text-[#575b61]">
              Alur Persetujuan
            </div>
            <ol className="space-y-1.5 text-xs text-[#141517]">
              <li className="flex items-center justify-between gap-2">
                <span>1. {approver1Title || "Atasan 1"}</span>
                <span className="truncate text-[11px] text-[#787d85]">
                  {approver1Email || "Belum diisi"}
                </span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>2. {approver2Title || "Atasan 2"}</span>
                <span className="truncate text-[11px] text-[#787d85]">
                  {approver2Email || "Belum diisi"}
                </span>
              </li>
            </ol>
          </div>
        </aside>
      </form>
    </div>
  );
}
