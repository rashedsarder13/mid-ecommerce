import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CategoryForm } from "@/components/admin/CategoryForm";

export const metadata = { title: "Add Category — Admin" };

export default function NewCategoryPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/categories"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand focus-ring rounded"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to categories
        </Link>
        <h1 className="font-display text-2xl font-semibold">Add Category</h1>
      </div>
      <CategoryForm />
    </div>
  );
}
