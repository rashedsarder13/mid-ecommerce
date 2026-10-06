import { SkeletonPage, HeaderSkeleton, FieldSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="store settings">
      <HeaderSkeleton />
      <div className="flex flex-col gap-6 max-w-2xl">
        <div className="surface rounded-2xl p-5 flex flex-col gap-4">
          <div className="h-6 w-40 rounded skeleton" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldSkeleton labelWidth="w-16" />
            <FieldSkeleton labelWidth="w-14" />
          </div>
          <FieldSkeleton labelWidth="w-20" />
          <div className="flex flex-col gap-1.5">
            <div className="h-3.5 w-12 rounded skeleton" />
            <div className="size-28 rounded-xl skeleton" />
          </div>
        </div>
        <div className="h-11 w-40 rounded-full skeleton" />
      </div>
    </SkeletonPage>
  );
}
