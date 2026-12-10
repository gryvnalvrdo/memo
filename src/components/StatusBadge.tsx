import { STATUS_META, type MemoStatusValue } from "@/lib/constants";

export function StatusBadge({ status }: { status: string }) {
  const meta =
    STATUS_META[status as MemoStatusValue] ?? {
      label: status,
      bgClass: "bg-slate-100",
      textClass: "text-slate-700",
      borderClass: "border-slate-200",
    };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      {meta.label}
    </span>
  );
}
