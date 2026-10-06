import { listCategories, listProducts } from "@/lib/repository";
import { ProductListing } from "@/components/product/ProductListing";
import { BRAND } from "@/lib/brand";

export const metadata = {
  title: "All Products",
  description: `Browse hand-picked yarns, hooks and needles at ${BRAND.name}. Cash on delivery across Bangladesh.`,
  alternates: { canonical: "/products" },
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string }>;
}) {
  const params = await searchParams;
  const [products, categories] = await Promise.all([listProducts(), listCategories()]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6">All Products</h1>
      <ProductListing
        products={products}
        categories={categories}
        initialSearch={params.search ?? ""}
        initialCategoryId={params.category ?? "all"}
      />
    </div>
  );
}
