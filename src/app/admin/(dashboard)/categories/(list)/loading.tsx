import { HeaderSkeleton, SkeletonPage, TableSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="categories">
      <HeaderSkeleton action />
      <TableSkeleton columns={6} rows={6} />
      <div className="surface rounded-2xl p-5 flex flex-col gap-3">
        <div className="h-6 w-64 rounded skeleton" />
        <div className="h-3 w-3/4 rounded skeleton" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="size-4 rounded skeleton" />
              <div className="h-4 w-40 rounded skeleton" />
            </div>
          ))}
        </div>
        <div className="h-9 w-24 rounded-full skeleton" />
      </div>
    </SkeletonPage>
  );
}
