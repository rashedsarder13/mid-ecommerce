import { SkeletonPage, HeaderSkeleton, FieldSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="change password">
      <HeaderSkeleton subtitle />
      <div className="surface rounded-2xl p-6 max-w-lg flex flex-col gap-4">
        <FieldSkeleton labelWidth="w-32" />
        <FieldSkeleton labelWidth="w-28" />
        <FieldSkeleton labelWidth="w-36" />
        <div className="h-3 w-3/4 rounded skeleton" />
        <div className="h-3 w-2/3 rounded skeleton" />
        <div className="h-11 w-44 rounded-full skeleton" />
      </div>
    </SkeletonPage>
  );
}
