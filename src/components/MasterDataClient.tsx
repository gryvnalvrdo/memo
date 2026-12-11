"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Search,
  Star,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  SegmentedTabs,
  type SegmentedTabItem,
} from "@/components/SegmentedTabs";
import { SelectDropdown } from "@/components/SelectDropdown";
import type {
  MasterApproverItem,
  MasterClusterItem,
  MasterCostCategoryItem,
  MasterDataBundle,
  MasterScopeItem,
  MasterUnitItem,
} from "@/lib/master-data";

type TabKey =
  | "cost-categories"
  | "clusters"
  | "scopes"
  | "units"
  | "approvers";

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: typeof Receipt;
}> = [
  { key: "cost-categories", label: "Kategori Biaya", icon: Receipt },
  { key: "clusters", label: "Cluster", icon: MapPin },
  { key: "scopes", label: "Lingkup Surat", icon: Layers },
  { key: "units", label: "Divisi & Unit", icon: Building2 },
  { key: "approvers", label: "Daftar Atasan", icon: UserCheck },
];

const UNIT_KIND_OPTIONS = [
  { value: "ALL", label: "Semua (Divisi & Tujuan/Pengirim)" },
  { value: "DIVISION", label: "Khusus Divisi" },
  { value: "UNIT", label: "Khusus Tujuan / Pengirim" },
] as const;

const STEP_OPTIONS = [
  { value: "1", label: "Tahap 1 (Atasan 1)" },
  { value: "2", label: "Tahap 2 (Atasan 2)" },
  { value: "3", label: "Tahap 3 (Atasan 3)" },
] as const;

