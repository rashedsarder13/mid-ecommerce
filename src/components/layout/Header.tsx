import { listCategoriesSafe, listFeaturedCategoriesSafe } from "@/lib/repository";
import { SiteHeader } from "@/components/layout/SiteHeader";

export async function Header() {
  const [categories, featuredCategories] = await Promise.all([listCategoriesSafe(), listFeaturedCategoriesSafe()]);

  return <SiteHeader categories={categories} featuredCategories={featuredCategories} />;
}
