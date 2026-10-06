import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategoryBySlug, listCategories, listProductsByCategory } from "@/lib/repository";
import { ProductListing } from "@/components/product/ProductListing";
import { mediaUrl } from "@/lib/media";
import { BRAND } from "@/lib/brand";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found", robots: { index: false } };

  const canonical = `/categories/${slug}`;
  const description = `Shop ${category.name} at ${BRAND.name}.`;
  return {
    title: category.name,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title: category.name,
      description,
      url: canonical,
      images: category.image ? [{ url: mediaUrl(category.image) }] : undefined,
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [category, products, categories] = await Promise.all([
    getCategoryBySlug(slug),
    listProductsByCategory(slug),
    listCategories(),
  ]);
  if (!category) notFound();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6">{category.name}</h1>
      <ProductListing products={products} categories={categories} lockedCategoryId={category.id} />
    </div>
  );
}
