import type { MemoStatusValue } from "@/lib/constants";

const STATUS_STYLE_MAP: Record<
  MemoStatusValue,
  { label: string; dotClass: string; pillClass: string }
> = {
  DRAFT: {
    label: "Draf",
    dotClass: "bg-[#787d85]",
    pillClass: "bg-[#f1f1ed] text-[#575b61] border-[#e2e2dc]",
  },
  PENDING_APPROVAL_1: {
    label: "Menunggu Atasan 1",
    dotClass: "bg-[#575b61]",
    pillClass: "bg-[#f4f4f1] text-[#2c2e33] border-[#dcdcd6]",
  },
  PENDING_APPROVAL_2: {
    label: "Menunggu Atasan 2",
    dotClass: "bg-[#18191c]",
    pillClass: "bg-[#ecece8] text-[#141517] border-[#d4d4cc]",
  },
  PENDING_APPROVAL_3: {
    label: "Menunggu Atasan 3",
    dotClass: "bg-[#141517]",
    pillClass: "bg-[#e7e7e2] text-[#141517] border-[#ccccc4]",
  },
  PENDING_APPROVAL: {
    label: "Menunggu Persetujuan",
    dotClass: "bg-[#141517]",
    pillClass: "bg-[#e7e7e2] text-[#141517] border-[#ccccc4]",
  },
  REVISION_REQUESTED: {
    label: "Perlu Revisi",
    dotClass: "bg-[#b4690e]",
    pillClass: "bg-[#fdf6ea] text-[#8f5109] border-[#f2dec0]",
  },
  APPROVED: {
    label: "Disetujui",
    dotClass: "bg-[#1e6f50]",
    pillClass: "bg-[#edf7f2] text-[#17573e] border-[#cce6d9]",
  },
  REJECTED: {
    label: "Ditolak",
    dotClass: "bg-[#b43c3c]",
    pillClass: "bg-[#fdf0f0] text-[#8f2d2d] border-[#f2d0d0]",
  },
};

export function StatusBadge({
  status,
  currentStep,
}: {
  status: string;
  currentStep?: number;
}) {
  const baseMeta =
    STATUS_STYLE_MAP[status as MemoStatusValue] ?? {
      label: status,
      dotClass: "bg-[#787d85]",
      pillClass: "bg-[#f1f1ed] text-[#575b61] border-[#e2e2dc]",
    };

  const label =
    status === "PENDING_APPROVAL" && currentStep && currentStep >= 1
      ? `Menunggu Atasan ${currentStep}`
      : baseMeta.label;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${baseMeta.pillClass}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${baseMeta.dotClass}`}
      />
      <span>{label}</span>
    </span>
  );
}
