"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Database,
  FileText,
  KeyRound,
  LayoutGrid,
  RefreshCw,
  Search,
  Settings,
  Users,
} from "lucide-react";
import {
  SegmentedTabs,
  type SegmentedTabItem,
} from "@/components/SegmentedTabs";
import type {
  AuditLogBundle,
  AuditLogCounts,
  SerializedAuditLog,
} from "@/lib/audit";
import { formatDateTimeWita } from "@/lib/constants";

type CategoryTabKey =
  | "ALL"
  | "AUTH"
  | "MEMO"
  | "MASTER_DATA"
  | "SETTINGS"
  | "USERS";

const CATEGORY_TABS: Array<{
  key: CategoryTabKey;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { key: "ALL", label: "Semua", icon: LayoutGrid },
  { key: "AUTH", label: "Login & Sesi", icon: KeyRound },
  { key: "MEMO", label: "Memo", icon: FileText },
  { key: "MASTER_DATA", label: "Data Master", icon: Database },
  { key: "SETTINGS", label: "Pengaturan", icon: Settings },
  { key: "USERS", label: "Akun", icon: Users },
];

const CATEGORY_LABELS: Record<string, string> = {
  AUTH: "Login & Sesi",
  MEMO: "Memo",
  MASTER_DATA: "Data Master",
  SETTINGS: "Pengaturan",
  USERS: "Akun",
};

const ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: "Masuk Portal",
  LOGIN_FAILED: "Login Gagal",
  LOGOUT: "Keluar Portal",
  SESSIONS_REVOKED: "Cabut Sesi",
  MEMO_CREATED: "Buat Memo",
  MEMO_UPDATED: "Ubah Memo",
  MEMO_DELETED: "Hapus Draf",
  MEMO_SUBMITTED: "Kirim ke Atasan",
  MEMO_RESUBMITTED: "Ajukan Ulang",
  MEMO_WITHDRAWN: "Tarik ke Draf",
  MEMO_REMINDED: "Kirim Pengingat",
  APPROVAL_APPROVED: "Disetujui Atasan",
  APPROVAL_REVISION: "Diminta Revisi",
  APPROVAL_REJECTED: "Ditolak Atasan",
  MASTER_CREATED: "Tambah Master",
  MASTER_UPDATED: "Ubah Master",
  MASTER_DELETED: "Hapus Master",
  SETTINGS_UPDATED: "Ubah Pengaturan",
  PASSWORD_CHANGED: "Ubah Sandi",
  PROFILE_UPDATED: "Ubah Profil",
  TEST_EMAIL_SENT: "Uji Email SMTP",
  USER_CREATED: "Tambah Akun",
  USER_UPDATED: "Ubah Akun",
};

