"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Category, Product } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { productSkus } from "@/lib/repository-client";

type SortOption = "newest" | "price-asc" | "price-desc" | "name-asc";

const PAGE_SIZE = 8;

export function ProductListing({
  products,
  categories,
  initialSearch = "",
  initialCategoryId = "all",
  lockedCategoryId,
}: {
  products: Product[];
  categories: Category[];
  initialSearch?: string;
  initialCategoryId?: string;
  lockedCategoryId?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(lockedCategoryId ?? initialCategoryId);
  const [sort, setSort] = useState<SortOption>("newest");
  // The loading skeleton and the "load more" count are tied to the current filter combination, so they
  // reset by derivation whenever search, category or sort changes.
  const filterKey = `${search}\u0000${categoryId}\u0000${sort}`;
  const [settledKey, setSettledKey] = useState(filterKey);
  const [shown, setShown] = useState({ key: filterKey, count: PAGE_SIZE });
  const loading = settledKey !== filterKey;
  const visibleCount = shown.key === filterKey ? shown.count : PAGE_SIZE;

  useEffect(() => {
    const t = setTimeout(() => setSettledKey(filterKey), 220);
    return () => clearTimeout(t);
  }, [filterKey]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const { filtered, error } = useMemo<{ filtered: Product[]; error: string | null }>(() => {
    try {
      const q = search.trim().toLowerCase();
      let result = products.filter((p) => {
        // A locked category page arrives pre-filtered by the API (it already includes sub-categories).
        const matchesCategory = !!lockedCategoryId || categoryId === "all" || p.categoryId === categoryId;
        if (!matchesCategory) return false;
        if (!q) return true;
        const categoryName = categoryMap.get(p.categoryId)?.name.toLowerCase() ?? "";
        return (
          p.name.toLowerCase().includes(q) ||
          categoryName.includes(q) ||
          p.description.toLowerCase().includes(q) ||
          productSkus(p).some((s) => s.toLowerCase().includes(q))
        );
      });

      switch (sort) {
        case "price-asc":
          result = [...result].sort((a, b) => a.price - b.price);
          break;
        case "price-desc":
          result = [...result].sort((a, b) => b.price - a.price);
          break;
        case "name-asc":
          result = [...result].sort((a, b) => a.name.localeCompare(b.name));
          break;
        default:
          result = [...result].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      }
      return { filtered: result, error: null };
    } catch {
      return { filtered: [], error: "Something went wrong while filtering products." };
    }
  }, [products, categoryId, search, sort, categoryMap, lockedCategoryId]);

  const visible = filtered.slice(0, visibleCount);

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, category or SKU..."
            className="w-full rounded-full border border-sand bg-white px-4 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            aria-label="Search products"
          />
          <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-black/40" />
        </div>
        <div className={lockedCategoryId ? "contents" : "grid grid-cols-2 gap-2 sm:contents"}>
        {!lockedCategoryId && (
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full min-w-0 truncate sm:w-auto rounded-full border border-sand bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <div className={lockedCategoryId ? "relative" : "relative min-w-0"}>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className={`${lockedCategoryId ? "" : "w-full min-w-0 truncate sm:w-auto "}rounded-full border border-sand bg-white pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand appearance-none`}
            aria-label="Sort products"
          >
            <option value="newest">Newest</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="name-asc">Name: A–Z</option>
          </select>
          <SlidersHorizontal size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/40 pointer-events-none" />
        </div>
        </div>
      </div>

      {error && <EmptyState title="Unable to load products" description={error} />}

      {!error && loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" aria-busy="true" aria-label="Loading products">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl skeleton" />
          ))}
        </div>
      )}

      {!error && !loading && filtered.length === 0 && (
        <EmptyState
          title={products.length === 0 ? "No products available yet" : "No products found"}
          description={
            products.length === 0
              ? "There are no products here yet. Please check back soon."
              : "Try a different search term, or browse all categories."
          }
        />
      )}

      {!error && !loading && filtered.length > 0 && (
        <>
          <p className="text-sm text-black/50 mb-3">{filtered.length} products found</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          {visibleCount < filtered.length && (
            <div className="flex justify-center mt-8">
              <button
                onClick={() => setShown({ key: filterKey, count: visibleCount + PAGE_SIZE })}
                className="px-6 py-2.5 rounded-full border border-brand text-brand font-medium hover:bg-brand hover:text-white transition-colors"
              >
                Load More
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
