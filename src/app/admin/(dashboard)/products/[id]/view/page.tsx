import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import { getProductById, listCategories, productDiscountPercent } from "@/lib/repository";
import { formatBdt } from "@/lib/currency";
import { formatDateTime } from "@/lib/format-date";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { SafeImage } from "@/components/ui/SafeImage";
import { RichDescription } from "@/components/common/RichDescription";
import { StockUpdateButton } from "@/components/admin/StockUpdateButton";

export const metadata = { title: "Product Details — Admin" };

export default async function AdminProductViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string | string[] }>;
}) {
  const { id } = await params;
  const { back } = await searchParams;
  // `back` is the products list's query string (filters, search, page) so returning restores the list as it was.
  const rawBack = Array.isArray(back) ? back[0] : back;
  const backQuery = rawBack && !/[#\/\\]/.test(rawBack) ? new URLSearchParams(rawBack).toString() : "";
  const backHref = backQuery ? `/admin/products?${backQuery}` : "/admin/products";
  const editHref = backQuery ? `/admin/products/${id}?back=${encodeURIComponent(backQuery)}` : `/admin/products/${id}`;

  const [product, categories] = await Promise.all([getProductById(id), listCategories()]);
  if (!product) notFound();

  const hasVariants = product.variants.length > 0;
  const category = categories.find((c) => c.id === product.categoryId);
  const discount = productDiscountPercent(product);
  const totalStock = hasVariants ? product.variants.reduce((sum, v) => sum + v.stock, 0) : product.stock;
  const [mainImage, ...moreImages] = product.images;

  return (
    <div className="flex flex-col gap-6 max-w-7xl">
      <div className="flex flex-col gap-3">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to products
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold">{product.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              {product.isActive === false ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600 ring-1 ring-inset ring-slate-300">Inactive</span>
              ) : (
                <span className="rounded-full bg-green-50 px-2.5 py-0.5 font-medium text-green-800 ring-1 ring-inset ring-green-200">Active</span>
              )}
              {category && <span className="rounded-full bg-cream px-2.5 py-0.5 font-medium text-black/70 ring-1 ring-inset ring-sand">{category.name}</span>}
              {!hasVariants && product.defaultVariantSku && (
                <span className="rounded-full bg-cream px-2.5 py-0.5 font-mono font-medium text-black/70 ring-1 ring-inset ring-sand">
                  SKU {product.defaultVariantSku}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {product.isActive !== false && (
              <Link
                href={`/products/${product.slug}`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand"
              >
                <ExternalLink size={16} /> View in store
              </Link>
            )}
            <StockUpdateButton product={product} variant="button" />
            <Link
              href={editHref}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              <Pencil size={15} /> Edit
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="surface rounded-2xl p-4 flex flex-col gap-3">
          <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-cream">
            <SafeImage
              src={mainImage ?? "/placeholder-fallback.svg"}
              alt={product.name}
              fill
              sizes="(max-width: 1024px) 100vw, 400px"
              className="object-contain"
            />
          </div>
          {moreImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {moreImages.map((src, i) => (
                <ProductThumb key={i} src={src} size="lg" alt={`${product.name} image ${i + 2}`} />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <div className="surface rounded-2xl p-5">
            <h2 className="mb-4 font-display font-semibold">Overview</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <Fact label={hasVariants ? "Price from" : "Selling price"}>
                <span className="font-semibold text-brand">{formatBdt(product.price)}</span>
              </Fact>
              <Fact label="Regular price">{product.compareAtPrice ? formatBdt(product.compareAtPrice) : "—"}</Fact>
              <Fact label="Discount">{discount ? `${discount}%` : "—"}</Fact>
              <Fact label="Total stock">
                <span className={totalStock === 0 ? "font-semibold text-red-600" : "font-semibold"}>{totalStock}</span>
              </Fact>
              <Fact label="Variants">{hasVariants ? product.variants.length : "None"}</Fact>
              <Fact label="Added on">{formatDateTime(product.createdAt)}</Fact>
              <Fact label="Slug">
                <span className="break-all font-mono text-xs">{product.slug}</span>
              </Fact>
            </dl>
          </div>

          {hasVariants && (
            <div className="surface rounded-2xl overflow-hidden">
              <h2 className="px-5 pt-5 pb-3 font-display font-semibold">Variants</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-sand bg-cream/60 text-left text-xs text-black/50">
                      <th className="py-2 pl-5 pr-2 w-14">Image</th>
                      <th className="py-2 px-3">Variant</th>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Price</th>
                      <th className="py-2 pl-3 pr-5 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.variants.map((v) => (
                      <tr key={v.id} className="border-b border-sand/60 last:border-b-0">
                        <td className="py-2 pl-5 pr-2">
                          <ProductThumb src={v.image ?? mainImage} size="sm" alt={v.name} />
                        </td>
                        <td className="py-2 px-3 font-medium">{v.name}</td>
                        <td className="py-2 px-3 font-mono text-black/70">{v.sku}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {formatBdt(v.price ?? product.price)}
                          {v.compareAtPrice && <span className="ml-1.5 text-xs text-black/40 line-through">{formatBdt(v.compareAtPrice)}</span>}
                        </td>
                        <td className={`py-2 pl-3 pr-5 text-right font-medium ${v.stock === 0 ? "text-red-600" : ""}`}>{v.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="surface rounded-2xl p-5">
            <h2 className="mb-3 font-display font-semibold">Description</h2>
            <RichDescription html={product.description} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-black/50">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
