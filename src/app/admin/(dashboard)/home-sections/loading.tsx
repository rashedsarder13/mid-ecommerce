import { HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="home sections">
      <HeaderSkeleton subtitle />
      <div className="flex flex-col gap-4 max-w-4xl">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-[5rem_1fr_1fr_auto] gap-3 items-end">
              {["w-12", "w-16", "w-24"].map((w) => (
                <div key={w} className="flex flex-col gap-1.5">
                  <div className={`h-3 ${w} rounded skeleton`} />
                  <div className="h-10 rounded-xl skeleton" />
                </div>
              ))}
              <div className="size-10 rounded-lg justify-self-end skeleton" />
            </div>
          ))}
        </div>
        <div className="h-5 w-28 rounded skeleton" />
        <div className="h-10 w-36 rounded-full skeleton" />
      </div>
    </SkeletonPage>
  );
}
