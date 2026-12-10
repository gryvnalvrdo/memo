"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOptionItem {
  value: string;
  label: string;
  badge?: string;
}

interface SelectDropdownProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOptionItem[];
  placeholder?: string;
  size?: "sm" | "md";
  className?: string;
}

export function SelectDropdown({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "Pilih salah satu…",
  size = "md",
  className = "",
}: SelectDropdownProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    const idx = options.findIndex((opt) => opt.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
  }, [open, options, value]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function selectOption(option: SelectOptionItem) {
    onChange(option.value);
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        options.length === 0 ? 0 : Math.min(prev + 1, options.length - 1)
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const target = options[activeIndex];
      if (target) selectOption(target);
    }
  }

  const triggerSizing =
    size === "sm"
      ? "px-3 py-1.5 text-xs"
      : "px-3 py-2 text-sm";

  const optionSizing =
    size === "sm"
      ? "px-2.5 py-1.5 text-xs"
      : "px-2.5 py-2 text-sm";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={controlId}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#d6d6d0] bg-white text-left text-[#141517] transition-colors hover:border-[#b5b5ac] focus-visible:border-[#18191c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18191c]/12 ${triggerSizing}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {selectedOption ? (
            <>
              <span className="truncate font-normal text-[#141517]">
                {selectedOption.label}
              </span>
              {selectedOption.badge && (
                <span className="shrink-0 rounded bg-[#f2f2ee] px-1.5 py-0.5 text-[11px] font-medium text-[#575b61] tabular-nums">
                  {selectedOption.badge}
                </span>
              )}
            </>
          ) : (
            <span className="text-[#787d85]">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[#787d85] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-lg border border-[#dcdcd6] bg-white p-1 shadow-[0_10px_30px_-10px_rgba(20,21,23,0.14)]"
        >
          {options.map((option, idx) => {
            const isSelected = option.value === value;
            const isActive = idx === activeIndex;

            return (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectOption(option)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md text-left transition-colors ${optionSizing} ${
                  isSelected
                    ? "bg-[#f2f2ee] font-medium text-[#141517]"
                    : isActive
                      ? "bg-[#f7f7f4] text-[#141517]"
                      : "bg-white text-[#575b61] hover:bg-[#f7f7f4] hover:text-[#141517]"
                }`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
                  <span className="truncate">{option.label}</span>
                  {option.badge && (
                    <span className="shrink-0 rounded bg-[#ecece7] px-1.5 py-0.5 text-[11px] font-medium text-[#575b61] tabular-nums">
                      {option.badge}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[#141517]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
