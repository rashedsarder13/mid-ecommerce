import Link from "next/link";
import { listHeroSlides, listHomeSections } from "@/lib/repository";
import { HeroSlider } from "@/components/home/HeroSlider";
import { ProductCard } from "@/components/product/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function HomePage() {
  const [slides, sections] = await Promise.all([
    listHeroSlides(),
    listHomeSections(), // sections chosen under Admin → Home Sections (category, serial, label)
  ]);

  const hasContent = slides.length > 0 || sections.some(({ products }) => products.length > 0);

  if (!hasContent) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <EmptyState
          title="Nothing to show yet"
          description="Products and promotions haven't been added to the store yet. Please check back soon."
          action={
            <Link href="/products" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
              Browse Products
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-14">
      {slides.length > 0 && (
        <section>
          <HeroSlider slides={slides} />
        </section>
      )}

      {sections.map(({ category: cat, label, products: sectionProducts }) => {
        if (sectionProducts.length === 0) return null;
        return (
          <section key={cat.id} className="animate-fade-up">
            <div className="flex items-end justify-between mb-4">
              <h2 className="font-display text-xl sm:text-2xl font-semibold">{label}</h2>
              <Link href={`/categories/${cat.slug}`} className="text-sm font-medium text-brand hover:underline">
                View all
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {sectionProducts.slice(0, 8).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
