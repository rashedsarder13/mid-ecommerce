import { listAdminCategories } from "@/lib/repository";
import { HomeSectionsForm } from "@/components/admin/HomeSectionsForm";

export const metadata = { title: "Home Sections — Admin" };

export default async function AdminHomeSectionsPage() {
  const categories = await listAdminCategories();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Home Sections</h1>
        <p className="text-sm text-black/50 mt-1">
          Choose up to 6 categories to show as product sections on the home page, their order (serial) and a custom
          label for each. Leave the label empty to use the category name.
        </p>
      </div>
      <HomeSectionsForm categories={categories} />
    </div>
  );
}