export function AuditLogsClient({
  initialBundle,
}: {
  initialBundle: AuditLogBundle;
}) {
  const [logs, setLogs] = useState<SerializedAuditLog[]>(initialBundle.logs);
  const [counts, setCounts] = useState<AuditLogCounts>(initialBundle.counts);
  const [category, setCategory] = useState<CategoryTabKey>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const didMountRef = useRef(false);

  const tabItems = useMemo<Array<SegmentedTabItem<CategoryTabKey>>>(
    () =>
      CATEGORY_TABS.map((t) => {
        const badge =
          t.key === "ALL"
            ? counts.all
            : t.key === "AUTH"
              ? counts.auth
              : t.key === "MEMO"
                ? counts.memo
                : t.key === "MASTER_DATA"
                  ? counts.masterData
                  : t.key === "SETTINGS"
                    ? counts.settings
                    : counts.users;
        return {
          key: t.key,
          label: t.label,
          icon: t.icon,
          badge,
        };
      }),
    [counts]
  );

  const loadLogs = useCallback(async (cat: CategoryTabKey, q: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (cat !== "ALL") params.set("category", cat);
      if (q.trim()) params.set("search", q.trim());

      const res = await fetch(`/api/audit-logs?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as AuditLogBundle;
      setLogs(data.logs ?? []);
      if (data.counts) setCounts(data.counts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      loadLogs(category, search);
    }, 220);
    return () => clearTimeout(timer);
  }, [category, search, loadLogs]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#141517]">
            Log Aktivitas Sistem
          </h1>
          <p className="mt-1 text-sm text-[#575b61]">
            Jejak audit terpusat untuk aktivitas masuk portal, pembuatan dan persetujuan memo, perubahan Data Master, serta pengelolaan akun HRD.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => loadLogs(category, search)}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-xs font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            className={`h-3.5 w-3.5 text-[#575b61] ${
              loading ? "animate-spin" : ""
            }`}
          />
          Muat Ulang
        </button>
      </div>

      <div className="rounded-lg border border-[#e5e5e0] bg-white">
        <div className="border-b border-[#efefec] p-3 sm:px-5">
          <SegmentedTabs
            items={tabItems}
            value={category}
            onChange={setCategory}
            ariaLabel="Kategori log aktivitas"
            className="w-full"
          />
        </div>

        <div className="flex flex-col gap-2 border-b border-[#e5e5e0] bg-[#fafaf8]/60 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative w-full sm:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#787d85]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pelaku, nomor memo, atau aktivitas…"
              aria-label="Cari log aktivitas"
              className="w-full rounded-lg border border-[#d6d6d0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141517] placeholder:text-[#787d85] focus:border-[#18191c] focus:outline-none"
            />
          </div>
          <span className="text-xs text-[#787d85] tabular-nums">
            Menampilkan {logs.length} catatan aktivitas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
            <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
              <tr>
                <th className="w-40 px-5 py-3 whitespace-nowrap">Waktu (WITA)</th>
                <th className="w-32 px-4 py-3 whitespace-nowrap">Kategori</th>
                <th className="w-52 px-4 py-3 whitespace-nowrap">Pelaku</th>
                <th className="w-40 px-4 py-3 whitespace-nowrap">Aktivitas</th>
                <th className="pl-4 pr-5 py-3">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efefec] bg-white">
              {loading && logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-xs text-[#787d85]"
                  >
                    Memuat log aktivitas…
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-xs text-[#787d85]"
                  >
                    Belum ada catatan aktivitas yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const isWarn =
                    row.action === "LOGIN_FAILED" ||
                    row.action === "APPROVAL_REJECTED" ||
                    row.action === "MEMO_DELETED" ||
                    row.action === "MASTER_DELETED";
                  const isApproved = row.action === "APPROVAL_APPROVED";
                  const isRevision =
                    row.action === "APPROVAL_REVISION" ||
                    row.action === "MEMO_WITHDRAWN";
                  return (
                    <tr key={row.id} className="hover:bg-[#fafaf8]">
                      <td className="px-5 py-3.5 align-top text-xs text-[#575b61] whitespace-nowrap tabular-nums">
                        {formatDateTimeWita(row.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span className="inline-flex rounded border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#141517]">
                          {CATEGORY_LABELS[row.category] ?? row.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="text-xs font-semibold text-[#141517]">
                          {row.actorName}
                        </div>
                        {row.actorEmail && (
                          <div className="text-[11px] text-[#787d85]">
                            {row.actorEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            isWarn
                              ? "bg-[#fdf0f0] text-[#8f2d2d]"
                              : isApproved
                                ? "bg-[#edf7f2] text-[#17573e]"
                                : isRevision
                                  ? "bg-[#fdf6ea] text-[#8f5109]"
                                  : "bg-[#f1f1ed] text-[#141517]"
                          }`}
                        >
                          {ACTION_LABELS[row.action] ?? row.action}
                        </span>
                      </td>
                      <td className="pl-4 pr-5 py-3.5 align-top">
                        <p className="text-xs leading-relaxed text-[#575b61]">
                          {row.summary}
                        </p>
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