export function MasterDataClient({
  initialData,
  userRole,
}: {
  initialData: MasterDataBundle;
  userRole: "ADMIN" | "HRD";
}) {
  const isAdmin = userRole === "ADMIN";
  const [data, setData] = useState<MasterDataBundle>(initialData);
  const [activeTab, setActiveTab] = useState<TabKey>("cost-categories");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Add form states
  const [newClusterName, setNewClusterName] = useState("");
  const [newScopeName, setNewScopeName] = useState("");
  const [newCatCode, setNewCatCode] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [catSearch, setCatSearch] = useState("");
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitKind, setNewUnitKind] = useState("ALL");
  const [newAppStep, setNewAppStep] = useState("1");
  const [newAppCluster, setNewAppCluster] = useState(
    initialData.clusters[0]?.name ?? ""
  );
  const [appClusterFilter, setAppClusterFilter] = useState("ALL");
  const [newAppTitle, setNewAppTitle] = useState("");
  const [newAppName, setNewAppName] = useState("");
  const [newAppEmail, setNewAppEmail] = useState("");
  const [newAppDefault, setNewAppDefault] = useState(false);

  // Inline edit state
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editKind, setEditKind] = useState("ALL");
  const [editStep, setEditStep] = useState("1");
  const [editApproverCluster, setEditApproverCluster] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editApproverName, setEditApproverName] = useState("");
  const [editApproverEmail, setEditApproverEmail] = useState("");

  async function refreshAll() {
    const res = await fetch("/api/master-data", { cache: "no-store" });
    if (res.ok) {
      const fresh = (await res.json()) as MasterDataBundle;
      setData(fresh);
    }
  }

  function switchTab(tab: TabKey) {
    setActiveTab(tab);
    setEditingKey(null);
    setConfirmDeleteKey(null);
    setFeedback(null);
  }

  async function handleCreate(
    entity: TabKey,
    payload: Record<string, unknown>,
    onSuccessReset: () => void
  ) {
    setBusyKey(`create:${entity}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/master-data/${entity}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Gagal menambahkan data.",
        });
        return;
      }
      onSuccessReset();
      await refreshAll();
      setFeedback({ type: "success", text: "Data berhasil ditambahkan." });
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePatch(
    entity: TabKey,
    id: string,
    payload: Record<string, unknown>,
    successText: string
  ) {
    setBusyKey(`patch:${entity}:${id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/master-data/${entity}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Gagal memperbarui data.",
        });
        return;
      }
      setEditingKey(null);
      await refreshAll();
      setFeedback({ type: "success", text: successText });
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDelete(entity: TabKey, id: string) {
    setBusyKey(`delete:${entity}:${id}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/master-data/${entity}/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Gagal menghapus data.",
        });
        return;
      }
      setConfirmDeleteKey(null);
      await refreshAll();
      setFeedback({ type: "success", text: "Data berhasil dihapus." });
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan jaringan." });
    } finally {
      setBusyKey(null);
    }
  }

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return data.costCategories;
    return data.costCategories.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.value.toLowerCase().includes(q)
    );
  }, [data.costCategories, catSearch]);

  const tabItems = useMemo<Array<SegmentedTabItem<TabKey>>>(
    () =>
      TABS.map((tab) => {
        const badge =
          tab.key === "cost-categories"
            ? data.costCategories.length
            : tab.key === "clusters"
              ? data.clusters.length
              : tab.key === "scopes"
                ? data.scopes.length
                : tab.key === "units"
                  ? data.units.length
                  : data.approvers.length;
        return {
          key: tab.key,
          label: tab.label,
          icon: tab.icon,
          badge,
        };
      }),
    [data]
  );

  const approverClusterOptions = useMemo(
    () => [
      { value: "", label: "Semua Cluster (Umum)" },
      ...data.clusters.map((c) => ({ value: c.name, label: c.name })),
    ],
    [data.clusters]
  );

  const approverFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "Semua Cluster" },
      { value: "__GENERAL__", label: "Khusus Umum" },
      ...data.clusters.map((c) => ({ value: c.name, label: c.name })),
    ],
    [data.clusters]
  );

  const filteredApprovers = useMemo(() => {
    if (appClusterFilter === "ALL") return data.approvers;
    if (appClusterFilter === "__GENERAL__") {
      return data.approvers.filter((a) => !a.clusterName);
    }
    return data.approvers.filter((a) => a.clusterName === appClusterFilter);
  }, [data.approvers, appClusterFilter]);

  function renderStatusChip(isActive: boolean) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
          isActive
            ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
            : "border-[#e2e2dc] bg-[#f1f1ed] text-[#575b61]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            isActive ? "bg-[#1e6f50]" : "bg-[#787d85]"
          }`}
        />
        {isActive ? "Aktif" : "Nonaktif"}
      </span>
    );
  }

  function renderRowActions(
    entity: TabKey,
    id: string,
    isActive: boolean,
    onStartEdit: () => void
  ) {
    if (!isAdmin) {
      return <span className="text-xs text-[#787d85]">Hanya baca</span>;
    }
    const delKey = `${entity}:${id}`;
    const isConfirming = confirmDeleteKey === delKey;
    const isBusy = busyKey?.includes(`${entity}:${id}`) ?? false;

    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={onStartEdit}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#141517] hover:bg-[#fafaf8] disabled:opacity-50"
        >
          <Pencil aria-hidden="true" className="h-3 w-3 text-[#575b61]" />
          Ubah
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() =>
            handlePatch(
              entity,
              id,
              { isActive: !isActive },
              isActive ? "Item dinonaktifkan." : "Item diaktifkan kembali."
            )
          }
          className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8] hover:text-[#141517] disabled:opacity-50"
        >
          {isActive ? "Nonaktifkan" : "Aktifkan"}
        </button>

        {isConfirming ? (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleDelete(entity, id)}
              className="cursor-pointer rounded-lg bg-[#992f2f] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#7d2525] disabled:opacity-50"
            >
              Konfirmasi Hapus
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteKey(null)}
              className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-2 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
            >
              Batal
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmDeleteKey(delKey)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#f2d0d0] bg-white px-2.5 py-1 text-xs font-medium text-[#8f2d2d] hover:bg-[#fdf0f0] disabled:opacity-50"
          >
            <Trash2 aria-hidden="true" className="h-3 w-3" />
            Hapus
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#141517]">
          Data Master
        </h1>
        <p className="mt-1 text-sm text-[#575b61]">
          Kelola daftar kategori biaya, cluster, lingkup surat, unit/divisi, dan atasan sesuai kebutuhan HRD tanpa perlu mengubah kode.
        </p>
      </div>

      {!isAdmin && (
        <div className="rounded-lg border border-[#e5e5e0] bg-[#fafaf8] px-4 py-3 text-xs text-[#575b61]">
          <strong className="font-semibold text-[#141517]">Mode Hanya Baca</strong> — Perubahan Data Master hanya dapat dilakukan oleh akun Admin HRD.
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#cce6d9] bg-[#edf7f2] text-[#17573e]"
              : "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="rounded-lg border border-[#e5e5e0] bg-white">
        {/* Tabs */}
        <div className="border-b border-[#e5e5e0] p-3 sm:px-5 sm:py-3">
          <SegmentedTabs
            items={tabItems}
            value={activeTab}
            onChange={switchTab}
            ariaLabel="Kategori Data Master"
          />
        </div>

        {/* TAB: Kategori Biaya */}
        {activeTab === "cost-categories" && (
          <div>
            {isAdmin && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  handleCreate(
                    "cost-categories",
                    { code: newCatCode.trim(), name: newCatName.trim() },
                    () => {
                      setNewCatCode("");
                      setNewCatName("");
                    }
                  );
                }}
                className="flex flex-col gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] p-4 sm:flex-row sm:items-end"
              >
                <div className="sm:w-44">
                  <label
                    htmlFor="newCatCode"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Kode COA (Opsional)
                  </label>
                  <input
                    id="newCatCode"
                    type="text"
                    value={newCatCode}
                    onChange={(e) => setNewCatCode(e.target.value)}
                    placeholder="Misal: 6.4.10.000"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] tabular-nums focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div className="flex-1">
                  <label
                    htmlFor="newCatName"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Nama Kategori Biaya
                  </label>
                  <input
                    id="newCatName"
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Misal: Biaya Kebersihan Kantor…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "create:cost-categories"}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Tambah Kategori
                </button>
              </form>
            )}

            <div className="flex items-center justify-between border-b border-[#efefec] px-5 py-3">
              <div className="relative w-full max-w-sm">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#787d85]"
                />
                <input
                  type="search"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Cari kode atau nama kategori biaya…"
                  aria-label="Cari kategori biaya di Data Master"
                  className="w-full rounded-lg border border-[#d6d6d0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141517] focus:border-[#18191c] focus:outline-none"
                />
              </div>
              <span className="hidden text-xs text-[#787d85] tabular-nums sm:inline">
                Menampilkan {filteredCategories.length} dari{" "}
                {data.costCategories.length} item
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3 w-40">Kode</th>
                    <th className="px-4 py-3">Nama Kategori</th>
                    <th className="px-4 py-3 w-32">Status</th>
                    <th className="px-5 py-3 text-right w-72">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {filteredCategories.map((cat: MasterCostCategoryItem) => {
                    const isEditing = editingKey === `cost-categories:${cat.id}`;
                    return (
                      <tr key={cat.id} className="hover:bg-[#fafaf8]">
                        {isEditing ? (
                          <>
                            <td className="px-5 py-2.5">
                              <input
                                type="text"
                                value={editCode}
                                onChange={(e) => setEditCode(e.target.value)}
                                aria-label="Ubah kode COA"
                                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-[#18191c] focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                aria-label="Ubah nama kategori"
                                className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              {renderStatusChip(cat.isActive)}
                            </td>
                            <td className="px-5 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePatch(
                                      "cost-categories",
                                      cat.id,
                                      { code: editCode, name: editName },
                                      "Kategori biaya diperbarui."
                                    )
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#18191c] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2b2d33]"
                                >
                                  <Check aria-hidden="true" className="h-3 w-3" />
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingKey(null)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                                >
                                  <X aria-hidden="true" className="h-3 w-3" />
                                  Batal
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-5 py-3 text-xs text-[#575b61] tabular-nums">
                              {cat.code ? (
                                <span className="rounded bg-[#f2f2ee] px-1.5 py-0.5 font-medium text-[#575b61]">
                                  {cat.code}
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-[#141517]">
                              {cat.name}
                            </td>
                            <td className="px-4 py-3">
                              {renderStatusChip(cat.isActive)}
                            </td>
                            <td className="px-5 py-3 text-right whitespace-nowrap">
                              {renderRowActions(
                                "cost-categories",
                                cat.id,
                                cat.isActive,
                                () => {
                                  setEditingKey(`cost-categories:${cat.id}`);
                                  setEditCode(cat.code);
                                  setEditName(cat.name);
                                }
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: Cluster */}
        {activeTab === "clusters" && (
          <div>
            {isAdmin && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  handleCreate(
                    "clusters",
                    { name: newClusterName.trim() },
                    () => setNewClusterName("")
                  );
                }}
                className="flex flex-col gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] p-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="newClusterName"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Nama Cluster Baru
                  </label>
                  <input
                    id="newClusterName"
                    type="text"
                    required
                    value={newClusterName}
                    onChange={(e) => setNewClusterName(e.target.value)}
                    placeholder="Misal: Manado, Gorontalo…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "create:clusters"}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Tambah Cluster
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3">Nama Cluster</th>
                    <th className="px-4 py-3 w-32">Status</th>
                    <th className="px-5 py-3 text-right w-72">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {data.clusters.map((item: MasterClusterItem) => {
                    const isEditing = editingKey === `clusters:${item.id}`;
                    return (
                      <tr key={item.id} className="hover:bg-[#fafaf8]">
                        <td className="px-5 py-3 text-xs font-medium text-[#141517]">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              aria-label="Ubah nama cluster"
                              className="w-full max-w-sm rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                            />
                          ) : (
                            item.name
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {renderStatusChip(item.isActive)}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePatch(
                                    "clusters",
                                    item.id,
                                    { name: editName },
                                    "Cluster diperbarui."
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#18191c] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2b2d33]"
                              >
                                <Check aria-hidden="true" className="h-3 w-3" />
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingKey(null)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                                Batal
                              </button>
                            </div>
                          ) : (
                            renderRowActions(
                              "clusters",
                              item.id,
                              item.isActive,
                              () => {
                                setEditingKey(`clusters:${item.id}`);
                                setEditName(item.name);
                              }
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: Lingkup Surat */}
        {activeTab === "scopes" && (
          <div>
            {isAdmin && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  handleCreate(
                    "scopes",
                    { name: newScopeName.trim() },
                    () => setNewScopeName("")
                  );
                }}
                className="flex flex-col gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] p-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="newScopeName"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Nama Lingkup Surat Baru (Dipakai pada Tujuan & Pengirim)
                  </label>
                  <input
                    id="newScopeName"
                    type="text"
                    required
                    value={newScopeName}
                    onChange={(e) => setNewScopeName(e.target.value)}
                    placeholder="Misal: HO, Cluster, Cabang, Regional…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "create:scopes"}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Tambah Lingkup
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3">Nama Lingkup</th>
                    <th className="px-4 py-3 w-32">Status</th>
                    <th className="px-5 py-3 text-right w-72">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {data.scopes.map((item: MasterScopeItem) => {
                    const isEditing = editingKey === `scopes:${item.id}`;
                    return (
                      <tr key={item.id} className="hover:bg-[#fafaf8]">
                        <td className="px-5 py-3 text-xs font-medium text-[#141517]">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              aria-label="Ubah nama lingkup"
                              className="w-full max-w-sm rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                            />
                          ) : (
                            item.name
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {renderStatusChip(item.isActive)}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePatch(
                                    "scopes",
                                    item.id,
                                    { name: editName },
                                    "Lingkup surat diperbarui."
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#18191c] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2b2d33]"
                              >
                                <Check aria-hidden="true" className="h-3 w-3" />
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingKey(null)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                                Batal
                              </button>
                            </div>
                          ) : (
                            renderRowActions(
                              "scopes",
                              item.id,
                              item.isActive,
                              () => {
                                setEditingKey(`scopes:${item.id}`);
                                setEditName(item.name);
                              }
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: Divisi & Unit */}
        {activeTab === "units" && (
          <div>
            {isAdmin && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  handleCreate(
                    "units",
                    { name: newUnitName.trim(), kind: newUnitKind },
                    () => {
                      setNewUnitName("");
                      setNewUnitKind("ALL");
                    }
                  );
                }}
                className="flex flex-col gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] p-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="newUnitName"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Nama Divisi / Unit
                  </label>
                  <input
                    id="newUnitName"
                    type="text"
                    required
                    value={newUnitName}
                    onChange={(e) => setNewUnitName(e.target.value)}
                    placeholder="Misal: HRD, FA, GA, IT, Legal…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div className="sm:w-64">
                  <label
                    htmlFor="newUnitKind"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Penggunaan
                  </label>
                  <SelectDropdown
                    id="newUnitKind"
                    value={newUnitKind}
                    onChange={setNewUnitKind}
                    options={UNIT_KIND_OPTIONS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "create:units"}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-4 py-2 text-sm font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Tambah Unit
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3">Nama Unit / Divisi</th>
                    <th className="px-4 py-3">Penggunaan</th>
                    <th className="px-4 py-3 w-32">Status</th>
                    <th className="px-5 py-3 text-right w-72">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {data.units.map((item: MasterUnitItem) => {
                    const isEditing = editingKey === `units:${item.id}`;
                    const kindLabel =
                      UNIT_KIND_OPTIONS.find((k) => k.value === item.kind)
                        ?.label ?? item.kind;
                    return (
                      <tr key={item.id} className="hover:bg-[#fafaf8]">
                        <td className="px-5 py-3 text-xs font-medium text-[#141517]">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              aria-label="Ubah nama unit"
                              className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                            />
                          ) : (
                            item.name
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#575b61]">
                          {isEditing ? (
                            <SelectDropdown
                              size="sm"
                              value={editKind}
                              onChange={setEditKind}
                              options={UNIT_KIND_OPTIONS}
                            />
                          ) : (
                            kindLabel
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {renderStatusChip(item.isActive)}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePatch(
                                    "units",
                                    item.id,
                                    { name: editName, kind: editKind },
                                    "Unit diperbarui."
                                  )
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#18191c] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2b2d33]"
                              >
                                <Check aria-hidden="true" className="h-3 w-3" />
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingKey(null)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                              >
                                <X aria-hidden="true" className="h-3 w-3" />
                                Batal
                              </button>
                            </div>
                          ) : (
                            renderRowActions(
                              "units",
                              item.id,
                              item.isActive,
                              () => {
                                setEditingKey(`units:${item.id}`);
                                setEditName(item.name);
                                setEditKind(item.kind);
                              }
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: Daftar Atasan */}
        {activeTab === "approvers" && (
          <div>
            {isAdmin && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  handleCreate(
                    "approvers",
                    {
                      step: Number(newAppStep),
                      clusterName: newAppCluster,
                      title: newAppTitle.trim(),
                      name: newAppName.trim(),
                      email: newAppEmail.trim(),
                      isDefault: newAppDefault,
                    },
                    () => {
                      setNewAppTitle("");
                      setNewAppName("");
                      setNewAppEmail("");
                      setNewAppDefault(false);
                    }
                  );
                }}
                className="grid grid-cols-1 gap-3 border-b border-[#e5e5e0] bg-[#fafaf8] p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-2">
                  <label
                    htmlFor="newAppStep"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Tahap
                  </label>
                  <SelectDropdown
                    id="newAppStep"
                    value={newAppStep}
                    onChange={setNewAppStep}
                    options={STEP_OPTIONS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="newAppCluster"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Cluster
                  </label>
                  <SelectDropdown
                    id="newAppCluster"
                    value={newAppCluster}
                    onChange={setNewAppCluster}
                    options={approverClusterOptions}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="newAppTitle"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Jabatan Atasan
                  </label>
                  <input
                    id="newAppTitle"
                    type="text"
                    required
                    value={newAppTitle}
                    onChange={(e) => setNewAppTitle(e.target.value)}
                    placeholder="Misal: SPV HRGA HO"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="newAppName"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Nama (Opsional)
                  </label>
                  <input
                    id="newAppName"
                    type="text"
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    placeholder="Nama pejabat…"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="newAppEmail"
                    className="mb-1 block text-xs font-medium text-[#575b61]"
                  >
                    Email Atasan
                  </label>
                  <input
                    id="newAppEmail"
                    type="email"
                    spellCheck={false}
                    value={newAppEmail}
                    onChange={(e) => setNewAppEmail(e.target.value)}
                    placeholder="atasan@gmail.com"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-sm text-[#141517] focus:border-[#18191c] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#575b61]">
                    <input
                      type="checkbox"
                      checked={newAppDefault}
                      onChange={(e) => setNewAppDefault(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[#d6d6d0] accent-[#18191c]"
                    />
                    <span>Bawaan cluster</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busyKey === "create:approvers"}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#18191c] px-3 py-2 text-xs font-medium text-white hover:bg-[#2b2d33] disabled:opacity-60"
                  >
                    <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                    Tambah Atasan
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2 border-b border-[#efefec] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[#575b61]">
                Setiap cluster dapat memiliki pejabat bawaan Tahap 1, Tahap 2, dan opsional Tahap 3 sendiri yang otomatis terpilih saat membuat memo.
              </div>
              <SelectDropdown
                ariaLabel="Saring atasan berdasarkan cluster"
                size="sm"
                value={appClusterFilter}
                onChange={setAppClusterFilter}
                options={approverFilterOptions}
                className="sm:w-52"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#e5e5e0] text-left text-sm">
                <thead className="bg-[#fafaf8] text-xs font-medium text-[#575b61]">
                  <tr>
                    <th className="px-5 py-3 w-28">Tahap</th>
                    <th className="px-4 py-3 w-40">Cluster</th>
                    <th className="px-4 py-3">Jabatan</th>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Email Atasan</th>
                    <th className="px-4 py-3 w-32">Status</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefec] bg-white">
                  {filteredApprovers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-8 text-center text-xs text-[#787d85]"
                      >
                        Belum ada atasan terdaftar untuk cluster ini.
                      </td>
                    </tr>
                  ) : (
                    filteredApprovers.map((item: MasterApproverItem) => {
                      const isEditing = editingKey === `approvers:${item.id}`;
                      return (
                        <tr key={item.id} className="hover:bg-[#fafaf8]">
                          {isEditing ? (
                            <>
                              <td className="px-5 py-2.5">
                                <SelectDropdown
                                  size="sm"
                                  value={editStep}
                                  onChange={setEditStep}
                                  options={STEP_OPTIONS}
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <SelectDropdown
                                  size="sm"
                                  value={editApproverCluster}
                                  onChange={setEditApproverCluster}
                                  options={approverClusterOptions}
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  aria-label="Ubah jabatan atasan"
                                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  value={editApproverName}
                                  onChange={(e) =>
                                    setEditApproverName(e.target.value)
                                  }
                                  aria-label="Ubah nama atasan"
                                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="email"
                                  spellCheck={false}
                                  value={editApproverEmail}
                                  onChange={(e) =>
                                    setEditApproverEmail(e.target.value)
                                  }
                                  aria-label="Ubah email atasan"
                                  className="w-full rounded-lg border border-[#d6d6d0] bg-white px-2.5 py-1.5 text-xs focus:border-[#18191c] focus:outline-none"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                {renderStatusChip(item.isActive)}
                              </td>
                              <td className="px-5 py-2.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handlePatch(
                                        "approvers",
                                        item.id,
                                        {
                                          step: Number(editStep),
                                          clusterName: editApproverCluster,
                                          title: editTitle,
                                          name: editApproverName,
                                          email: editApproverEmail,
                                        },
                                        "Data atasan diperbarui."
                                      )
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#18191c] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#2b2d33]"
                                  >
                                    <Check aria-hidden="true" className="h-3 w-3" />
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingKey(null)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#575b61] hover:bg-[#fafaf8]"
                                  >
                                    <X aria-hidden="true" className="h-3 w-3" />
                                    Batal
                                  </button>
                                </div>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-5 py-3 text-xs font-medium text-[#141517] whitespace-nowrap">
                                <span className="rounded bg-[#f2f2ee] px-2 py-0.5 text-[11px] font-medium text-[#141517]">
                                  Tahap {item.step}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-[#141517] whitespace-nowrap">
                                <span className="inline-flex rounded border border-[#e5e5e0] bg-[#fafaf8] px-2 py-0.5 text-[11px] font-medium text-[#141517]">
                                  {item.clusterName || "Semua Cluster"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs font-medium text-[#141517]">
                                <div className="flex items-center gap-2">
                                  <span>{item.title}</span>
                                  {item.isDefault && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#d4d4cc] bg-[#f4f4f1] px-2 py-0.5 text-[10px] font-medium text-[#141517]">
                                      <Star
                                        aria-hidden="true"
                                        className="h-2.5 w-2.5 fill-[#141517]"
                                      />
                                      Bawaan
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-[#575b61]">
                                {item.name || "—"}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#575b61]">
                                {item.email || "Belum diisi"}
                              </td>
                              <td className="px-4 py-3">
                                {renderStatusChip(item.isActive)}
                              </td>
                              <td className="px-5 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {isAdmin && !item.isDefault && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handlePatch(
                                          "approvers",
                                          item.id,
                                          { isDefault: true },
                                          `${item.title} dijadikan atasan bawaan Tahap ${item.step} (${item.clusterName || "Semua Cluster"}).`
                                        )
                                      }
                                      className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1 text-xs font-medium text-[#141517] hover:bg-[#fafaf8]"
                                    >
                                      Jadikan Bawaan
                                    </button>
                                  )}
                                  {renderRowActions(
                                    "approvers",
                                    item.id,
                                    item.isActive,
                                    () => {
                                      setEditingKey(`approvers:${item.id}`);
                                      setEditStep(String(item.step));
                                      setEditApproverCluster(
                                        item.clusterName ?? ""
                                      );
                                      setEditTitle(item.title);
                                      setEditApproverName(item.name);
                                      setEditApproverEmail(item.email);
                                    }
                                  )}
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
