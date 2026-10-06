import { FieldSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="page editor">
      <div className="flex flex-col gap-3">
        <div className="h-4 w-32 rounded skeleton" />
        <div className="h-8 w-64 rounded-lg skeleton" />
      </div>
      <div className="flex flex-col gap-6 max-w-3xl">
        <div className="surface rounded-2xl p-5 flex flex-col gap-4">
          <FieldSkeleton labelWidth="w-24" />
          <div className="flex flex-col gap-1.5">
            <div className="h-3.5 w-20 rounded skeleton" />
            <div className="rounded-xl border border-sand overflow-hidden">
              <div className="flex flex-wrap gap-2 p-2 border-b border-sand bg-cream/60">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="size-8 rounded-lg skeleton" />
                ))}
              </div>
              <div className="h-80 skeleton" />
            </div>
            <div className="h-3 w-72 max-w-full rounded skeleton" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="h-10 w-36 rounded-full skeleton" />
          <div className="h-10 w-24 rounded-full skeleton" />
          <div className="ml-auto h-4 w-36 rounded skeleton" />
        </div>
      </div>
    </SkeletonPage>
  );
}
