"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { DASHBOARD_RANGES, DEFAULT_DASHBOARD_RANGE } from "@/lib/dashboard-ranges";

export function DashboardRangeFilter({ days }: { days: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function select(d: number) {
    startTransition(() => {
      router.replace(d === DEFAULT_DASHBOARD_RANGE ? pathname : `${pathname}?days=${d}`, { scroll: false });
    });
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-black/50 hidden sm:inline">Showing last</span>
      <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-sand bg-white p-1" role="radiogroup" aria-label="Sales period">
        {DASHBOARD_RANGES.map((r) => {
          const active = r.days === days;
          return (
            <button
              key={r.days}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => select(r.days)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? "bg-brand text-white shadow-sm" : "text-black/60 hover:bg-cream"
              }`}
            >
              {r.label}
            </button>
          );
        })}
      </div>
      {pending && <Loader2 size={14} className="animate-spin text-brand" aria-hidden />}
    </div>
  );
}
