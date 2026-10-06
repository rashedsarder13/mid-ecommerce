import type { MetadataRoute } from "next";
import { listCategories, listProducts } from "@/lib/repository";
import { siteOrigin } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const entries: MetadataRoute.Sitemap = [
    { url: `${origin}/`, changeFrequency: "daily", priority: 1 },
    { url: `${origin}/products`, changeFrequency: "daily", priority: 0.9 },
    ...["privacy", "terms", "returns", "shipping"].map((p) => ({
      url: `${origin}/${p}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];

  try {
    const categories = await listCategories();
    for (const c of categories) {
      entries.push({ url: `${origin}/categories/${c.slug}`, changeFrequency: "weekly", priority: 0.8 });
    }
  } catch {
    // backend unavailable: keep static entries
  }

  try {
    const products = await listProducts();
    for (const p of products) {
      const d = p.createdAt ? new Date(p.createdAt) : undefined;
      entries.push({
        url: `${origin}/products/${p.slug}`,
        lastModified: d && !isNaN(d.getTime()) ? d : undefined,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch {
    // backend unavailable: keep static entries
  }

  return entries;
}
