import { FieldSkeleton, HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

/** Mirrors CategoryForm: a single card with name, slug, image and the Save/Cancel row. */
export function CategoryFormSkeleton({ label }: { label: string }) {
  return (
    <SkeletonPage label={label}>
      <div className="flex flex-col gap-3">
        <div className="h-4 w-32 rounded skeleton" />
        <HeaderSkeleton />
      </div>
      <div className="flex flex-col gap-4 max-w-lg surface rounded-2xl p-5">
        <FieldSkeleton labelWidth="w-14" />
        <FieldSkeleton labelWidth="w-10" />
        <div className="flex flex-col gap-1.5">
          <div className="h-3.5 w-12 rounded skeleton" />
          <div className="size-32 rounded-lg skeleton" />
        </div>
        <div className="flex gap-3">
          <div className="h-11 w-36 rounded-full skeleton" />
          <div className="h-11 w-28 rounded-full skeleton" />
        </div>
      </div>
    </SkeletonPage>
  );
}
