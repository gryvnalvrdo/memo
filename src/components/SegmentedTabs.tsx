"use client";

import type { ComponentType } from "react";

export interface SegmentedTabItem<T extends string = string> {
  key: T;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: number | string;
  badgeTone?: "neutral" | "amber" | "red";
}

interface SegmentedTabsProps<T extends string = string> {
  items: ReadonlyArray<SegmentedTabItem<T>>;
  value: T;
  onChange: (key: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = "",
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-xl border border-[#e5e5e0] bg-[#f1f1ed] p-1 ${className}`}
    >
      {items.map((item) => {
        const active = item.key === value;
        const Icon = item.icon;
        const tone = item.badgeTone ?? "neutral";
        const badgeClass =
          tone === "amber"
            ? "border-[#f2dec0] bg-[#fdf6ea] text-[#8f5109]"
            : tone === "red"
              ? "border-[#f2d0d0] bg-[#fdf0f0] text-[#8f2d2d]"
              : active
                ? "border-[#e5e5e0] bg-[#f1f1ed] text-[#141517]"
                : "border-[#e2e2dc] bg-white/80 text-[#575b61]";

        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={`inline-flex flex-1 min-w-fit cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18191c] whitespace-nowrap ${
              active
                ? "border-[#dcdcd6] bg-white font-semibold text-[#141517] shadow-[0_1px_2px_rgba(20,21,23,0.06)]"
                : "border-transparent font-medium text-[#575b61] hover:bg-white/60 hover:text-[#141517]"
            }`}
          >
            {Icon && (
              <Icon
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 ${
                  active ? "text-[#141517]" : "text-[#787d85]"
                }`}
              />
            )}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${badgeClass}`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
