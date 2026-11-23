import { getLabelSetup } from "@/lib/ops-repository";
import { adminApi, ApiError } from "@/lib/server/api";
import type { SearchParams } from "@/lib/list-params";
import type { LabelDataJson } from "@/server/modules/labels";
import { LabelDesigner, type LabelRow } from "@/components/admin/labels/LabelDesigner";

export const metadata = { title: "Barcode Labels — Admin" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** `?skus=MC01,MC02` (from Inventory) or `?product=<id>` (from Products) pre-fill the list. */
async function initialRows(params: SearchParams): Promise<{ rows: LabelRow[]; error: string | null }> {
  const skus = (first(params.skus) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9_-]{1,32}$/.test(s))
    .slice(0, 200);
  const product = first(params.product);
  const productIds = product && /^[0-9a-f-]{36}$/i.test(product) ? [product] : [];
  if (!skus.length && !productIds.length) return { rows: [], error: null };
  try {
    const { data } = await adminApi<LabelDataJson[]>("/admin-app/labels/data", { method: "POST", body: { items: skus.map((sku) => ({ sku })), productIds } });
    return { rows: data.map(({ sku, productName, variantName, price, salePrice, copies, quantity, isInventory }) => ({ sku, productName, variantName, price, salePrice, copies, quantity, isInventory })), error: null };
  } catch (err) {
    if (err instanceof ApiError) return { rows: [], error: err.message };
    throw err;
  }
}

export default async function LabelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const [setup, { rows, error }] = await Promise.all([getLabelSetup(), initialRows(params)]);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Barcode labels</h1>
        <p className="mt-1 text-sm text-black/60">
          Design price and barcode labels for your SKUs (Code 128, readable by any barcode scanner) and print them on a label printer or A4 sticker sheets.
        </p>
      </div>
      {error && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">{error}</p>}
      <LabelDesigner initialTemplate={setup.template} presets={setup.presets} storeName={setup.storeName} initialRows={rows} />
    </div>
  );
}
