import { HeaderSkeleton, SkeletonPage } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <SkeletonPage label="hero slides">
      <HeaderSkeleton action subtitle />
      <div className="surface rounded-2xl overflow-hidden">
        <div className="flex gap-4 px-4 py-3.5 border-b border-sand bg-cream/60">
          <div className="h-3 w-6 flex-none rounded skeleton" />
          <div className="h-3 w-24 rounded skeleton" />
          <div className="h-3 flex-1 rounded skeleton" />
          <div className="h-3 w-16 rounded skeleton" />
          <div className="h-3 w-20 rounded skeleton" />
        </div>
        {Array.from({ length: 4 }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3 border-b border-sand/60 last:border-b-0">
            <div className="h-4 w-6 flex-none rounded skeleton" />
            <div className="h-12 w-24 flex-none rounded-lg skeleton" />
            <div className="h-4 flex-1 max-w-48 rounded skeleton" />
            <div className="h-4 w-8 ml-auto rounded skeleton" />
            <div className="h-4 w-20 rounded skeleton" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
