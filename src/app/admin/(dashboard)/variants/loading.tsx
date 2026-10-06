import { HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

const CHIPS = ["w-16", "w-20", "w-14", "w-24", "w-16"];

export default function Loading() {
  return (
    <SkeletonPage label="variants">
      <HeaderSkeleton subtitle />
      <div className="flex flex-col gap-6">
        <div className="surface rounded-2xl p-5 flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="h-3.5 w-36 rounded skeleton" />
            <div className="h-10 rounded-xl skeleton" />
          </div>
          <div className="h-10 w-36 rounded-full skeleton" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <div className="h-6 w-32 rounded skeleton" />
                <div className="ml-auto size-9 rounded-lg skeleton" />
              </div>
              <div className="flex flex-wrap gap-2 min-h-8">
                {CHIPS.slice(0, 3 + (i % 3)).map((w, c) => (
                  <div key={c} className={`h-7 ${w} rounded-full skeleton`} />
                ))}
              </div>
              <div className="flex gap-2">
                <div className="h-10 flex-1 rounded-xl skeleton" />
                <div className="h-10 w-16 rounded-xl skeleton" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}
