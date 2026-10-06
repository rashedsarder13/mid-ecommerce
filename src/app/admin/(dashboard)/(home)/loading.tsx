import { SkeletonPage, StatusCardsSkeleton, TableSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="dashboard">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-8 w-44 rounded-lg skeleton" />
        <div className="h-9 w-80 max-w-full rounded-full skeleton" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="surface rounded-2xl p-5 flex flex-col gap-2">
            <div className="size-[22px] rounded-md skeleton" />
            <div className="h-8 w-24 rounded skeleton" />
            <div className="h-3 w-28 rounded skeleton" />
          </div>
        ))}
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="h-6 w-36 rounded skeleton mb-4" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-sand bg-cream/40 p-4 flex flex-col gap-1">
              <div className="h-3 w-20 rounded skeleton" />
              <div className="h-7 w-28 rounded skeleton" />
              <div className="flex items-center justify-between">
                <div className="h-3 w-14 rounded skeleton" />
                <div className="h-3 w-20 rounded skeleton" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 rounded skeleton" />
          <div className="h-4 w-40 rounded skeleton" />
        </div>
        <StatusCardsSkeleton compact />
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-36 rounded skeleton" />
          <div className="h-4 w-14 rounded skeleton" />
        </div>
        <TableSkeleton columns={7} rows={5} />
      </div>

      <div className="surface rounded-2xl p-5">
        <div className="h-6 w-32 rounded skeleton mb-4" />
        <ul className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-3 border-b border-sand/60 pb-2">
              <div className="size-10 rounded-lg skeleton" />
              <div className="h-4 min-w-0 flex-1 max-w-xs rounded skeleton" />
              <div className="h-4 w-20 rounded skeleton ml-auto" />
              <div className="h-4 w-14 rounded skeleton" />
            </li>
          ))}
        </ul>
      </div>
    </SkeletonPage>
  );
}
