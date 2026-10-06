"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export type SelectOption = { value: string; label: string };

/** Dropdown with a search box, keyboard support (Up / Down / Enter / Esc) and click-outside close. */
export function SearchableSelect({
  id,
  options,
  value,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyText = "No matches",
  disabled,
  invalid,
  className = "",
}: {
  id?: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    searchRef.current?.focus();
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function openList() {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(option: SelectOption) {
    onChange(option.value);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) choose(filtered[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white px-4 py-2.5 text-sm text-left focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50 ${
          invalid ? "border-red-400" : "border-sand"
        }`}
      >
        <span className={selected ? "truncate" : "truncate text-black/40"}>{selected?.label ?? placeholder}</span>
        <ChevronDown size={16} className="shrink-0 text-black/50" />
      </button>

      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-xl border border-sand bg-white shadow-lg" onKeyDown={onKeyDown}>
          <div className="flex items-center gap-2 border-b border-sand px-3 py-2">
            <Search size={14} className="text-black/40" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder={searchPlaceholder}
              className="w-full text-sm focus:outline-none"
              aria-label={searchPlaceholder}
            />
          </div>
          <ul id={listId} role="listbox" className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 && <li className="px-4 py-3 text-sm text-black/50">{emptyText}</li>}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
                className={`flex items-center justify-between gap-2 px-4 py-2 text-sm cursor-pointer ${
                  i === active ? "bg-sand" : ""
                }`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && <Check size={14} className="text-brand shrink-0" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
