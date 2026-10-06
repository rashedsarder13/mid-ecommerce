import { SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="product">
      <div className="flex flex-col gap-6 max-w-7xl">
        <div className="flex flex-col gap-3">
          <div className="h-4 w-32 rounded skeleton" />
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="flex flex-col gap-2">
              <div className="h-8 w-72 max-w-full rounded-lg skeleton" />
              <div className="h-5 w-48 rounded-full skeleton" />
            </div>
            <div className="h-10 w-72 max-w-full rounded-full skeleton" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="surface rounded-2xl p-4">
            <div className="aspect-[3/4] rounded-xl skeleton" />
          </div>
          <div className="flex flex-col gap-6">
            <div className="surface rounded-2xl p-5">
              <div className="mb-4 h-5 w-24 rounded skeleton" />
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="h-3 w-16 rounded skeleton" />
                    <div className="h-4 w-24 rounded skeleton" />
                  </div>
                ))}
              </div>
            </div>
            <div className="surface rounded-2xl p-5 flex flex-col gap-3">
              <div className="h-5 w-28 rounded skeleton" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-4 w-full rounded skeleton" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
