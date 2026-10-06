import Link from "next/link";
import { Plus } from "lucide-react";
import { listCategories, listAdminProducts } from "@/lib/repository";
import { FeaturedCategoriesPanel } from "@/components/admin/FeaturedCategoriesPanel";
import { CategoryDeleteButton } from "@/components/admin/CategoryDeleteButton";

export const metadata = { title: "Categories — Admin" };

export default async function AdminCategoriesPage() {
  const [categories, products] = await Promise.all([listCategories(), listAdminProducts()]);
  const productCounts = new Map<string, number>();
  for (const p of products) productCounts.set(p.categoryId, (productCounts.get(p.categoryId) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold">Categories</h1>
        <Link
          href="/admin/categories/new"
          className="flex items-center gap-1.5 bg-brand text-white text-sm font-medium rounded-full px-4 py-2 hover:bg-brand-dark"
        >
          <Plus size={16} /> Add Category
        </Link>
      </div>

      {categories.length === 0 ? (
        <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
          No categories yet. Use “Add Category” to create the first one.
        </div>
      ) : (
      <div className="surface rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-2 w-12">#</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4 whitespace-nowrap">Slug</th>
              <th className="py-3 px-4">Products</th>
              <th className="py-3 px-4">Featured</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c, index) => (
              <tr key={c.id} className="border-b border-sand/60">
                <td className="py-3 pl-4 pr-2 text-black/50">{index + 1}</td>
                <td className="py-3 px-4 font-medium">{c.name}</td>
                <td className="py-3 px-4 text-black/50 whitespace-nowrap">{c.slug}</td>
                <td className="py-3 px-4">{productCounts.get(c.id) ?? 0}</td>
                <td className="py-3 px-4">{c.featured ? "Yes" : "No"}</td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <div className="flex justify-end gap-3">
                    <Link href={`/admin/categories/${c.id}`} className="text-brand hover:underline text-xs font-medium">
                      Edit
                    </Link>
                    <CategoryDeleteButton id={c.id} name={c.name} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      <FeaturedCategoriesPanel categories={categories} />
    </div>
  );
}
