import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getProductById, listCategories, listVariantOptions } from "@/lib/repository";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "Edit Product — Admin" };

export default async function EditProductPage({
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
  const [product, categories, attributes] = await Promise.all([
    getProductById(id),
    listCategories(),
    listVariantOptions(),
  ]);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to products
        </Link>
        <h1 className="font-display text-2xl font-semibold">Edit Product</h1>
      </div>
      <ProductForm categories={categories} attributes={attributes} product={product} backHref={backHref} />
    </div>
  );
}
