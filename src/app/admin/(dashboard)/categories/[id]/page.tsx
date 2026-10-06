import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getCategoryById } from "@/lib/repository";
import { CategoryForm } from "@/components/admin/CategoryForm";

export const metadata = { title: "Edit Category — Admin" };

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const category = await getCategoryById(id);
  if (!category) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/categories"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to categories
        </Link>
        <h1 className="font-display text-2xl font-semibold">Edit Category</h1>
      </div>
      <CategoryForm category={category} />
    </div>
  );
}
