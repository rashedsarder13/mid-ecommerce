/** Building blocks for the admin loading.tsx skeletons; the shapes mirror the real admin components. */

const WIDTHS = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-2/5"];

export function SkeletonPage({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only">Loading {label}…</span>
      {children}
    </div>
  );
}

export function HeaderSkeleton({ action = false, subtitle = false }: { action?: boolean; subtitle?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col gap-2">
        <div className="h-8 w-44 rounded-lg skeleton" />
        {subtitle && <div className="h-4 w-72 max-w-full rounded skeleton" />}
      </div>
      {action && <div className="h-9 w-32 rounded-full skeleton" />}
    </div>
  );
}

const GRID_COLS = { 0: "", 1: "", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" } as const;

/** Mirrors AdminListView's filter card: header + reset, a row of fields, full-width search, result count. */
export function FiltersSkeleton({ fields }: { fields: keyof typeof GRID_COLS }) {
  return (
    <div className="surface rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="h-5 w-20 rounded skeleton" />
        <div className="h-7 w-28 rounded-full skeleton" />
      </div>
      {fields > 0 && (
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${GRID_COLS[fields]} gap-3`}>
          {Array.from({ length: fields }).map((_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <div className="h-3 w-20 rounded skeleton" />
              <div className="h-10 rounded-xl skeleton" />
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <div className="h-10 flex-1 rounded-xl skeleton" />
        <div className="h-10 w-24 rounded-xl skeleton" />
      </div>
    </div>
  );
}

/** Mirrors the admin tables: tinted header row, then rows; `thumbColumn` renders an image square in that column. */
export function TableSkeleton({ columns, rows = 8, thumbColumn }: { columns: number; rows?: number; thumbColumn?: number }) {
  return (
    <div className="surface rounded-2xl overflow-hidden">
      <div className="flex gap-4 px-4 py-3.5 border-b border-sand bg-cream/60">
        {Array.from({ length: columns }).map((_, c) => (
          <div key={c} className={`h-3 rounded skeleton ${c === 0 ? "w-6 flex-none" : "flex-1"}`} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3.5 border-b border-sand/60 last:border-b-0">
          {Array.from({ length: columns }).map((_, c) =>
            c === 0 ? (
              <div key={c} className="h-4 w-6 flex-none rounded skeleton" />
            ) : (
              <div key={c} className="flex-1 min-w-0">
                {c === thumbColumn ? (
                  <div className="size-10 rounded-lg skeleton" />
                ) : (
                  <div className={`h-4 rounded skeleton ${WIDTHS[(r + c) % WIDTHS.length]}`} />
                )}
              </div>
            )
          )}
        </div>
      ))}
    </div>
  );
}

export function PaginationSkeleton() {
  return (
    <div className="surface rounded-2xl px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-3">
      <div className="h-4 w-56 rounded skeleton" />
      <div className="flex items-center gap-1.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="size-9 rounded-full skeleton" />
        ))}
      </div>
    </div>
  );
}

/** A form field: label line + input (or a taller textarea/editor block). Pass literal Tailwind width classes. */
export function FieldSkeleton({ tall = false, labelWidth = "w-24" }: { tall?: boolean; labelWidth?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={`h-3.5 ${labelWidth} rounded skeleton`} />
      <div className={`${tall ? "h-28" : "h-10"} rounded-xl skeleton`} />
    </div>
  );
}

/** Mirrors OrderStatusCards: the Total tile plus one per order status. */
export function StatusCardsSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    const tall = "rounded-xl border border-sand bg-cream/40 p-3 flex flex-col justify-center gap-1";
    const tallBars = (
      <>
        <div className="h-3 w-20 rounded skeleton" />
        <div className="h-8 w-12 rounded skeleton" />
        <div className="h-3 w-24 rounded skeleton" />
      </>
    );
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        <div className={`${tall} col-span-2 sm:col-span-4 lg:col-span-1 lg:col-start-1 lg:row-start-1 lg:row-span-2`}>{tallBars}</div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-sand bg-cream/40 px-3 py-2 flex items-center justify-between gap-2">
            <div className="h-3 w-16 rounded skeleton" />
            <div className="h-6 w-6 rounded skeleton" />
          </div>
        ))}
        <div className={`${tall} col-span-2 sm:col-span-4 lg:col-span-1 lg:col-start-6 lg:row-start-1 lg:row-span-2`}>{tallBars}</div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-sand bg-cream/40 p-4 flex flex-col gap-1">
          <div className="h-3 w-20 rounded skeleton" />
          <div className="h-8 w-12 rounded skeleton" />
          <div className="h-3 w-24 rounded skeleton" />
        </div>
      ))}
    </div>
  );
}

/** Header + AdminListView (filters, table, pagination) — for the filterable list pages. */
export function ListPageSkeleton({
  label,
  action = false,
  fields,
  columns,
  thumbColumn,
  aboveTable,
}: {
  label: string;
  action?: boolean;
  fields: keyof typeof GRID_COLS;
  columns: number;
  thumbColumn?: number;
  /** Rendered between the filters and the table (e.g. status cards). */
  aboveTable?: React.ReactNode;
}) {
  return (
    <SkeletonPage label={label}>
      <HeaderSkeleton action={action} />
      <div className="flex flex-col gap-4">
        <FiltersSkeleton fields={fields} />
        {aboveTable}
        <TableSkeleton columns={columns} thumbColumn={thumbColumn} />
        <PaginationSkeleton />
      </div>
    </SkeletonPage>
  );
}
