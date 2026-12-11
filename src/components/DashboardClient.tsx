"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileDown,
  FilePlus2,
  LayoutGrid,
  Search,
  XCircle,
} from "lucide-react";
import {
  SegmentedTabs,
  type SegmentedTabItem,
} from "@/components/SegmentedTabs";
import { SelectDropdown } from "@/components/SelectDropdown";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatDateId,
  formatRupiah,
  getClusterLabel,
} from "@/lib/constants";
import type { SerializedMemoRow } from "@/lib/serializers";

interface Counts {
  total: number;
  needAction: number;
  revision: number;
  draft: number;
  pending1: number;
  pending2: number;
  pending3: number;
  approved: number;
  rejected: number;
}

interface DashboardClientProps {
  initialMemos: SerializedMemoRow[];
  initialCounts: Counts;
  clusters: Array<{ name: string }>;
}

const FILTER_TABS = [
  { key: "ALL", label: "Semua", icon: LayoutGrid },
  { key: "NEED_ACTION", label: "Perlu Aksi", icon: AlertCircle },
  { key: "IN_PROGRESS", label: "Dalam Proses", icon: Clock },
  { key: "APPROVED", label: "Disetujui", icon: CheckCircle2 },
  { key: "REJECTED", label: "Ditolak", icon: XCircle },
] as const;

type DashboardTabKey = (typeof FILTER_TABS)[number]["key"];

