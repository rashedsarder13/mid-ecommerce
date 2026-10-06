export default function Loading() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8" aria-busy="true">
      <span className="sr-only">Loading products…</span>
      <div className="h-8 w-48 rounded-lg skeleton mb-6" />
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="h-11 flex-1 rounded-full skeleton" />
        <div className="h-11 sm:w-44 rounded-full skeleton" />
        <div className="h-11 sm:w-44 rounded-full skeleton" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] rounded-2xl skeleton" />
        ))}
      </div>
    </div>
  );
}
