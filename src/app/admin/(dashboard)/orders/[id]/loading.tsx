import { SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="order">
      <div className="flex flex-col gap-6 max-w-5xl">
        <div className="flex flex-col gap-3">
          <div className="h-4 w-32 rounded skeleton" />
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="h-8 w-52 rounded-lg skeleton" />
            <div className="h-10 w-40 rounded-xl skeleton" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[3, 4].map((rows, c) => (
            <div key={c} className="surface rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="h-5 w-28 rounded skeleton" />
                {c === 0 && <div className="h-6 w-24 rounded-full skeleton" />}
              </div>
              <div className="flex flex-col gap-3.5">
                {Array.from({ length: rows }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="size-8 rounded-lg skeleton flex-none" />
                    <div className="flex-1 min-w-0">
                      <div className="h-3 w-16 rounded skeleton" />
                      <div className="mt-1.5 h-4 w-40 max-w-full rounded skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="surface rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="h-5 w-20 rounded skeleton" />
            <div className="h-6 w-16 rounded-full skeleton" />
          </div>

          <div className="hidden sm:grid grid-cols-[1fr_6rem_4rem_6rem] gap-4 border-b border-sand pb-2">
            <div className="h-3 w-16 rounded skeleton" />
            <div className="h-3 w-14 rounded skeleton ml-auto" />
            <div className="h-3 w-8 rounded skeleton mx-auto" />
            <div className="h-3 w-12 rounded skeleton ml-auto" />
          </div>

          <div className="divide-y divide-sand/70">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_6rem_4rem_6rem] items-center gap-x-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="size-16 rounded-lg skeleton flex-none" />
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="h-4 w-1/2 rounded skeleton" />
                    <div className="h-3 w-24 rounded skeleton" />
                  </div>
                </div>
                <div className="hidden sm:block h-4 w-14 rounded skeleton ml-auto" />
                <div className="hidden sm:block h-4 w-6 rounded skeleton mx-auto" />
                <div className="h-4 w-16 rounded skeleton ml-auto" />
              </div>
            ))}
          </div>

          <div className="mt-1 flex flex-col items-end border-t border-sand pt-4">
            <div className="flex w-full flex-col gap-2 rounded-xl bg-cream/60 p-4 sm:w-80">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex justify-between gap-4">
                  <div className="h-4 w-24 rounded skeleton" />
                  <div className="h-4 w-16 rounded skeleton" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
