import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { listCategories, listAdminProductsPage } from "@/lib/repository";
import { hasAny, readChoice, readPaging, readText, SearchParams } from "@/lib/list-params";
import { ProductsTable } from "@/components/admin/ProductsTable";
import { AdminListView, ListFilter } from "@/components/admin/AdminListView";

export const metadata = { title: "Products — Admin" };

// Fields the products API can sort by (see the `sort` whitelist in src/server/modules/products.ts).
const SORTS = [
  { value: "-createdAt", label: "Newest first" },
  { value: "createdAt", label: "Oldest first" },
  { value: "name", label: "Name: A to Z" },
  { value: "-name", label: "Name: Z to A" },
  { value: "minPrice", label: "Price: low to high" },
  { value: "-maxPrice", label: "Price: high to low" },
  { value: "-soldCount", label: "Best selling" },
];

const TYPES = ["variants", "simple"] as const;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { page, limit } = readPaging(params);
  const rawCategory = readText(params, "category");
  const baseQuery = {
    page,
    limit,
    search: readText(params, "search"),
    type: readChoice(params, "type", TYPES),
    sort: readChoice(params, "sort", SORTS.map((s) => s.value)),
  };
  // Categories and the product page load in parallel; the raw id is only sent when it looks like one.
  const [categories, firstResult] = await Promise.all([
    listCategories(),
    listAdminProductsPage({ ...baseQuery, categoryId: rawCategory && /^[1-9]\d*$/.test(rawCategory) ? rawCategory : undefined }),
  ]);
  const categoryId = readChoice(params, "category", categories.map((c) => c.id));
  // An id that is not a known category is ignored (rare: re-query without the filter).
  const { items: products, pageInfo } =
    rawCategory && /^[1-9]\d*$/.test(rawCategory) && !categoryId
      ? await listAdminProductsPage({ ...baseQuery, categoryId: undefined })
      : firstResult;

  // A page past the end (e.g. after filtering) goes to the last page that has results.
  if (products.length === 0 && page > 1 && pageInfo.totalItems > 0) {
    const next = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    next.set("page", String(pageInfo.totalPages));
    redirect(`/admin/products?${next}`);
  }

  const categoryNames = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const filtered = hasAny(params, ["search", "category", "type"]);
  const filters: ListFilter[] = [
    { kind: "search", name: "search", label: "Search", placeholder: "Product name, description or SKU" },
    {
      kind: "select",
      name: "category",
      label: "Category",
      allLabel: "All categories",
      searchable: true,
      options: categories.map((c) => ({ value: c.id, label: c.name })),
    },
    {
      kind: "select",
      name: "type",
      label: "Type",
      allLabel: "All products",
      options: [
        { value: "variants", label: "With variants" },
        { value: "simple", label: "Without variants" },
      ],
    },
    { kind: "sort" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold">Products</h1>
        <Link
          href="/admin/products/new"
          className="flex items-center gap-1.5 bg-brand text-white text-sm font-medium rounded-full px-4 py-2 hover:bg-brand-dark"
        >
          <Plus size={16} /> Add Product
        </Link>
      </div>

      <AdminListView filters={filters} sortOptions={SORTS} defaultSort="-createdAt" pageInfo={pageInfo} itemLabel="products">
        {products.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
            {filtered ? "No products match these filters." : <>No products yet. Use &ldquo;Add Product&rdquo; to create the first one.</>}
          </div>
        ) : (
          <ProductsTable products={products} categoryNames={categoryNames} startIndex={(pageInfo.page - 1) * pageInfo.limit} />
        )}
      </AdminListView>
    </div>
  );
}
