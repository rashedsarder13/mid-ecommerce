import { FieldSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

/** Mirrors ProductForm: basic info, images, variants cards and the Save/Cancel row. */
export function ProductFormSkeleton({ label }: { label: string }) {
  return (
    <SkeletonPage label={label}>
      <div className="flex flex-col gap-3">
        <div className="h-4 w-36 rounded skeleton" />
        <HeaderSkeleton />
      </div>
      <div className="flex flex-col gap-6 max-w-3xl">
        <div className="surface rounded-2xl p-5 flex flex-col gap-4">
          <div className="h-6 w-40 rounded skeleton" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldSkeleton labelWidth="w-28" />
            <FieldSkeleton labelWidth="w-12" />
            <FieldSkeleton labelWidth="w-20" />
            <FieldSkeleton labelWidth="w-12" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <FieldSkeleton key={i} labelWidth="w-16" />
            ))}
          </div>
          <div className="h-3 w-3/4 rounded skeleton" />
          <FieldSkeleton tall labelWidth="w-24" />
          <div className="h-40 -mt-1 rounded-xl skeleton" />
        </div>

        <div className="surface rounded-2xl p-5 flex flex-col gap-3">
          <div>
            <div className="h-6 w-24 rounded skeleton" />
            <div className="mt-1.5 h-3 w-2/3 rounded skeleton" />
          </div>
          <div className="flex flex-wrap gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="size-32 rounded-lg skeleton" />
            ))}
          </div>
        </div>

        <div className="surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="h-6 w-24 rounded skeleton" />
          <div className="h-3 w-full rounded skeleton" />
          <div className="h-3 w-2/3 rounded skeleton" />
          <div className="h-9 w-36 rounded-full skeleton" />
        </div>

        <div className="flex gap-3">
          <div className="h-11 w-36 rounded-full skeleton" />
          <div className="h-11 w-28 rounded-full skeleton" />
        </div>
      </div>
    </SkeletonPage>
  );
}
