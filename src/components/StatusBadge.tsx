import type { MemoStatusValue } from "@/lib/constants";

const STATUS_STYLE_MAP: Record<
  MemoStatusValue,
  { label: string; dotClass: string; pillClass: string }
> = {
  DRAFT: {
    label: "Draft",
    dotClass: "bg-[#787d85]",
    pillClass: "bg-[#f1f1ed] text-[#575b61] border-[#e2e2dc]",
  },
  PENDING_APPROVAL_1: {
    label: "Menunggu Atasan 1",
    dotClass: "bg-[#2e5b74]",
    pillClass: "bg-[#eef4f7] text-[#244a5f] border-[#d3e2ea]",
  },
  PENDING_APPROVAL_2: {
    label: "Menunggu Atasan 2",
    dotClass: "bg-[#435375]",
    pillClass: "bg-[#eff1f7] text-[#354361] border-[#d6dce9]",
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

export function StatusBadge({ status }: { status: string }) {
  const meta =
    STATUS_STYLE_MAP[status as MemoStatusValue] ?? {
      label: status,
      dotClass: "bg-[#787d85]",
      pillClass: "bg-[#f1f1ed] text-[#575b61] border-[#e2e2dc]",
    };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${meta.pillClass}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.dotClass}`}
      />
      <span>{meta.label}</span>
    </span>
  );
}
