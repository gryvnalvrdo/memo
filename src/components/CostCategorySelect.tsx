"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import {
  COST_CATEGORIES,
  type CostCategoryOption,
} from "@/lib/cost-categories";

interface CostCategorySelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options?: readonly CostCategoryOption[];
  required?: boolean;
}

export function CostCategorySelect({
  id,
  value,
  onChange,
  options: providedOptions,
  required,
}: CostCategorySelectProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const baseOptions = providedOptions ?? COST_CATEGORIES;

  const options = useMemo<CostCategoryOption[]>(() => {
    const trimmed = value.trim();
    if (trimmed && !baseOptions.some((item) => item.value === trimmed)) {
      return [{ code: "", name: trimmed, value: trimmed }, ...baseOptions];
    }
    return [...baseOptions];
  }, [baseOptions, value]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (item) =>
        item.value.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
    );
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((item) => item.value === value) ?? null,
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
    const selectedIdx = filteredOptions.findIndex(
      (item) => item.value === value
    );
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    const raf = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open, filteredOptions, value]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function selectOption(option: CostCategoryOption) {
    onChange(option.value);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!open) {
      if (
        event.key === "ArrowDown" ||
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
        filteredOptions.length === 0
          ? 0
          : Math.min(prev + 1, filteredOptions.length - 1)
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target) selectOption(target);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 opacity-0"
        />
      )}

      <button
        id={controlId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-left text-sm text-[#141517] transition-colors hover:border-[#b5b5ac] focus-visible:border-[#18191c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18191c]/12"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {selectedOption ? (
            selectedOption.code ? (
              <>
                <span className="shrink-0 rounded bg-[#f2f2ee] px-1.5 py-0.5 text-[11px] font-medium text-[#575b61] tabular-nums">
                  {selectedOption.code}
                </span>
                <span className="truncate text-[#141517]">
                  {selectedOption.name}
                </span>
              </>
            ) : (
              <span className="text-[#575b61]">{selectedOption.name}</span>
            )
          ) : (
            <span className="text-[#787d85]">Pilih kategori biaya…</span>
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
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-lg border border-[#dcdcd6] bg-white shadow-[0_10px_30px_-10px_rgba(20,21,23,0.14)]">
          <div className="flex items-center gap-2 border-b border-[#ecece7] bg-[#fafaf8] px-3 py-2">
            <Search
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[#787d85]"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Cari kode atau nama kategori biaya…"
              aria-label="Cari kategori biaya"
              className="w-full bg-transparent text-xs text-[#141517] placeholder:text-[#787d85] focus:outline-none"
            />
            <span className="shrink-0 text-[11px] text-[#787d85] tabular-nums">
              {query.trim()
                ? `${filteredOptions.length} cocok`
                : `${options.length} pilihan`}
            </span>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                  searchInputRef.current?.focus();
                }}
                aria-label="Hapus kata kunci pencarian"
                className="cursor-pointer rounded p-0.5 text-[#787d85] hover:text-[#141517]"
              >
                <X aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            id={listboxId}
            role="listbox"
            className="max-h-72 overflow-y-auto overscroll-contain p-1 space-y-0.5"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-xs text-[#787d85]">
                Tidak ada kategori biaya yang sesuai dengan kata kunci tersebut.
              </div>
            ) : (
              filteredOptions.map((option, idx) => {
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
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-[#f2f2ee] font-medium text-[#141517]"
                        : isActive
                          ? "bg-[#f7f7f4] text-[#141517]"
                          : "bg-white text-[#575b61] hover:bg-[#f7f7f4] hover:text-[#141517]"
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
                      {option.code ? (
                        <>
                          <span className="shrink-0 rounded bg-[#ecece7] px-1.5 py-0.5 text-[11px] font-medium text-[#575b61] tabular-nums">
                            {option.code}
                          </span>
                          <span className="truncate text-[#141517]">
                            {option.name}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#575b61]">{option.name}</span>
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
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
