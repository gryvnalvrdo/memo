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
import {
  CLUSTER_OPTIONS,
  COST_CATEGORY_SUGGESTIONS,
  MONTH_OPTIONS,
  SCOPE_OPTIONS,
  formatMemoNumber,
  formatRupiah,
  formatSuratParty,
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

  async function submitForm(submitNow: boolean) {
    setError("");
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

      // Edit mode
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={initialMemo ? `/memos/${initialMemo.id}` : "/"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </Link>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">
            {mode === "create" ? "Buat Memo Internal Baru" : "Edit Memo Internal"}
          </h1>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">
            Preview Nomor Surat Otomatis
          </div>
          <div className="text-sm font-semibold text-slate-900 tabular-nums">
            {nomorPreview}
          </div>
        </div>
      </div>

      {initialMemo?.status === "REVISION_REQUESTED" &&
        initialMemo.lastRevisionNote && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <div className="font-semibold">
                Memo Diminta Revisi oleh {initialMemo.lastRevisionBy ?? "Atasan"}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                {initialMemo.lastRevisionNote}
              </p>
              <p className="mt-1.5 text-[11px] text-amber-700">
                Setelah diperbaiki dan diajukan ulang, persetujuan akan dimulai kembali dari Atasan 1.
              </p>
            </div>
          </div>
        )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="space-y-6">
        {/* Identitas Surat */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            1. Identitas & Waktu Surat
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="divisi"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Divisi
              </label>
              <input
                id="divisi"
                type="text"
                required
                value={divisi}
                onChange={(e) => setDivisi(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="cluster"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Cluster
              </label>
              <select
                id="cluster"
                value={cluster}
                onChange={(e) => setCluster(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Tanggal Surat
              </label>
              <input
                id="tanggalSurat"
                type="date"
                required
                value={tanggalSurat}
                onChange={(e) => setTanggalSurat(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="bulanSurat"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Bulan Surat (Angka Romawi Otomatis)
              </label>
              <select
                id="bulanSurat"
                value={bulanSurat}
                onChange={(e) => setBulanSurat(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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
                className="mb-1.5 block text-xs font-medium text-slate-700"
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
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        </section>

        {/* Pihak Terkait */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            2. Tujuan & Pengirim Surat
          </h2>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="ditujukanUnit"
                className="block text-xs font-medium text-slate-700"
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
                  placeholder="Misal: FA, Finance, GA"
                  className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
                  {SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDitujukanScope(opt.value)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        ditujukanScope === opt.value
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Hasil di surat: <strong className="text-slate-800">{ditujukanPreview}</strong>
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="dariUnit"
                className="block text-xs font-medium text-slate-700"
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
                  placeholder="Misal: HRD"
                  className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
                  {SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDariScope(opt.value)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        dariScope === opt.value
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Hasil di surat: <strong className="text-slate-800">{dariPreview}</strong>
              </p>
            </div>
          </div>
        </section>

        {/* Isi & Biaya */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            3. Detail Isi & Biaya
          </h2>

          <div>
            <label
              htmlFor="perihalSurat"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Perihal Surat
            </label>
            <input
              id="perihalSurat"
              type="text"
              required
              value={perihalSurat}
              onChange={(e) => setPerihalSurat(e.target.value)}
              placeholder="Contoh: Pengajuan Pembayaran Tagihan Internet XL Home..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="pengantar"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Pengantar
            </label>
            <textarea
              id="pengantar"
              rows={2}
              required
              value={pengantar}
              onChange={(e) => setPengantar(e.target.value)}
              placeholder="Contoh: Sehubungan dengan adanya tagihan..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="kategoriBiaya"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Kategori Biaya
              </label>
              <input
                id="kategoriBiaya"
                type="text"
                list="kategori-biaya-list"
                required
                value={kategoriBiaya}
                onChange={(e) => setKategoriBiaya(e.target.value)}
                placeholder="Pilih atau ketik kategori biaya"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <datalist id="kategori-biaya-list">
                {COST_CATEGORY_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="totalBiaya"
                className="mb-1.5 block text-xs font-medium text-slate-700"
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
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {totalBiaya && (
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Terbaca: {formatRupiah(totalBiaya)}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="isiTujuan"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Isi / Tujuan
            </label>
            <textarea
              id="isiTujuan"
              rows={3}
              required
              value={isiTujuan}
              onChange={(e) => setIsiTujuan(e.target.value)}
              placeholder="Contoh: Maka dengan ini kami mengajukan permohonan pembayaran..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="lampiran"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Lampiran (PDF, PNG, atau JPG — maks 5 MB)
            </label>

            {existingAttachment && !selectedFile && (
              <div className="mb-2 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <Paperclip className="h-3.5 w-3.5 text-slate-500" />
                  <span className="font-medium">{existingAttachment.fileName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setRemoveExistingAttachment(true)}
                  className="inline-flex cursor-pointer items-center gap-1 text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            )}

            <label
              htmlFor="lampiran"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-xs text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              <span>
                {selectedFile
                  ? `File dipilih: ${selectedFile.name}`
                  : "Klik untuk memilih file lampiran (opsional)"}
              </span>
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
          </div>
        </section>

        {/* Approvers */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
            4. Tujuan Approval (Atasan 1 → Atasan 2)
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/50 p-4">
              <div className="text-xs font-semibold text-slate-800">Atasan 1</div>
              <div>
                <label
                  htmlFor="approver1Title"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Jabatan Atasan 1
                </label>
                <input
                  id="approver1Title"
                  type="text"
                  required
                  value={approver1Title}
                  onChange={(e) => setApprover1Title(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="approver1Email"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Email Gmail Atasan 1
                </label>
                <input
                  id="approver1Email"
                  type="email"
                  value={approver1Email}
                  onChange={(e) => setApprover1Email(e.target.value)}
                  placeholder="atasan1@gmail.com"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/50 p-4">
              <div className="text-xs font-semibold text-slate-800">Atasan 2</div>
              <div>
                <label
                  htmlFor="approver2Title"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Jabatan Atasan 2
                </label>
                <input
                  id="approver2Title"
                  type="text"
                  required
                  value={approver2Title}
                  onChange={(e) => setApprover2Title(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="approver2Email"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Email Gmail Atasan 2
                </label>
                <input
                  id="approver2Email"
                  type="email"
                  value={approver2Email}
                  onChange={(e) => setApprover2Email(e.target.value)}
                  placeholder="atasan2@gmail.com"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submittingAction !== null}
            onClick={() => submitForm(false)}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {submittingAction === "draft" ? "Menyimpan..." : "Simpan sebagai Draft"}
          </button>

          <button
            type="submit"
            disabled={submittingAction !== null}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submittingAction === "submit"
              ? "Mengirim..."
              : initialMemo?.status === "REVISION_REQUESTED"
                ? "Simpan & Ajukan Ulang ke Atasan 1"
                : "Simpan & Kirim ke Atasan 1"}
          </button>
        </div>
      </form>
    </div>
  );
}
