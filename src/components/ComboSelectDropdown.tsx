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

interface ComboSelectDropdownProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  placeholder?: string;
  required?: boolean;
  uppercase?: boolean;
  className?: string;
}

export function ComboSelectDropdown({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "Ketik atau pilih…",
  required,
  uppercase = false,
  className = "",
}: ComboSelectDropdownProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;

  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setFilterText(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const filteredOptions = useMemo(() => {
    const cleanQuery = (filterText ?? "").trim().toLowerCase();
    if (!cleanQuery) return [...options];
    return options.filter((item) => item.toLowerCase().includes(cleanQuery));
  }, [options, filterText]);

  const showCustomChoice = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    return !options.some(
      (item) => item.toLowerCase() === trimmed.toLowerCase()
    );
  }, [options, value]);

  const listItems = useMemo(() => {
    const items = filteredOptions.map((item) => ({
      value: item,
      label: item,
      isCustom: false,
    }));
    if (showCustomChoice) {
      const normalized = uppercase ? value.trim().toUpperCase() : value.trim();
      if (!items.some((i) => i.value.toLowerCase() === normalized.toLowerCase())) {
        items.unshift({
          value: normalized,
          label: `Gunakan "${normalized}"`,
          isCustom: true,
        });
      }
    }
    return items;
  }, [filteredOptions, showCustomChoice, uppercase, value]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = listItems.findIndex(
      (item) => item.value.toLowerCase() === value.trim().toLowerCase()
    );
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, listItems, value]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function pickValue(nextValue: string) {
    onChange(uppercase ? nextValue.toUpperCase() : nextValue);
    setOpen(false);
    setFilterText(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setFilterText(null);
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setFilterText(null);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        listItems.length === 0 ? 0 : Math.min(prev + 1, listItems.length - 1)
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }

    if (event.key === "Enter" && listItems[activeIndex]) {
      event.preventDefault();
      pickValue(listItems[activeIndex].value);
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={controlId}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          required={required}
          value={value}
          onFocus={() => {
            setFilterText(null);
            setOpen(true);
          }}
          onChange={(e) => {
            const next = uppercase
              ? e.target.value.toUpperCase()
              : e.target.value;
            onChange(next);
            setFilterText(next);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-lg border border-[#d6d6d0] bg-white py-2 pl-3 pr-9 text-sm text-[#141517] placeholder:text-[#787d85] transition-colors hover:border-[#b5b5ac] focus:border-[#18191c] focus:outline-none focus:ring-2 focus:ring-[#18191c]/12"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Tampilkan daftar pilihan"
          onClick={() => {
            if (open) {
              setOpen(false);
              setFilterText(null);
            } else {
              setFilterText(null);
              setOpen(true);
              inputRef.current?.focus();
            }
          }}
          className="absolute right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#787d85] hover:bg-[#f6f6f4] hover:text-[#141517]"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-lg border border-[#dcdcd6] bg-white p-1 shadow-[0_10px_30px_-10px_rgba(20,21,23,0.14)]"
        >
          {listItems.length === 0 ? (
            <div className="px-3 py-3 text-center text-xs text-[#787d85]">
              Tidak ada pilihan yang cocok. Ketik nilai baru untuk memakai isian bebas.
            </div>
          ) : (
            listItems.map((option, idx) => {
              const isSelected =
                !option.isCustom &&
                option.value.toLowerCase() === value.trim().toLowerCase();
              const isActive = idx === activeIndex;

              return (
                <button
                  key={`${option.isCustom ? "custom" : "opt"}-${option.value}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pickValue(option.value);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? "bg-[#f2f2ee] font-medium text-[#141517]"
                      : isActive
                        ? "bg-[#f7f7f4] text-[#141517]"
                        : "bg-white text-[#575b61] hover:bg-[#f7f7f4] hover:text-[#141517]"
                  }`}
                >
                  <span className="truncate">{option.label}</span>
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
      )}
    </div>
  );
}
