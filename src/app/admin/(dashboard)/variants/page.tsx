import { listVariantOptions } from "@/lib/repository";
import { VariantManager } from "@/components/admin/VariantManager";

export const metadata = { title: "Variants — Admin" };

export default async function AdminVariantsPage() {
  const attributes = await listVariantOptions();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Variants</h1>
        <p className="text-sm text-black/50 mt-1">
          Create the options products can vary by (Colour, Size...) and their values. The product form lets you pick
          from these.
        </p>
      </div>
      <VariantManager attributes={attributes} />
    </div>
  );
}
