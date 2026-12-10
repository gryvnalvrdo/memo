"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileDown,
  FilePlus2,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  CLUSTER_OPTIONS,
  formatDateId,
  formatRupiah,
  getClusterLabel,
} from "@/lib/constants";
import type { SerializedMemo } from "@/lib/serializers";

interface Counts {
  total: number;
  needAction: number;
  revision: number;
  draft: number;
  pending1: number;
  pending2: number;
  approved: number;
  rejected: number;
}

interface DashboardClientProps {
  initialMemos: SerializedMemo[];
  initialCounts: Counts;
}

const FILTER_TABS = [
  { key: "ALL", label: "Semua" },
  { key: "NEED_ACTION", label: "Perlu Aksi" },
  { key: "IN_PROGRESS", label: "Dalam Proses" },
  { key: "APPROVED", label: "Disetujui" },
  { key: "REJECTED", label: "Ditolak" },
] as const;

export function DashboardClient({
  initialMemos,
  initialCounts,
}: DashboardClientProps) {
  const [memos, setMemos] = useState<SerializedMemo[]>(initialMemos);
  const [counts, setCounts] = useState<Counts>(initialCounts);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [clusterFilter, setClusterFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState(false);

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
    const timer = setTimeout(() => {
      loadMemos(statusFilter, clusterFilter, search);
    }, 250);
    return () => clearTimeout(timer);
  }, [statusFilter, clusterFilter, search, loadMemos]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Dashboard Memo Internal
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Pantau status persetujuan Atasan 1 dan Atasan 2 secara langsung.
          </p>
        </div>
        <Link
          href="/memos/new"
          className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Buat Memo Baru</span>
        </Link>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter("REVISION_REQUESTED")}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Perlu Revisi</span>
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.revision}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("PENDING_APPROVAL_1")}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Menunggu Atasan 1</span>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.pending1}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("PENDING_APPROVAL_2")}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Menunggu Atasan 2</span>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.pending2}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("APPROVED")}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Disetujui</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.approved}
          </div>
        </button>
      </div>

      {/* Filters & Table Card */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const badgeCount =
                tab.key === "ALL"
                  ? counts.total
                  : tab.key === "NEED_ACTION"
                    ? counts.needAction
                    : tab.key === "IN_PROGRESS"
                      ? counts.pending1 + counts.pending2
                      : tab.key === "APPROVED"
                        ? counts.approved
                        : counts.rejected;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                      active
                        ? "bg-slate-700 text-slate-100"
                        : "bg-white text-slate-600"
                    }`}
                  >
                    {badgeCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              aria-label="Filter cluster"
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Cluster</option>
              {CLUSTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nomor atau perihal..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none sm:w-64"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">Nomor Surat</th>
                <th className="px-4 py-3">Perihal</th>
                <th className="px-4 py-3">Cluster</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3 text-right">Total Biaya</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {memos.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    {loading
                      ? "Memuat daftar memo..."
                      : "Belum ada memo yang sesuai filter saat ini."}
                  </td>
                </tr>
              ) : (
                memos.map((memo) => {
                  const isRevision = memo.status === "REVISION_REQUESTED";
                  return (
                    <tr
                      key={memo.id}
                      className={`transition-colors hover:bg-slate-50 ${
                        isRevision ? "border-l-4 border-l-amber-400 bg-amber-50/20" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 align-top font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        <Link
                          href={`/memos/${memo.id}`}
                          className="hover:text-blue-600 hover:underline"
                        >
                          {memo.nomorSurat}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 align-top max-w-xs">
                        <Link
                          href={`/memos/${memo.id}`}
                          className="font-medium text-slate-900 hover:text-blue-600 line-clamp-2"
                        >
                          {memo.perihalSurat}
                        </Link>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {memo.suratDari} → {memo.suratDitujukan}
                        </div>
                        {isRevision && memo.lastRevisionNote && (
                          <div className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800 border border-amber-200 line-clamp-2">
                            Catatan {memo.lastRevisionBy ?? "Atasan"}: {memo.lastRevisionNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-slate-600 whitespace-nowrap">
                        {getClusterLabel(memo.cluster)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateId(memo.tanggalSurat)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {formatRupiah(memo.totalBiaya)}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <StatusBadge status={memo.status} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/memos/${memo.id}`}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </Link>
                          <a
                            href={`/api/memos/${memo.id}/pdf?download=1`}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            title="Unduh PDF"
                          >
                            <FileDown className="h-3.5 w-3.5" />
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
