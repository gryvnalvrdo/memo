"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  FileUp,
  Paperclip,
  Plus,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { ComboSelectDropdown } from "@/components/ComboSelectDropdown";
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
  userRole?: "ADMIN" | "HRD";
  nextSequenceNumber: number;
  memoPrefix: string;
  defaultDivision: string;
  companyName: string;
  closingText: string;
  creatorName: string;
  defaultApproversList?: Array<{ title: string; email: string }>;
  defaultApprovers?: {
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

interface ApproverRowState {
  key: string;
  title: string;
  email: string;
}

type ModalState =
  | { kind: "validation"; title: string; errors: string[] }
  | { kind: "confirm" }
  | null;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function MemoForm({
  mode,
  userRole = "HRD",
  nextSequenceNumber,
  memoPrefix,
  defaultDivision,
  companyName,
  closingText,
  creatorName,
  defaultApproversList,
  defaultApprovers,
  masterData,
  initialMemo,
}: MemoFormProps) {
  const isAdmin = userRole === "ADMIN";
  const router = useRouter();
  const today = new Date();
  const defaultDateStr = today.toISOString().slice(0, 10);
  const keySeqRef = useRef(1);
  const nextKey = () => {
    const val = `app-${keySeqRef.current}`;
    keySeqRef.current += 1;
    return val;
  };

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
  const [closingTextValue, setClosingTextValue] = useState(
    initialMemo?.closingText || closingText
  );
  const [createdByName, setCreatedByName] = useState(
    initialMemo?.createdByName ?? creatorName
  );

  const initialApproverRows: ApproverRowState[] = (() => {
    if (initialMemo?.approvers && initialMemo.approvers.length > 0) {
      return initialMemo.approvers.map((a, idx) => ({
        key: `init-${idx}-${a.step}`,
        title: a.title,
        email: a.email,
      }));
    }
    if (defaultApproversList && defaultApproversList.length > 0) {
      return defaultApproversList.map((a, idx) => ({
        key: `def-${idx}`,
        title: a.title,
        email: a.email,
      }));
    }
    const legacy: ApproverRowState[] = [];
    if (defaultApprovers?.approver1Title) {
      legacy.push({
        key: "leg-1",
        title: defaultApprovers.approver1Title,
        email: defaultApprovers.approver1Email,
      });
    }
    if (defaultApprovers?.approver2Title) {
      legacy.push({
        key: "leg-2",
        title: defaultApprovers.approver2Title,
        email: defaultApprovers.approver2Email,
      });
    }
    if (defaultApprovers?.approver3Title) {
      legacy.push({
        key: "leg-3",
        title: defaultApprovers.approver3Title,
        email: defaultApprovers.approver3Email ?? "",
      });
    }
    return legacy.length > 0
      ? legacy
      : [{ key: "leg-fallback", title: "Atasan 1", email: "" }];
  })();

  const [approvers, setApprovers] =
    useState<ApproverRowState[]>(initialApproverRows);
  const [modalState, setModalState] = useState<ModalState>(null);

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

  const getPresetsForStep = useMemo(() => {
    return (step: number) => {
      const rank = (a: MasterDataBundle["approvers"][number]) => {
        const clusterScore =
          a.clusterName === cluster ? 0 : a.clusterName === "" ? 1 : 2;
        const stepScore = a.step === step ? 0 : 1;
        return stepScore * 10 + clusterScore;
      };
      return [...masterData.approvers]
        .sort((a, b) => {
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        })
        .map((a) => ({
          value: a.id,
          label: a.name ? `${a.title} — ${a.name}` : a.title,
          badge: `T${a.step} • ${a.clusterName || "Umum"}`,
        }));
    };
  }, [masterData.approvers, cluster]);

  function handleClusterChange(nextCluster: string) {
    setCluster(nextCluster);
    if (mode !== "create") return;

    const clusterSteps = Array.from(
      new Set(
        masterData.approvers
          .filter((a) => a.clusterName === nextCluster)
          .map((a) => a.step)
      )
    ).sort((a, b) => a - b);

    const steps = clusterSteps.length > 0 ? clusterSteps : [1, 2];

    const resolved: ApproverRowState[] = steps.map((step) => {
      const exactDefault = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === nextCluster && a.isDefault
      );
      if (exactDefault) {
        return {
          key: nextKey(),
          title: exactDefault.title,
          email: exactDefault.email,
        };
      }
      const exactAny = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === nextCluster
      );
      if (exactAny) {
        return {
          key: nextKey(),
          title: exactAny.title,
          email: exactAny.email,
        };
      }
      const globalDefault = masterData.approvers.find(
        (a) => a.step === step && a.clusterName === "" && a.isDefault
      );
      if (globalDefault) {
        return {
          key: nextKey(),
          title: globalDefault.title,
          email: globalDefault.email,
        };
      }
      return {
        key: nextKey(),
        title:
          step === 1
            ? (defaultApprovers?.approver1Title ?? "")
            : step === 2
              ? (defaultApprovers?.approver2Title ?? "")
              : "",
        email:
          step === 1
            ? (defaultApprovers?.approver1Email ?? "")
            : step === 2
              ? (defaultApprovers?.approver2Email ?? "")
              : "",
      };
    });

    setApprovers(resolved);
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

  function handleApplyApproverPreset(index: number, presetId: string) {
    const found = masterData.approvers.find((a) => a.id === presetId);
    if (!found) return;
    setApprovers((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              ...row,
              title: found.title,
              email: found.email || row.email,
            }
          : row
      )
    );
  }

  function updateApproverField(
    index: number,
    field: "title" | "email",
    val: string
  ) {
    setApprovers((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  }

  function moveApprover(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= approvers.length) return;
    setApprovers((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  }

  function removeApprover(index: number) {
    if (approvers.length <= 1) return;
    setApprovers((prev) => prev.filter((_, idx) => idx !== index));
  }

  function addApproverStep() {
    setApprovers((prev) => [...prev, { key: nextKey(), title: "", email: "" }]);
  }

  function validateFormInputs(submitNow: boolean): string[] {
    const issues: string[] = [];
    if (!divisi.trim()) issues.push("Divisi wajib diisi.");
    if (!cluster.trim()) issues.push("Cluster wajib dipilih.");
    if (!ditujukanUnit.trim()) issues.push("Unit tujuan surat wajib diisi.");
    if (!dariUnit.trim()) issues.push("Unit pengirim surat wajib diisi.");
    if (createdByName.trim().length < 2) {
      issues.push("Nama Pembuat Memo minimal 2 karakter.");
    }
    if (perihalSurat.trim().length < 3) {
      issues.push("Perihal Surat minimal 3 karakter.");
    }
    if (pengantar.trim().length < 5) {
      issues.push("Pengantar minimal 5 karakter.");
    }
    if (!kategoriBiaya.trim()) {
      issues.push("Kategori Biaya wajib dipilih terlebih dahulu.");
    }
    if (!Number.isFinite(Number(totalBiaya)) || Number(totalBiaya) < 0) {
      issues.push("Total Biaya harus berupa angka yang valid.");
    }
    if (isiTujuan.trim().length < 5) {
      issues.push("Isi / Tujuan minimal 5 karakter.");
    }
    if (closingTextValue.trim().length < 10) {
      issues.push("Kalimat Penutup minimal 10 karakter.");
    }
    if (approvers.length === 0) {
      issues.push("Minimal 1 tahap atasan persetujuan wajib diisi.");
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    approvers.forEach((app, idx) => {
      const step = idx + 1;
      if (app.title.trim().length < 2) {
        issues.push(`Jabatan Atasan Tahap ${step} minimal 2 karakter.`);
      }
      const cleanEmail = app.email.trim();
      if (submitNow && !cleanEmail) {
        issues.push(`Email Atasan Tahap ${step} wajib diisi sebelum mengirim.`);
      } else if (cleanEmail && !emailRegex.test(cleanEmail)) {
        issues.push(`Format email Atasan Tahap ${step} tidak valid.`);
      }
    });

    return issues;
  }

  async function submitForm(submitNow: boolean) {
    setError("");

    const issues = validateFormInputs(submitNow);
    if (issues.length > 0) {
      setError(issues[0]);
      setModalState({
        kind: "validation",
        title: "Lengkapi Data Memo",
        errors: issues,
      });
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
      formData.set("closingText", closingTextValue.trim());
      formData.set("createdByName", createdByName.trim());
      formData.set(
        "approvers",
        JSON.stringify(
          approvers.map((a) => ({
            title: a.title.trim(),
            email: a.email.trim(),
          }))
        )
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
          const errMsg = data.error ?? "Gagal menyimpan memo.";
          setError(errMsg);
          setModalState({
            kind: "validation",
            title: "Gagal Menyimpan Memo",
            errors: [errMsg],
          });
          return;
        }
        setModalState(null);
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
        const errMsg = patchData.error ?? "Gagal memperbarui memo.";
        setError(errMsg);
        setModalState({
          kind: "validation",
          title: "Gagal Memperbarui Memo",
          errors: [errMsg],
        });
        return;
      }

      if (submitNow) {
        const submitRes = await fetch(`/api/memos/${initialMemo.id}/submit`, {
          method: "POST",
        });
        const submitData = await submitRes.json();
        if (!submitRes.ok) {
          const errMsg =
            submitData.error ??
            "Perubahan tersimpan, namun gagal mengirim ke Atasan 1.";
          setError(errMsg);
          setModalState({
            kind: "validation",
            title: "Gagal Mengirim Memo",
            errors: [errMsg],
          });
          return;
        }
        setModalState(null);
        const devParam = submitData.devApprovalUrl
          ? `?devLink=${encodeURIComponent(submitData.devApprovalUrl)}`
          : "";
        router.push(`/memos/${initialMemo.id}${devParam}`);
        router.refresh();
        return;
      }

      setModalState(null);
      router.push(`/memos/${initialMemo.id}`);
      router.refresh();
    } catch {
      const errMsg = "Terjadi kesalahan jaringan saat menyimpan memo.";
      setError(errMsg);
      setModalState({
        kind: "validation",
        title: "Kesalahan Jaringan",
        errors: [errMsg],
      });
    } finally {
      setSubmittingAction(null);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const issues = validateFormInputs(true);
    if (issues.length > 0) {
      setError(issues[0]);
      setModalState({
        kind: "validation",
        title: "Lengkapi Data Sebelum Mengirim",
        errors: issues,
      });
      return;
    }
    setModalState({ kind: "confirm" });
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

      <form
        noValidate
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
              {isAdmin && (
                <Link
                  href="/master-data"
                  className="text-[11px] font-medium text-[#575b61] underline-offset-2 hover:text-[#141517] hover:underline"
                >
                  Kelola pilihan di Data Master
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="divisi"
                  className="mb-1.5 block text-xs font-medium text-[#575b61]"
                >
                  Divisi
                </label>
                <ComboSelectDropdown
                  id="divisi"
                  ariaLabel="Divisi"
                  value={divisi}
                  onChange={setDivisi}
                  options={divisionSuggestions}
                  uppercase
                  required
                  placeholder="Contoh: HRD"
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
                  <ComboSelectDropdown
                    id="ditujukanUnit"
                    ariaLabel="Unit tujuan surat"
                    value={ditujukanUnit}
                    onChange={setDitujukanUnit}
                    options={unitSuggestions}
                    required
                    placeholder="Contoh: FA, Keuangan, GA…"
                    className="min-w-0 flex-1"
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
                  <ComboSelectDropdown
                    id="dariUnit"
                    ariaLabel="Unit pengirim surat"
                    value={dariUnit}
                    onChange={setDariUnit}
                    options={unitSuggestions}
                    required
                    placeholder="Contoh: HRD…"
                    className="min-w-0 flex-1"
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
              <label
                htmlFor="closingText"
                className="mb-1.5 block text-xs font-medium text-[#575b61]"
              >
                Kalimat Penutup Surat
              </label>
              <textarea
                id="closingText"
                rows={3}
                required
                value={closingTextValue}
                onChange={(e) => setClosingTextValue(e.target.value)}
                placeholder="Tuliskan kalimat penutup yang akan tercetak di bagian bawah memo…"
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#141517]">
                  Alur Persetujuan Atasan ({approvers.length} Tahap)
                </h2>
                <p className="mt-0.5 text-xs text-[#787d85]">
                  Email dikirim berurutan dari Tahap 1 hingga tahap akhir. Anda dapat menambah, menghapus, atau mengurutkan tahap sesuka kebutuhan.
                </p>
              </div>
              {isAdmin && (
                <Link
                  href="/master-data"
                  className="text-[11px] font-medium text-[#575b61] underline-offset-2 hover:text-[#141517] hover:underline"
                >
                  Atur daftar atasan
                </Link>
              )}
            </div>

            <div className="space-y-3">
              {approvers.map((row, idx) => {
                const stepNum = idx + 1;
                const roleHint =
                  approvers.length === 1
                    ? "Pertama & Akhir"
                    : idx === 0
                      ? "Pertama"
                      : idx === approvers.length - 1
                        ? "Akhir"
                        : "Lanjutan";
                const presets = getPresetsForStep(stepNum);

                return (
                  <div
                    key={row.key}
                    className="rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#18191c] text-xs font-semibold text-white tabular-nums">
                          {stepNum}
                        </span>
                        <div>
                          <span className="text-xs font-semibold text-[#141517]">
                            Tahap {stepNum}
                          </span>
                          <span className="ml-1.5 text-[11px] font-medium text-[#787d85]">
                            ({roleHint})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {presets.length > 0 && (
                          <SelectDropdown
                            ariaLabel={`Pilih pejabat preset untuk Tahap ${stepNum}`}
                            size="sm"
                            placeholder="Pilih dari daftar…"
                            value=""
                            onChange={(id) =>
                              handleApplyApproverPreset(idx, id)
                            }
                            options={presets}
                            className="w-48 sm:w-56"
                          />
                        )}

                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveApprover(idx, -1)}
                          title="Geser naik"
                          aria-label={`Geser Tahap ${stepNum} ke atas`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === approvers.length - 1}
                          onClick={() => moveApprover(idx, 1)}
                          title="Geser turun"
                          aria-label={`Geser Tahap ${stepNum} ke bawah`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#e5e5e0] bg-white text-[#575b61] hover:bg-[#f1f1ed] hover:text-[#141517] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowDown
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                          />
                        </button>

                        {approvers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeApprover(idx)}
                            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#f2d0d0] bg-white px-2 text-xs font-medium text-[#8f2d2d] hover:bg-[#fdf0f0]"
                          >
                            <Trash2 aria-hidden="true" className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`approver-title-${row.key}`}
                          className="mb-1 block text-xs font-medium text-[#575b61]"
                        >
                          Jabatan
                        </label>
                        <input
                          id={`approver-title-${row.key}`}
                          type="text"
                          required
                          value={row.title}
                          onChange={(e) =>
                            updateApproverField(idx, "title", e.target.value)
                          }
                          placeholder={`Contoh: Atasan Tahap ${stepNum}`}
                          className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`approver-email-${row.key}`}
                          className="mb-1 block text-xs font-medium text-[#575b61]"
                        >
                          Email Atasan
                        </label>
                        <input
                          id={`approver-email-${row.key}`}
                          type="email"
                          spellCheck={false}
                          value={row.email}
                          onChange={(e) =>
                            updateApproverField(idx, "email", e.target.value)
                          }
                          placeholder="atasan@perusahaan.com…"
                          className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <button
                type="button"
                onClick={addApproverStep}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d6d6d0] bg-white px-3.5 py-2 text-xs font-medium text-[#141517] transition-colors hover:bg-[#fafaf8]"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Tambah Tahap Atasan</span>
              </button>
            </div>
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
            closingText={closingTextValue}
            createdByName={createdByName || creatorName}
            approver1Title={approvers[0]?.title ?? ""}
            approver1ApprovedAt={
              initialMemo?.approvers?.[0]?.approvedAt ??
              initialMemo?.approver1ApprovedAt
            }
            approver2Title={approvers[1]?.title ?? ""}
            approver2ApprovedAt={
              initialMemo?.approvers?.[1]?.approvedAt ??
              initialMemo?.approver2ApprovedAt
            }
            approver3Title={approvers[2]?.title ?? ""}
            approver3ApprovedAt={
              initialMemo?.approvers?.[2]?.approvedAt ??
              initialMemo?.approver3ApprovedAt
            }
            approvers={approvers.map((a, idx) => ({
              step: idx + 1,
              title: a.title,
              approvedAt: initialMemo?.approvers?.[idx]?.approvedAt ?? null,
            }))}
            currentApprovalStep={initialMemo?.currentApprovalStep ?? 0}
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

      {modalState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="memo-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141517]/40 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#dcdcd6] bg-white shadow-2xl">
            {modalState.kind === "validation" ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-[#e5e5e0] bg-[#fdf0f0] px-5 py-4">
                  <div className="flex items-center gap-2.5 text-[#8f2d2d]">
                    <AlertTriangle
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0"
                    />
                    <h3
                      id="memo-modal-title"
                      className="text-sm font-semibold"
                    >
                      {modalState.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalState(null)}
                    aria-label="Tutup peringatan"
                    className="cursor-pointer rounded-md p-1 text-[#8f2d2d] hover:bg-[#fae3e3]"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>

                <div className="px-5 py-4">
                  <p className="text-xs text-[#575b61]">
                    Mohon periksa beberapa hal berikut sebelum melanjutkan:
                  </p>
                  <ul className="mt-2.5 max-h-60 space-y-1.5 overflow-y-auto text-xs text-[#141517]">
                    {modalState.errors.map((err, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b43c3c]" />
                        <span>{err}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex justify-end border-t border-[#e5e5e0] bg-[#fafaf8] px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setModalState(null)}
                    className="cursor-pointer rounded-lg bg-[#18191c] px-4 py-2 text-xs font-medium text-white hover:bg-[#2b2d33]"
                  >
                    Tutup & Perbaiki
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] px-5 py-4">
                  <div className="flex items-center gap-2.5 text-[#141517]">
                    <CheckCircle2
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0 text-[#1e6f50]"
                    />
                    <h3
                      id="memo-modal-title"
                      className="text-sm font-semibold"
                    >
                      Konfirmasi Simpan &amp; Kirim Memo
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => setModalState(null)}
                    aria-label="Tutup konfirmasi"
                    className="cursor-pointer rounded-md p-1 text-[#787d85] hover:bg-[#efefec] hover:text-[#141517] disabled:opacity-40"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3.5 px-5 py-4 text-xs">
                  <p className="text-[#575b61]">
                    Memo akan disimpan dan tautan persetujuan akan langsung dikirim otomatis ke email{" "}
                    <strong className="font-semibold text-[#141517]">
                      Atasan Tahap 1
                    </strong>
                    . Pastikan ringkasan berikut sudah benar:
                  </p>

                  <div className="space-y-1.5 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-3">
                    <div className="flex justify-between gap-3">
                      <span className="text-[#787d85]">Nomor Surat</span>
                      <span className="font-semibold text-[#141517] tabular-nums">
                        {nomorPreview}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#787d85]">Cluster</span>
                      <span className="font-medium text-[#141517]">
                        {cluster}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#787d85]">Total Biaya</span>
                      <span className="font-semibold text-[#141517] tabular-nums">
                        {formatRupiah(totalBiaya || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#787d85]">Pembuat Memo</span>
                      <span className="font-medium text-[#141517]">
                        {createdByName}
                      </span>
                    </div>
                    <div className="pt-1 text-[#787d85]">
                      Perihal:{" "}
                      <span className="font-medium text-[#141517]">
                        {perihalSurat}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-semibold text-[#141517]">
                      Urutan Persetujuan ({approvers.length} Tahap)
                    </div>
                    <ol className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[#e5e5e0] bg-white p-2.5">
                      {approvers.map((app, idx) => (
                        <li
                          key={app.key}
                          className="flex items-start justify-between gap-2"
                        >
                          <span className="font-medium text-[#141517]">
                            {idx + 1}. {app.title}
                          </span>
                          <span className="truncate text-[#575b61]">
                            {app.email}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#f2d0d0] bg-[#fdf0f0] px-3 py-2 text-xs text-[#8f2d2d]"
                    >
                      {error}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-[#e5e5e0] bg-[#fafaf8] px-5 py-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => setModalState(null)}
                    className="cursor-pointer rounded-lg border border-[#d6d6d0] bg-white px-4 py-2 text-xs font-medium text-[#575b61] hover:bg-[#f1f1ed] disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => submitForm(true)}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-xs font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                  >
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {submittingAction === "submit"
                        ? "Mengirim…"
                        : "Ya, Simpan & Kirim"}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
