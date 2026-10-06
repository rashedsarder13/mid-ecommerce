import { ScrollToTop } from "@/components/ui/ScrollToTop";

export default function Loading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-24 lg:pb-8" aria-busy="true">
      <ScrollToTop />
      <span className="sr-only">Loading product…</span>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <div className="flex flex-col gap-3">
          <div className="aspect-[3/4] rounded-2xl skeleton" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl skeleton" />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <div className="h-8 w-3/4 rounded-lg skeleton mb-3" />
            <div className="h-7 w-32 rounded-lg skeleton" />
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 w-16 rounded-full skeleton" />
            ))}
          </div>
          <div className="h-10 w-32 rounded-full skeleton" />
          <div className="hidden lg:flex gap-3">
            <div className="flex-1 h-12 rounded-full skeleton" />
            <div className="flex-1 h-12 rounded-full skeleton" />
          </div>
          <div className="border-t border-sand pt-5 flex flex-col gap-2">
            <div className="h-5 w-28 rounded skeleton mb-1" />
            <div className="h-4 w-full rounded skeleton" />
            <div className="h-4 w-full rounded skeleton" />
            <div className="h-4 w-2/3 rounded skeleton" />
          </div>
        </div>
      </div>

      <section className="mt-14">
        <div className="h-7 w-48 rounded-lg skeleton mb-4" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`aspect-[3/4] rounded-2xl skeleton ${i === 3 ? "hidden lg:block" : ""} ${i === 2 ? "hidden sm:block" : ""}`} />
          ))}
        </div>
      </section>
    </div>
  );
}
