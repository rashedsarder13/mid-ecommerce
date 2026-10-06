import { Product } from "@/lib/types";
import { ProductCard } from "@/components/product/ProductCard";

export function SimilarProducts({ products }: { products: Product[] }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="font-display text-xl sm:text-2xl font-semibold mb-4">You May Also Like</h2>
      {/* Same columns as the home sections: 2 / 3 / 4 cards per row; any extra products scroll sideways. */}
      <div className="flex gap-4 overflow-x-auto scrollbar-none pb-2 snap-x snap-mandatory">
        {products.map((p) => (
          <div
            key={p.id}
            className="shrink-0 snap-start basis-[calc((100%-1rem)/2)] sm:basis-[calc((100%-2rem)/3)] lg:basis-[calc((100%-3rem)/4)]"
          >
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
