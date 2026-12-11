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
import { MemoDocumentSheet } from "@/components/MemoDocumentSheet";
import { SelectDropdown } from "@/components/SelectDropdown";
import {
  MONTH_OPTIONS,
  formatMemoNumber,
  formatRupiah,
  formatSuratParty,
  getClusterLabel,
} from "@/lib/constants";
import type { MasterDataBundle } from "@/lib/master-data";
import type { SerializedMemo } from "@/lib/serializers";

interface MemoFormProps {
  mode: "create" | "edit";
  nextSequenceNumber: number;
  memoPrefix: string;
  defaultDivision: string;
  companyName: string;
  closingText: string;
  creatorName: string;
  defaultApprovers: {
    approver1Title: string;
    approver1Email: string;
    approver2Title: string;
    approver2Email: string;
    approver3Title?: string;
    approver3Email?: string;
  };
  masterData: MasterDataBundle;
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
  companyName,
  closingText,
  creatorName,
  defaultApprovers,
  masterData,
  initialMemo,
}: MemoFormProps) {
  const router = useRouter();
  const today = new Date();
  const defaultDateStr = today.toISOString().slice(0, 10);

  const defaultCluster =
    masterData.clusters[0]?.name ?? "Head Office";
  const defaultScope = masterData.scopes[0]?.name ?? "HO";

  const [divisi, setDivisi] = useState(
    initialMemo?.divisi ?? defaultDivision ?? "HRD"
  );
  const [cluster, setCluster] = useState(
    initialMemo ? getClusterLabel(initialMemo.cluster) : defaultCluster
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
  const [ditujukanScope, setDitujukanScope] = useState<string>(
    initialMemo?.ditujukanScope === "CLUSTER"
      ? "Cluster"
      : (initialMemo?.ditujukanScope ?? defaultScope)
  );
  const [dariUnit, setDariUnit] = useState(initialMemo?.dariUnit ?? "HRD");
  const [dariScope, setDariScope] = useState<string>(
    initialMemo?.dariScope === "CLUSTER"
      ? "Cluster"
      : (initialMemo?.dariScope ?? defaultScope)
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
  const [createdByName, setCreatedByName] = useState(
    initialMemo?.createdByName ?? creatorName
  );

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
  const [approver3Title, setApprover3Title] = useState(
    initialMemo?.approver3Title ?? defaultApprovers.approver3Title ?? ""
  );
  const [approver3Email, setApprover3Email] = useState(
    initialMemo?.approver3Email ?? defaultApprovers.approver3Email ?? ""
  );
  const [useApprover3, setUseApprover3] = useState(
    Boolean(
      initialMemo?.approver3Title?.trim() ||
        defaultApprovers.approver3Title?.trim()
    )
  );

  const [selectedApprover1Id, setSelectedApprover1Id] = useState("");
  const [selectedApprover2Id, setSelectedApprover2Id] = useState("");
  const [selectedApprover3Id, setSelectedApprover3Id] = useState("");

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>(
    []
  );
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

  const clusterOptions = useMemo(() => {
    const names = masterData.clusters.map((c) => c.name);
    if (cluster && !names.includes(cluster)) {
      names.unshift(cluster);
    }
    return names.map((name) => ({ value: name, label: name }));
  }, [masterData.clusters, cluster]);

  const scopeOptions = useMemo(() => {
    const names = masterData.scopes.map((s) => s.name);
    for (const s of [ditujukanScope, dariScope]) {
      if (s && !names.includes(s)) names.push(s);
    }
    return names.map((name) => ({ value: name, label: name }));
  }, [masterData.scopes, ditujukanScope, dariScope]);

  const costCategoryOptions = useMemo(
    () =>
      masterData.costCategories.map((c) => ({
        code: c.code,
        name: c.name,
        value: c.value,
      })),
    [masterData.costCategories]
  );

  const divisionSuggestions = useMemo(
    () =>
      masterData.units
        .filter((u) => u.kind === "ALL" || u.kind === "DIVISION")
        .map((u) => u.name),
    [masterData.units]
  );

  const unitSuggestions = useMemo(
    () =>
      masterData.units
        .filter((u) => u.kind === "ALL" || u.kind === "UNIT")
        .map((u) => u.name),
    [masterData.units]
  );

  const buildPresetsForStep = useMemo(() => {
    return (step: 1 | 2 | 3) => {
      const items = masterData.approvers.filter((a) => a.step === step);
      const rank = (a: (typeof items)[number]) =>
        a.clusterName === cluster ? 0 : a.clusterName === "" ? 1 : 2;
      return [...items]
        .sort((a, b) => {
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        })
        .map((a) => ({
          value: a.id,
          label: a.name ? `${a.title} — ${a.name}` : a.title,
          badge: a.clusterName || "Umum",
        }));
    };
  }, [masterData.approvers, cluster]);

  const approver1Presets = useMemo(
    () => buildPresetsForStep(1),
    [buildPresetsForStep]
  );
  const approver2Presets = useMemo(
    () => buildPresetsForStep(2),
    [buildPresetsForStep]
  );
  const approver3Presets = useMemo(
    () => buildPresetsForStep(3),
    [buildPresetsForStep]
  );

  function handleClusterChange(nextCluster: string) {
    setCluster(nextCluster);
    if (mode !== "create") return;

    const pickDefault = (
      step: 1 | 2,
      fallbackTitle: string,
      fallbackEmail: string
    ) => {
      const exactDefault = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === nextCluster && a.isDefault
      );
      if (exactDefault) return exactDefault;
      const exactAny = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === nextCluster
      );
      if (exactAny) return exactAny;
      const globalDefault = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === "" && a.isDefault
      );
      if (globalDefault) return globalDefault;
      return { id: "", title: fallbackTitle, email: fallbackEmail };
    };

    const next1 = pickDefault(
      1,
      defaultApprovers.approver1Title,
      defaultApprovers.approver1Email
    );
    const next2 = pickDefault(
      2,
      defaultApprovers.approver2Title,
      defaultApprovers.approver2Email
    );
    const next3 =
      masterData.approvers.find(
        (a) => a.step === 3 && a.clusterName === nextCluster && a.isDefault
      ) ??
      masterData.approvers.find(
        (a) => a.step === 3 && a.clusterName === nextCluster
      );

    setSelectedApprover1Id(next1.id);
    setApprover1Title(next1.title);
    setApprover1Email(next1.email);

    setSelectedApprover2Id(next2.id);
    setApprover2Title(next2.title);
    setApprover2Email(next2.email);

    if (next3) {
      setUseApprover3(true);
      setSelectedApprover3Id(next3.id);
      setApprover3Title(next3.title);
      setApprover3Email(next3.email);
    } else {
      setUseApprover3(false);
      setSelectedApprover3Id("");
      setApprover3Title("");
      setApprover3Email("");
    }
  }

  const monthOptions = useMemo(
    () =>
      MONTH_OPTIONS.map((m) => ({
        value: String(m.value),
        label: m.label.replace(/\s*\([IVX]+\)$/, ""),
        badge: m.roman,
      })),
    []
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

  function handlePickApproverPreset(step: 1 | 2 | 3, id: string) {
    const found = masterData.approvers.find((a) => a.id === id);
    if (!found) return;
    if (step === 1) {
      setSelectedApprover1Id(id);
      setApprover1Title(found.title);
      if (found.email) setApprover1Email(found.email);
    } else if (step === 2) {
      setSelectedApprover2Id(id);
      setApprover2Title(found.title);
      if (found.email) setApprover2Email(found.email);
    } else {
      setSelectedApprover3Id(id);
      setApprover3Title(found.title);
      if (found.email) setApprover3Email(found.email);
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
      formData.set("createdByName", createdByName.trim());
      formData.set("approver1Title", approver1Title.trim());
      formData.set("approver1Email", approver1Email.trim());
      formData.set("approver2Title", approver2Title.trim());
      formData.set("approver2Email", approver2Email.trim());
      formData.set(
        "approver3Title",
        useApprover3 ? approver3Title.trim() : ""
      );
      formData.set(
        "approver3Email",
        useApprover3 ? approver3Email.trim() : ""
      );
      if (removedAttachmentIds.length > 0) {
        formData.set("removeAttachmentIds", removedAttachmentIds.join(","));
      }

      for (const file of selectedFiles) {
        formData.append("lampiran", file);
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

  const keptExistingAttachments = (initialMemo?.attachments ?? []).filter(
    (att) => !removedAttachmentIds.includes(att.id)
  );
  const totalAttachmentCount =
    keptExistingAttachments.length + selectedFiles.length;

  function handleAddFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const availableSlots = 5 - totalAttachmentCount;
    if (availableSlots <= 0) {
      setError("Maksimal 5 berkas lampiran per memo.");
      return;
    }

    const accepted: File[] = [];
    for (const file of incoming) {
      if (accepted.length >= availableSlots) {
        setError("Maksimal 5 berkas lampiran per memo.");
        break;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`Ukuran "${file.name}" melebihi batas maksimal 5 MB.`);
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length > 0) {
      setSelectedFiles((prev) => [...prev, ...accepted]);
    }
  }

  const useScopeDropdown = scopeOptions.length > 3;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <Link
          href={initialMemo ? `/memos/${initialMemo.id}` : "/"}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575b61] hover:text-[#141517]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Kembali
        </Link>
        <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-[#141517]">
          {mode === "create" ? "Buat Memo Internal Baru" : "Ubah Memo Internal"}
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

      <datalist id="divisi-suggestions">
        {divisionSuggestions.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>

      <datalist id="unit-suggestions">
        {unitSuggestions.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>

      <form
        onSubmit={handleFormSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
      >
        {/* Kiri: Formulir Memo */}
        <div className="lg:col-span-7 divide-y divide-[#e5e5e0] rounded-lg border border-[#e5e5e0] bg-white">
          <section className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#141517]">
                Identitas dan Waktu Surat
              </h2>
              <Link
                href="/master-data"
                className="text-[11px] font-medium text-[#575b61] underline-offset-2 hover:text-[#141517] hover:underline"
              >
                Kelola pilihan di Data Master
              </Link>
            </div>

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
                  list="divisi-suggestions"
                  required
                  value={divisi}
                  onChange={(e) => setDivisi(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="cluster"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Cluster
                </label>
                <SelectDropdown
                  id="cluster"
                  value={cluster}
                  onChange={handleClusterChange}
                  options={clusterOptions}
                />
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
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                />
              </div>

              <div>
                <label
                  htmlFor="bulanSurat"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Bulan Surat (1–12)
                </label>
                <SelectDropdown
                  id="bulanSurat"
                  value={String(bulanSurat)}
                  onChange={(val) => setBulanSurat(Number(val))}
                  options={monthOptions}
                />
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
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                />
              </div>
            </div>
          </section>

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
                    list="unit-suggestions"
                    required
                    value={ditujukanUnit}
                    onChange={(e) => setDitujukanUnit(e.target.value)}
                    placeholder="Contoh: FA, Keuangan, GA…"
                    className="min-w-0 flex-1 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                  />
                  {useScopeDropdown ? (
                    <SelectDropdown
                      ariaLabel="Lingkup tujuan surat"
                      value={ditujukanScope}
                      onChange={setDitujukanScope}
                      options={scopeOptions}
                      className="w-32"
                    />
                  ) : (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#e5e5e0] bg-[#f1f1ed] p-0.5">
                      {scopeOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDitujukanScope(opt.value)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-all ${
                            ditujukanScope === opt.value
                              ? "border-[#dcdcd6] bg-white font-semibold text-[#141517] shadow-[0_1px_2px_rgba(20,21,23,0.06)]"
                              : "border-transparent font-medium text-[#575b61] hover:text-[#141517]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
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
                    list="unit-suggestions"
                    required
                    value={dariUnit}
                    onChange={(e) => setDariUnit(e.target.value)}
                    placeholder="Contoh: HRD…"
                    className="min-w-0 flex-1 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
                  />
                  {useScopeDropdown ? (
                    <SelectDropdown
                      ariaLabel="Lingkup pengirim surat"
                      value={dariScope}
                      onChange={setDariScope}
                      options={scopeOptions}
                      className="w-32"
                    />
                  ) : (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#e5e5e0] bg-[#f1f1ed] p-0.5">
                      {scopeOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDariScope(opt.value)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-all ${
                            dariScope === opt.value
                              ? "border-[#dcdcd6] bg-white font-semibold text-[#141517] shadow-[0_1px_2px_rgba(20,21,23,0.06)]"
                              : "border-transparent font-medium text-[#575b61] hover:text-[#141517]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#787d85]">
                  Hasil di surat:{" "}
                  <strong className="font-medium text-[#141517]">
                    {dariPreview}
                  </strong>
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="createdByName"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Nama Pembuat Memo (Tercetak di Dokumen & PDF)
              </label>
              <input
                id="createdByName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={createdByName}
                onChange={(e) => setCreatedByName(e.target.value)}
                placeholder="Misal: Dyan Nizaqra Aditama"
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12 sm:max-w-md"
              />
              <p className="mt-1 text-xs text-[#787d85]">
                Nama ini dicetak pada bagian tanda tangan &quot;Dibuat oleh,&quot; dan dapat diubah langsung tanpa mengubah username login.
              </p>
            </div>
          </section>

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
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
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
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="kategoriBiaya"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Kategori Biaya
                </label>
                <CostCategorySelect
                  id="kategoriBiaya"
                  value={kategoriBiaya}
                  onChange={setKategoriBiaya}
                  options={costCategoryOptions}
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
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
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
                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="lampiran"
                  className="block text-xs font-medium text-[#575b61]"
                >
                  Lampiran (PDF, PNG, atau JPG — maks. 5 berkas × 5 MB)
                </label>
                <span className="text-[11px] font-medium text-[#787d85] tabular-nums">
                  {totalAttachmentCount} / 5 berkas
                </span>
              </div>

              {(keptExistingAttachments.length > 0 ||
                selectedFiles.length > 0) && (
                <div className="mb-2.5 space-y-2">
                  {keptExistingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-[#141517]">
                        <Paperclip
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#575b61]"
                        />
                        <span className="truncate font-medium">
                          {att.fileName}
                        </span>
                        <span className="shrink-0 text-[#787d85]">
                          ({formatBytes(att.fileSize)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRemovedAttachmentIds((prev) => [...prev, att.id])
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-[#8f2d2d] hover:underline"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>
                  ))}

                  {selectedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${file.size}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-[#d6d6d0] bg-[#fafaf8] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-[#141517]">
                        <Paperclip
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#575b61]"
                        />
                        <span className="truncate font-medium">
                          {file.name}
                        </span>
                        <span className="shrink-0 text-[#787d85]">
                          ({formatBytes(file.size)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFiles((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#8f2d2d] hover:underline"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {totalAttachmentCount < 5 && (
                <label
                  htmlFor="lampiran"
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#d4d4cc] bg-[#fafaf8] px-4 py-4 text-xs text-[#575b61] transition-colors hover:border-[#b8b8ae] hover:bg-[#f3f3ef]"
                >
                  <FileUp aria-hidden="true" className="h-4 w-4 text-[#787d85]" />
                  <span>
                    {totalAttachmentCount === 0
                      ? "Klik untuk memilih berkas lampiran (opsional, bisa pilih lebih dari 1)"
                      : "Tambah berkas lampiran lagi"}
                  </span>
                  <input
                    id="lampiran"
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      handleAddFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
          </section>

          <section className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#141517]">
                Tujuan Persetujuan Atasan
              </h2>
              <Link
                href="/master-data"
                className="text-[11px] font-medium text-[#575b61] underline-offset-2 hover:text-[#141517] hover:underline"
              >
                Atur daftar atasan
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#141517]">
                  Atasan 1 (Tahap Pertama)
                </div>

                {approver1Presets.length > 0 && (
                  <div>
                    <label
                      htmlFor="approver1Preset"
                      className="mb-1 block text-xs font-medium text-[#575b61]"
                    >
                      Pilih dari Daftar Atasan 1
                    </label>
                    <SelectDropdown
                      id="approver1Preset"
                      size="sm"
                      placeholder="Pilih pejabat Atasan 1…"
                      value={selectedApprover1Id}
                      onChange={(id) => handlePickApproverPreset(1, id)}
                      options={approver1Presets}
                    />
                  </div>
                )}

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
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="approver1Email"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Email Atasan 1
                  </label>
                  <input
                    id="approver1Email"
                    type="email"
                    spellCheck={false}
                    value={approver1Email}
                    onChange={(e) => setApprover1Email(e.target.value)}
                    placeholder="atasan1@perusahaan.com…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#141517]">
                  Atasan 2 ({useApprover3 ? "Tahap Kedua" : "Tahap Akhir"})
                </div>

                {approver2Presets.length > 0 && (
                  <div>
                    <label
                      htmlFor="approver2Preset"
                      className="mb-1 block text-xs font-medium text-[#575b61]"
                    >
                      Pilih dari Daftar Atasan 2
                    </label>
                    <SelectDropdown
                      id="approver2Preset"
                      size="sm"
                      placeholder="Pilih pejabat Atasan 2…"
                      value={selectedApprover2Id}
                      onChange={(id) => handlePickApproverPreset(2, id)}
                      options={approver2Presets}
                    />
                  </div>
                )}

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
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="approver2Email"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Email Atasan 2
                  </label>
                  <input
                    id="approver2Email"
                    type="email"
                    spellCheck={false}
                    value={approver2Email}
                    onChange={(e) => setApprover2Email(e.target.value)}
                    placeholder="atasan2@perusahaan.com…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {useApprover3 ? (
              <div className="rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#141517]">
                    Atasan 3 (Tahap Akhir)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseApprover3(false);
                      setSelectedApprover3Id("");
                      setApprover3Title("");
                      setApprover3Email("");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#8f2d2d] hover:underline"
                  >
                    <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Hapus Tahap 3
                  </button>
                </div>

                {approver3Presets.length > 0 && (
                  <div>
                    <label
                      htmlFor="approver3Preset"
                      className="mb-1 block text-xs font-medium text-[#575b61]"
                    >
                      Pilih dari Daftar Atasan 3
                    </label>
                    <SelectDropdown
                      id="approver3Preset"
                      size="sm"
                      placeholder="Pilih pejabat Atasan 3…"
                      value={selectedApprover3Id}
                      onChange={(id) => handlePickApproverPreset(3, id)}
                      options={approver3Presets}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="approver3Title"
                      className="mb-1 block text-xs font-medium text-[#575b61]"
                    >
                      Jabatan Atasan 3
                    </label>
                    <input
                      id="approver3Title"
                      type="text"
                      required
                      value={approver3Title}
                      onChange={(e) => setApprover3Title(e.target.value)}
                      placeholder="Misal: Direktur"
                      className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="approver3Email"
                      className="mb-1 block text-xs font-medium text-[#575b61]"
                    >
                      Email Atasan 3
                    </label>
                    <input
                      id="approver3Email"
                      type="email"
                      spellCheck={false}
                      value={approver3Email}
                      onChange={(e) => setApprover3Email(e.target.value)}
                      placeholder="atasan3@perusahaan.com…"
                      className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setUseApprover3(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
                >
                  + Tambah Atasan 3 (Opsional)
                </button>
              </div>
            )}
          </section>

          <div className="flex flex-col-reverse gap-3 bg-[#fafaf8] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              disabled={submittingAction !== null}
              onClick={() => submitForm(false)}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d6d6d0] bg-white px-4 py-2 text-sm font-medium text-[#141517] transition-colors hover:bg-[#f3f3ef] disabled:opacity-60"
            >
              <Save aria-hidden="true" className="h-4 w-4 text-[#575b61]" />
              {submittingAction === "draft"
                ? "Menyimpan…"
                : "Simpan sebagai Draf"}
            </button>

            <button
              type="submit"
              disabled={submittingAction !== null}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#18191c] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2b2d33] disabled:opacity-60"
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

        {/* Kanan: Ringkasan Langsung — Pratinjau Dokumen */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-[#575b61]">
              Ringkasan Langsung — Pratinjau Dokumen
            </span>
            <span className="text-[11px] text-[#787d85]">Otomatis A4</span>
          </div>

          <MemoDocumentSheet
            compact
            companyName={companyName}
            nomorSurat={nomorPreview}
            cluster={cluster}
            tanggalSurat={tanggalSurat}
            suratDitujukan={ditujukanPreview}
            suratDari={dariPreview}
            perihalSurat={perihalSurat}
            pengantar={pengantar}
            kategoriBiaya={kategoriBiaya}
            totalBiaya={totalBiaya}
            isiTujuan={isiTujuan}
            closingText={closingText}
            createdByName={createdByName || creatorName}
            approver1Title={approver1Title}
            approver1ApprovedAt={initialMemo?.approver1ApprovedAt}
            approver2Title={approver2Title}
            approver2ApprovedAt={initialMemo?.approver2ApprovedAt}
            approver3Title={useApprover3 ? approver3Title : ""}
            approver3ApprovedAt={initialMemo?.approver3ApprovedAt}
            status={initialMemo?.status ?? "DRAFT"}
            attachments={[
              ...keptExistingAttachments.map((att) => ({
                id: att.id,
                fileName: att.fileName,
              })),
              ...selectedFiles.map((f) => ({ fileName: f.name })),
            ]}
          />
        </aside>
      </form>
    </div>
  );
}
