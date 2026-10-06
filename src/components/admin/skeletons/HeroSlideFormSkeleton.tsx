import { FieldSkeleton } from "@/components/admin/AdminSkeletons";

/** Mirrors HeroSlideForm: image uploader, link + position fields, button row. */
export function HeroSlideFormSkeleton() {
  return (
    <div className="flex flex-col gap-4 max-w-lg surface rounded-2xl p-5">
      <div className="flex flex-col gap-1.5">
        <div className="h-3.5 w-16 rounded skeleton" />
        <div className="h-48 w-72 max-w-full rounded-xl skeleton" />
        <div className="h-3 w-64 max-w-full rounded skeleton" />
      </div>
      <FieldSkeleton labelWidth="w-28" />
      <FieldSkeleton labelWidth="w-16" />
      <div className="flex gap-3">
        <div className="h-10 w-36 rounded-full skeleton" />
        <div className="h-10 w-24 rounded-full skeleton" />
      </div>
    </div>
  );
}
