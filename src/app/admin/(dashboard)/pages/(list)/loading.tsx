import { HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="pages">
      <HeaderSkeleton subtitle />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="surface rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="size-10 shrink-0 rounded-xl skeleton" />
              <div className="min-w-0 flex-1 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-36 rounded skeleton" />
                  <div className="h-5 w-20 rounded-full skeleton" />
                </div>
                <div className="h-3 w-5/6 rounded skeleton" />
                <div className="h-3 w-40 rounded skeleton" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-sand pt-3">
              <div className="h-3 w-32 rounded skeleton" />
              <div className="h-8 w-24 rounded-full skeleton" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
