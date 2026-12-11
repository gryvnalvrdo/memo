export const CLUSTER_OPTIONS = [
  { value: "Head Office", label: "Head Office" },
  { value: "Kotamobagu", label: "Kotamobagu" },
  { value: "Bolang Mongondow", label: "Bolang Mongondow" },
] as const;

export const SCOPE_OPTIONS = [
  { value: "HO", label: "HO" },
  { value: "Cluster", label: "Cluster" },
] as const;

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
  "6.4.01.000 - Biaya Telepon/internet/k halo",
  "6.4.02.000 - Biaya Kantor",
  "6.4.05.000 - Biaya ATK",
  "6.3.02.000 - Biaya Perjalanan Dinas",
  "6.2.03.003 - Biaya Pemeliharaan Peralatan/elektronik Kantor",
] as const;

export type MemoStatusValue =
  | "DRAFT"
  | "PENDING_APPROVAL_1"
  | "PENDING_APPROVAL_2"
  | "PENDING_APPROVAL_3"
  | "PENDING_APPROVAL"
  | "REVISION_REQUESTED"
  | "APPROVED"
  | "REJECTED";

export const STATUS_META: Record<
  MemoStatusValue,
  { label: string; bgClass: string; textClass: string; borderClass: string }
> = {
  DRAFT: {
    label: "Draf",
    bgClass: "bg-[#f1f1ed]",
    textClass: "text-[#575b61]",
    borderClass: "border-[#e2e2dc]",
  },
  PENDING_APPROVAL_1: {
    label: "Menunggu Atasan 1",
    bgClass: "bg-[#f4f4f1]",
    textClass: "text-[#2c2e33]",
    borderClass: "border-[#dcdcd6]",
  },
  PENDING_APPROVAL_2: {
    label: "Menunggu Atasan 2",
    bgClass: "bg-[#ecece8]",
    textClass: "text-[#141517]",
    borderClass: "border-[#d4d4cc]",
  },
  PENDING_APPROVAL_3: {
    label: "Menunggu Atasan 3",
    bgClass: "bg-[#e7e7e2]",
    textClass: "text-[#141517]",
    borderClass: "border-[#ccccc4]",
  },
  PENDING_APPROVAL: {
    label: "Menunggu Persetujuan",
    bgClass: "bg-[#e7e7e2]",
    textClass: "text-[#141517]",
    borderClass: "border-[#ccccc4]",
  },
  REVISION_REQUESTED: {
    label: "Perlu Revisi",
    bgClass: "bg-[#fdf6ea]",
    textClass: "text-[#8f5109]",
    borderClass: "border-[#f2dec0]",
  },
  APPROVED: {
    label: "Disetujui",
    bgClass: "bg-[#edf7f2]",
    textClass: "text-[#17573e]",
    borderClass: "border-[#cce6d9]",
  },
  REJECTED: {
    label: "Ditolak",
    bgClass: "bg-[#fdf0f0]",
    textClass: "text-[#8f2d2d]",
    borderClass: "border-[#f2d0d0]",
  },
};

const LEGACY_CLUSTER_LABELS: Record<string, string> = {
  HEAD_OFFICE: "Head Office",
  KOTAMOBAGU: "Kotamobagu",
  BOLANG_MONGONDOW: "Bolang Mongondow",
};

export function getClusterLabel(cluster: string): string {
  return LEGACY_CLUSTER_LABELS[cluster] ?? cluster;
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

export function formatSuratParty(unit: string, scope: string): string {
  const cleanUnit = unit.trim();
  const normalizedScope =
    scope.trim() === "CLUSTER" ? "Cluster" : scope.trim();
  if (!cleanUnit) return normalizedScope;
  if (!normalizedScope) return cleanUnit;
  return `${cleanUnit} ${normalizedScope}`;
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

export function isPendingApprovalStatus(status: string): boolean {
  return (
    status === "PENDING_APPROVAL_1" ||
    status === "PENDING_APPROVAL_2" ||
    status === "PENDING_APPROVAL_3" ||
    status === "PENDING_APPROVAL"
  );
}

export function statusForApprovalStep(
  step: number
):
  | "PENDING_APPROVAL_1"
  | "PENDING_APPROVAL_2"
  | "PENDING_APPROVAL_3"
  | "PENDING_APPROVAL" {
  if (step === 1) return "PENDING_APPROVAL_1";
  if (step === 2) return "PENDING_APPROVAL_2";
  if (step === 3) return "PENDING_APPROVAL_3";
  return "PENDING_APPROVAL";
}

export function getPendingStepFromMemo(memo: {
  status: string;
  currentApprovalStep?: number;
}): number {
  if (memo.currentApprovalStep && memo.currentApprovalStep >= 1) {
    return memo.currentApprovalStep;
  }
  if (memo.status === "PENDING_APPROVAL_1") return 1;
  if (memo.status === "PENDING_APPROVAL_2") return 2;
  if (memo.status === "PENDING_APPROVAL_3") return 3;
  return 0;
}

export function hasApprover3(memo: {
  approver3Title?: string | null;
  approver3Email?: string | null;
}): boolean {
  return Boolean(memo.approver3Title?.trim() || memo.approver3Email?.trim());
}

export function getTotalApprovalSteps(memo: {
  approvers?: Array<unknown>;
  approver3Title?: string | null;
  approver3Email?: string | null;
}): number {
  if (memo.approvers && memo.approvers.length > 0) {
    return memo.approvers.length;
  }
  return hasApprover3(memo) ? 3 : 2;
}

export interface MasterApproverNameLookup {
  clusterName?: string;
  step?: number;
  title: string;
  name: string;
  email: string;
}

export function resolveApproverDisplayName(
  approver: {
    name?: string | null;
    title?: string | null;
    email?: string | null;
  },
  masterApprovers: readonly MasterApproverNameLookup[],
  clusterName?: string | null
): string {
  const direct = approver.name?.trim();
  if (direct) return direct;

  const email = (approver.email ?? "").trim().toLowerCase();
  const title = (approver.title ?? "").trim().toLowerCase();
  const cluster = (clusterName ?? "").trim().toLowerCase();

  const withName = masterApprovers.filter((m) => m.name.trim().length > 0);
  if (withName.length === 0) return "";

  if (email) {
    if (cluster) {
      const exactClusterEmail = withName.find(
        (m) =>
          m.email.trim().toLowerCase() === email &&
          (m.clusterName ?? "").trim().toLowerCase() === cluster
      );
      if (exactClusterEmail) return exactClusterEmail.name.trim();
    }
    const byEmail = withName.find((m) => m.email.trim().toLowerCase() === email);
    if (byEmail) return byEmail.name.trim();
  }

  if (title) {
    if (cluster) {
      const exactClusterTitle = withName.find(
        (m) =>
          m.title.trim().toLowerCase() === title &&
          (m.clusterName ?? "").trim().toLowerCase() === cluster
      );
      if (exactClusterTitle) return exactClusterTitle.name.trim();
    }
    const matchingTitleNames = new Set(
      withName
        .filter((m) => m.title.trim().toLowerCase() === title)
        .map((m) => m.name.trim())
    );
    if (matchingTitleNames.size === 1) {
      return Array.from(matchingTitleNames)[0];
    }
  }

  return "";
}

export function formatApproverTitleWithName(
  title: string,
  name?: string | null
): string {
  const cleanTitle = title.trim() || "-";
  const cleanName = name?.trim() ?? "";
  if (!cleanName) return cleanTitle;
  if (cleanTitle.toLowerCase().includes(cleanName.toLowerCase())) {
    return cleanTitle;
  }
  return `${cleanTitle} (${cleanName})`;
}
