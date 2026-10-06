import { SkeletonPage } from "@/components/admin/AdminSkeletons";
import { HeroSlideFormSkeleton } from "@/components/admin/skeletons/HeroSlideFormSkeleton";

export default function Loading() {
  return (
    <SkeletonPage label="new hero slide">
      <div className="flex flex-col gap-3">
        <div className="h-4 w-32 rounded skeleton" />
        <div className="h-8 w-52 rounded-lg skeleton" />
      </div>
      <HeroSlideFormSkeleton />
    </SkeletonPage>
  );
}
