"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { PAGE_SIZES } from "@/lib/list-params";

export type ListPageInfo = { page: number; limit: number; totalItems: number; totalPages: number };

type Option = { value: string; label: string };

export type ListFilter =
  | { kind: "search"; name: string; label: string; placeholder: string }
  | { kind: "select"; name: string; label: string; options: Option[]; allLabel: string; searchable?: boolean }
  | { kind: "dateRange"; from: string; to: string; label: string }
  | { kind: "sort" };

const control =
  "w-full rounded-xl border border-sand bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
const labelClass = "block text-xs font-medium text-black/60 mb-1";

/**
 * Filter bar + list + pagination for admin tables. Filters live in the URL (so a filtered view survives a
 * reload and can be shared); the server page reads them and asks the backend for the matching page.
 */
export function AdminListView({
  filters,
  sortOptions,
  defaultSort,
  pageInfo,
  itemLabel,
  children,
}: {
  filters: ListFilter[];
  sortOptions?: Option[];
  defaultSort?: string;
  pageInfo: ListPageInfo;
  /** Plural noun for the result count, e.g. "orders". */
  itemLabel: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function update(patch: Record<string, string | undefined>, resetPage = true) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (resetPage) next.delete("page");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  const hasSort = !!sortOptions && sortOptions.length > 0;
  const filterNames = filters.flatMap((f) =>
    f.kind === "dateRange" ? [f.from, f.to] : f.kind === "sort" ? [] : [f.name]
  );
  const activeCount = filterNames.filter((n) => params.get(n)).length;
  const canReset = activeCount > 0 || (hasSort && !!params.get("sort"));
  const clearAll = () =>
    update(Object.fromEntries([...filterNames, ...(hasSort ? ["sort"] : [])].map((n) => [n, undefined])));

  const row1 = filters.filter((f) => f.kind !== "search" && (f.kind !== "sort" || hasSort));
  const searches = filters.filter((f): f is Extract<ListFilter, { kind: "search" }> => f.kind === "search");
  const hasSortSlot = filters.some((f) => f.kind === "sort");
  const row1Items: ListFilter[] = hasSort && !hasSortSlot ? [...row1, { kind: "sort" }] : row1;
  const lgCols = row1Items.length >= 4 ? "lg:grid-cols-4" : row1Items.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2";

  function renderItem(f: ListFilter) {
    if (f.kind === "sort") {
      return (
        <div key="sort">
          <label htmlFor="filter-sort" className={labelClass}>
            Sort by
          </label>
          <select
            id="filter-sort"
            value={params.get("sort") ?? defaultSort}
            onChange={(e) => update({ sort: e.target.value === defaultSort ? undefined : e.target.value })}
            className={control}
          >
            {sortOptions?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (f.kind === "dateRange") {
      return (
        <div key={f.from}>
          <label htmlFor={`filter-${f.from}`} className={labelClass}>
            {f.label}
          </label>
          <DateRangePicker
            id={`filter-${f.from}`}
            from={params.get(f.from) ?? undefined}
            to={params.get(f.to) ?? undefined}
            onChange={(r) => update({ [f.from]: r.from, [f.to]: r.to })}
          />
        </div>
      );
    }
    if (f.kind === "search") return null;
    const value = params.get(f.name) ?? "";
    return (
      <div key={f.name}>
        <label htmlFor={`filter-${f.name}`} className={labelClass}>
          {f.label}
        </label>
        {f.searchable ? (
          <SearchableSelect
            id={`filter-${f.name}`}
            options={[{ value: "", label: f.allLabel }, ...f.options]}
            value={value}
            onChange={(v) => update({ [f.name]: v })}
            placeholder={f.allLabel}
            searchPlaceholder={`Search ${f.label.toLowerCase()}`}
          />
        ) : (
          <select
            id={`filter-${f.name}`}
            value={value}
            onChange={(e) => update({ [f.name]: e.target.value })}
            className={control}
          >
            <option value="">{f.allLabel}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="surface rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <SlidersHorizontal size={16} className="text-brand" /> Filters
            <span className="flex items-center gap-1.5 text-xs font-normal text-black/50" aria-live="polite">
              {isPending && (
                <>
                  <Loader2 size={13} className="animate-spin text-brand" aria-hidden="true" /> Updating…
                </>
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={clearAll}
            disabled={!canReset}
            className="flex items-center gap-1.5 rounded-full border border-sand px-3 py-1.5 text-xs font-medium text-black/70 hover:border-brand hover:text-brand disabled:opacity-40 disabled:pointer-events-none"
          >
            <RotateCcw size={13} /> Reset filters
          </button>
        </div>
        {row1Items.length > 0 && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${lgCols} gap-3`}>{row1Items.map(renderItem)}</div>
        )}
        {searches.map((f) => (
          <SearchFilter key={f.name} filter={f} value={params.get(f.name) ?? ""} onChange={(v) => update({ [f.name]: v })} />
        ))}
      </div>

      <div className={`transition-opacity ${isPending ? "opacity-60" : ""}`} aria-busy={isPending}>
        {children}
      </div>

      {pageInfo.totalItems > 0 && (
        <Pagination
          pageInfo={pageInfo}
          itemLabel={itemLabel}
          onPage={(page) => update({ page: page > 1 ? String(page) : undefined }, false)}
          onLimit={(limit) => update({ limit: String(limit) })}
        />
      )}
    </div>
  );
}

function SearchFilter({
  filter,
  value,
  onChange,
}: {
  filter: Extract<ListFilter, { kind: "search" }>;
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const [urlValue, setUrlValue] = useState(value);

  // Follow the URL when it changes from elsewhere (Clear filters, back button), but not for our own update.
  if (value !== urlValue) {
    setUrlValue(value);
    if (value !== text.trim()) setText(value);
  }

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(text.trim());
      }}
    >
      <label htmlFor={`filter-${filter.name}`} className={labelClass}>
        {filter.label}
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/40 pointer-events-none" aria-hidden="true" />
          <input
            id={`filter-${filter.name}`}
            type="search"
            enterKeyHint="search"
            value={text}
            placeholder={filter.placeholder}
            onChange={(e) => {
              setText(e.target.value);
              // The input's own clear (×) resets the results right away.
              if (e.target.value === "" && value) onChange("");
            }}
            className={`${control} pl-9`}
          />
        </div>
        <button
          type="submit"
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark focus-ring"
        >
          <Search size={15} aria-hidden="true" /> Search
        </button>
      </div>
    </form>
  );
}

function pageNumbers(current: number, total: number): (number | "gap")[] {
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? (["gap", p] as const) : [p]));
}

function Pagination({
  pageInfo,
  itemLabel,
  onPage,
  onLimit,
}: {
  pageInfo: ListPageInfo;
  itemLabel: string;
  onPage: (page: number) => void;
  onLimit: (limit: number) => void;
}) {
  const { page, limit, totalItems, totalPages } = pageInfo;
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, totalItems);
  const button =
    "h-9 min-w-9 px-2.5 rounded-full text-sm font-medium flex items-center justify-center gap-1 border transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-ring";
  const idle = "border-sand bg-white hover:border-brand hover:text-brand disabled:hover:border-sand disabled:hover:text-inherit";

  // Always shown (even for a single page), so the page controls and the rows-per-page choice are easy to find.
  return (
    <div className="surface rounded-2xl px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-3 text-sm">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-black/60">
        <span>
          Showing <span className="font-semibold text-black/80">{first}–{last}</span> of{" "}
          <span className="font-semibold text-black/80">{totalItems}</span> {itemLabel}
        </span>
        <label className="flex items-center gap-2">
          Rows per page
          <select
            value={limit}
            onChange={(e) => onLimit(Number(e.target.value))}
            className="rounded-lg border border-sand bg-white px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={`${button} ${idle}`} aria-label="Previous page">
          <ChevronLeft size={16} /> <span className="hidden sm:inline pr-1">Previous</span>
        </button>
        {pageNumbers(page, totalPages).map((p, i) =>
          p === "gap" ? (
            <span key={`gap-${i}`} className="px-1 text-black/40" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              disabled={p === page}
              aria-label={`Page ${p}`}
              aria-current={p === page ? "page" : undefined}
              className={`${button} ${p === page ? "border-brand bg-brand text-white disabled:opacity-100 disabled:cursor-default" : idle}`}
            >
              {p}
            </button>
          )
        )}
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= totalPages} className={`${button} ${idle}`} aria-label="Next page">
          <span className="hidden sm:inline pl-1">Next</span> <ChevronRight size={16} />
        </button>
        <span className="ml-1 text-xs text-black/50 whitespace-nowrap">
          Page {page} of {totalPages}
        </span>
      </nav>
    </div>
  );
}
