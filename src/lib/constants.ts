export const CLUSTER_OPTIONS = [
  { value: "HEAD_OFFICE", label: "Head Office" },
  { value: "KOTAMOBAGU", label: "Kotamobagu" },
  { value: "BOLANG_MONGONDOW", label: "Bolang Mongondow" },
] as const;

export type ClusterValue = (typeof CLUSTER_OPTIONS)[number]["value"];

export const SCOPE_OPTIONS = [
  { value: "HO", label: "HO" },
  { value: "CLUSTER", label: "Cluster" },
] as const;

export type ScopeValue = (typeof SCOPE_OPTIONS)[number]["value"];

export const MONTH_OPTIONS = [
  { value: 1, roman: "I", label: "1 - Januari (I)" },
  { value: 2, roman: "II", label: "2 - Februari (II)" },
  { value: 3, roman: "III", label: "3 - Maret (III)" },
  { value: 4, roman: "IV", label: "4 - April (IV)" },
  { value: 5, roman: "V", label: "5 - Mei (V)" },
  { value: 6, roman: "VI", label: "6 - Juni (VI)" },
  { value: 7, roman: "VII", label: "7 - Juli (VII)" },
  { value: 8, roman: "VIII", label: "8 - Agustus (VIII)" },
  { value: 9, roman: "IX", label: "9 - September (IX)" },
  { value: 10, roman: "X", label: "10 - Oktober (X)" },
  { value: 11, roman: "XI", label: "11 - November (XI)" },
  { value: 12, roman: "XII", label: "12 - Desember (XII)" },
] as const;

export const COST_CATEGORY_SUGGESTIONS = [
  "Biaya Telepon/internet/k halo",
  "Biaya Operasional Kantor",
  "Biaya ATK & Perlengkapan",
  "Biaya Perjalanan Dinas",
  "Biaya Pemeliharaan",
  "Biaya Kesehatan & Kesejahteraan",
  "Lainnya",
] as const;

export type MemoStatusValue =
  | "DRAFT"
  | "PENDING_APPROVAL_1"
  | "PENDING_APPROVAL_2"
  | "REVISION_REQUESTED"
  | "APPROVED"
  | "REJECTED";

export const STATUS_META: Record<
  MemoStatusValue,
  { label: string; bgClass: string; textClass: string; borderClass: string }
> = {
  DRAFT: {
    label: "Draft",
    bgClass: "bg-slate-100",
    textClass: "text-slate-700",
    borderClass: "border-slate-200",
  },
  PENDING_APPROVAL_1: {
    label: "Menunggu Atasan 1",
    bgClass: "bg-sky-50",
    textClass: "text-sky-700",
    borderClass: "border-sky-200",
  },
  PENDING_APPROVAL_2: {
    label: "Menunggu Atasan 2",
    bgClass: "bg-indigo-50",
    textClass: "text-indigo-700",
    borderClass: "border-indigo-200",
  },
  REVISION_REQUESTED: {
    label: "Perlu Revisi",
    bgClass: "bg-amber-50",
    textClass: "text-amber-800",
    borderClass: "border-amber-200",
  },
  APPROVED: {
    label: "Disetujui",
    bgClass: "bg-emerald-50",
    textClass: "text-emerald-700",
    borderClass: "border-emerald-200",
  },
  REJECTED: {
    label: "Ditolak",
    bgClass: "bg-rose-50",
    textClass: "text-rose-700",
    borderClass: "border-rose-200",
  },
};

export function getClusterLabel(cluster: string): string {
  return CLUSTER_OPTIONS.find((item) => item.value === cluster)?.label ?? cluster;
}

export function getMonthRoman(bulan: number): string {
  return MONTH_OPTIONS.find((item) => item.value === bulan)?.roman ?? "I";
}

export function formatMemoNumber(
  sequenceNumber: number,
  prefix: string,
  divisi: string,
  bulanSurat: number,
  tahunSurat: number
): string {
  const padded = String(Math.max(1, sequenceNumber)).padStart(4, "0");
  const cleanPrefix = prefix.trim() || "MI-GMM";
  const cleanDivision = divisi.trim().toUpperCase() || "HRD";
  const roman = getMonthRoman(bulanSurat);
  return `${padded}/${cleanPrefix}/${cleanDivision}/${roman}/${tahunSurat}`;
}

export function formatSuratParty(unit: string, scope: ScopeValue): string {
  const cleanUnit = unit.trim();
  const suffix = scope === "HO" ? "HO" : "Cluster";
  return cleanUnit ? `${cleanUnit} ${suffix}` : suffix;
}

export function formatRupiah(amount: number | string): string {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) return "Rp0";
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numeric);
  return `Rp${formatted}`;
}

export function formatPdfAmount(amount: number | string): string {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) return "0.00";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);
}

export function formatDateId(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function formatDateTimeWita(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "-";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
}
