"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

export function SearchPopover() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    router.push(q ? `/products?search=${encodeURIComponent(q)}` : "/products");
    setOpen(false);
    setValue("");
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Search products"
        aria-expanded={open}
        className="p-2 rounded-full hover:bg-sand focus-ring transition-colors"
      >
        <Search size={20} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 surface rounded-2xl p-3 z-40 animate-fade-up" style={{ animationDuration: "0.18s" }}>
          <form onSubmit={submit} className="relative">
            <input
              ref={inputRef}
              type="search"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Search products, categories or SKU..."
              className="w-full rounded-full border border-sand bg-cream px-4 py-2.5 pr-16 text-sm focus-ring focus:border-brand"
              aria-label="Search products"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {value && (
                <button
                  type="button"
                  onClick={() => setValue("")}
                  aria-label="Clear search"
                  className="p-1.5 rounded-full text-black/40 hover:bg-sand"
                >
                  <X size={14} />
                </button>
              )}
              <button type="submit" aria-label="Submit search" className="p-1.5 rounded-full bg-brand text-white hover:bg-brand-dark">
                <Search size={14} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