export function DashboardClient({
  initialMemos,
  initialCounts,
  clusters,
}: DashboardClientProps) {
  const [memos, setMemos] = useState<SerializedMemoRow[]>(initialMemos);
  const [counts, setCounts] = useState<Counts>(initialCounts);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [clusterFilter, setClusterFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const didMountRef = useRef(false);

  const clusterFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "Semua Cluster" },
      ...clusters.map((opt) => ({
        value: opt.name,
        label: opt.name,
      })),
    ],
    [clusters]
  );

  const tabItems: Array<SegmentedTabItem<DashboardTabKey>> = useMemo(
    () =>
      FILTER_TABS.map((tab) => {
        const badge =
          tab.key === "ALL"
            ? counts.total
            : tab.key === "NEED_ACTION"
              ? counts.needAction
              : tab.key === "IN_PROGRESS"
                ? counts.pending1 + counts.pending2 + counts.pending3
                : tab.key === "APPROVED"
                  ? counts.approved
                  : counts.rejected;
        return {
          key: tab.key,
          label: tab.label,
          icon: tab.icon,
          badge,
          badgeTone:
            tab.key === "NEED_ACTION" && counts.needAction > 0
              ? "amber"
              : tab.key === "REJECTED" && counts.rejected > 0
                ? "red"
                : "neutral",
        };
      }),
    [counts]
  );

  const loadMemos = useCallback(
    async (statusVal: string, clusterVal: string, searchVal: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (statusVal !== "ALL") params.set("status", statusVal);
        if (clusterVal !== "ALL") params.set("cluster", clusterVal);
        if (searchVal.trim()) params.set("search", searchVal.trim());

        const res = await fetch(`/api/memos?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        setMemos(data.memos ?? []);
        if (data.counts) setCounts(data.counts);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      loadMemos(statusFilter, clusterFilter, search);
    }, 220);
    return () => clearTimeout(timer);
  }, [statusFilter, clusterFilter, search, loadMemos]);

  const metricSegments = [
    {
      key: "REVISION_REQUESTED",
      label: "Perlu Revisi",
      count: counts.revision,
      accentText: counts.revision > 0 ? "text-[#8f5109]" : "text-[#141517]",
    },
    {
      key: "PENDING_APPROVAL_1",
      label: "Menunggu Atasan 1",
      count: counts.pending1,
      accentText: "text-[#141517]",
    },
    {
      key: "PENDING_APPROVAL_2",
      label: "Menunggu Atasan 2",
      count: counts.pending2,
      accentText: "text-[#141517]",
    },
    {
      key: "PENDING_APPROVAL_3",
      label: "Menunggu Atasan 3+",
      count: counts.pending3,
      accentText: "text-[#141517]",
    },
    {
      key: "APPROVED",
      label: "Disetujui",
      count: counts.approved,
      accentText: "text-[#17573e]",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#141517]">
            Beranda Memo Internal
          </h1>
          <p className="mt-1 text-sm text-[#575b61]">
            Pantau pengajuan serta status persetujuan atasan secara langsung.
          </p>
        </div>
        <Link
          href="/memos/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2b2d33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c]"
        >
          <FilePlus2 aria-hidden="true" className="h-4 w-4" />
          <span>Buat Memo Baru</span>
        </Link>
      </div>

      {/* Bilah Metrik Terpadu */}
      <div className="grid grid-cols-2 divide-y divide-[#e5e5e0] overflow-hidden rounded-lg border border-[#e5e5e0] bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {metricSegments.map((seg) => {
          const isSelected = statusFilter === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              onClick={() => setStatusFilter(isSelected ? "ALL" : seg.key)}
              className={`cursor-pointer px-5 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#18191c] ${
                isSelected ? "bg-[#fafaf8]" : "bg-white hover:bg-[#fafaf8]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#575b61]">
                  {seg.label}
                </span>
                {isSelected && (
                  <span className="rounded bg-[#efefec] px-1.5 py-0.5 text-[10px] font-medium text-[#141517]">
                    Aktif
                  </span>
                )}
              </div>
              <div
                className={`mt-1.5 text-2xl font-semibold tracking-tight tabular-nums ${seg.accentText}`}
              >
                {seg.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tab Penyaring & Tabel Memo */}
      <div className="rounded-lg border border-[#e5e5e0] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#e5e5e0] p-3 lg:flex-row lg:items-center lg:justify-between lg:px-5 lg:py-3">
          <SegmentedTabs
            items={tabItems}
            value={statusFilter as DashboardTabKey}
            onChange={(key) => setStatusFilter(key)}
            ariaLabel="Penyaring status memo"
            className="w-full lg:w-auto"
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SelectDropdown
              ariaLabel="Saring berdasarkan cluster"
              size="sm"
              value={clusterFilter}
              onChange={setClusterFilter}
              options={clusterFilterOptions}
              className="sm:w-44"
            />

            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#787d85]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nomor atau perihal…"
                aria-label="Cari memo"
                className="w-full rounded-lg border border-[#d6d6d0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141517] placeholder:text-[#787d85] focus:border-[#18191c] focus:outline-none sm:w-64"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
            <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
              <tr>
                <th className="px-5 py-3">Nomor Surat</th>
                <th className="px-4 py-3">Perihal</th>
                <th className="px-4 py-3">Cluster</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3 text-right">Total Biaya</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efefec] bg-white">
              {memos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <div className="mx-auto max-w-sm space-y-2">
                      <p className="text-sm font-medium text-[#141517]">
                        {loading
                          ? "Memuat daftar memo…"
                          : counts.total === 0
                            ? "Belum ada memo internal"
                            : "Tidak ada memo yang cocok dengan pencarian"}
                      </p>
                      <p className="text-xs text-[#575b61]">
                        {counts.total === 0
                          ? "Buat memo pertama untuk mendapatkan nomor surat otomatis dan mengirim persetujuan ke Atasan 1."
                          : "Ubah kata kunci pencarian atau pilih tab status lainnya."}
                      </p>
                      {!loading && counts.total === 0 && (
                        <div className="pt-2">
                          <Link
                            href="/memos/new"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#18191c] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2b2d33]"
                          >
                            <FilePlus2 aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Buat Memo Pertama</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                memos.map((memo) => {
                  const isRevision = memo.status === "REVISION_REQUESTED";
                  return (
                    <tr
                      key={memo.id}
                      className={`transition-colors ${
                        isRevision
                          ? "bg-[#fdf9f2] hover:bg-[#fbf3e4]"
                          : "hover:bg-[#fafaf8]"
                      }`}
                    >
                      <td className="px-5 py-3.5 align-top font-medium text-[#141517] whitespace-nowrap tabular-nums">
                        <Link
                          href={`/memos/${memo.id}`}
                          className="underline-offset-2 hover:underline"
                        >
                          {memo.nomorSurat}
                        </Link>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 align-top">
                        <Link
                          href={`/memos/${memo.id}`}
                          className="font-medium text-[#141517] underline-offset-2 hover:underline line-clamp-2"
                        >
                          {memo.perihalSurat}
                        </Link>
                        <div className="mt-0.5 text-xs text-[#575b61]">
                          Dari {memo.suratDari} kepada {memo.suratDitujukan}
                        </div>
                        {isRevision && memo.lastRevisionNote && (
                          <div className="mt-1.5 rounded-md border border-[#f2dec0] bg-white px-2.5 py-1.5 text-xs text-[#8f5109] line-clamp-2">
                            Catatan {memo.lastRevisionBy ?? "Atasan"}: {memo.lastRevisionNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs font-medium text-[#141517] whitespace-nowrap">
                        {getClusterLabel(memo.cluster)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#575b61] whitespace-nowrap tabular-nums">
                        {formatDateId(memo.tanggalSurat)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right text-xs font-medium text-[#141517] whitespace-nowrap tabular-nums">
                        {formatRupiah(memo.totalBiaya)}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <StatusBadge
                          status={memo.status}
                          currentStep={memo.currentApprovalStep}
                        />
                      </td>
                      <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/memos/${memo.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
                          >
                            <Eye aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
                            Detail
                          </Link>
                          <a
                            href={`/api/memos/${memo.id}/pdf?download=1`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
                            title="Unduh PDF"
                          >
                            <FileDown aria-hidden="true" className="h-3.5 w-3.5 text-[#575b61]" />
                            PDF
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
