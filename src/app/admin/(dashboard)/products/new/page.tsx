import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { listCategories, listVariantOptions } from "@/lib/repository";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata = { title: "Add Product — Admin" };

export default async function NewProductPage() {
  const [categories, attributes] = await Promise.all([listCategories(), listVariantOptions()]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/products"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to products
        </Link>
        <h1 className="font-display text-2xl font-semibold">Add Product</h1>
      </div>
      <ProductForm categories={categories} attributes={attributes} />
    </div>
  );
}
