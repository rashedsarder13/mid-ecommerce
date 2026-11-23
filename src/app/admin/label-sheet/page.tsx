import { InvoiceToolbar } from "@/components/admin/invoice/InvoiceToolbar";
import { expandCopies, labelPrintCss, LabelPages, paginate } from "@/components/admin/labels/LabelSheet";
import { normalizeLabelTemplate } from "@/lib/labels";
import { getLabelSetup } from "@/lib/ops-repository";
import { adminApi, ApiError } from "@/lib/server/api";
import type { SearchParams } from "@/lib/list-params";
import type { LabelDataJson } from "@/server/modules/labels";

export const metadata = { title: { absolute: "Print Labels" } };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** `items=MC01:3,MC02` -> [{ sku: "MC01", copies: 3 }, { sku: "MC02", copies: 1 }] */
function readItems(params: SearchParams): { sku: string; copies: number }[] {
  return (first(params.items) ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 300)
    .flatMap((part) => {
      const [sku, n] = part.split(":");
      const copies = n === undefined ? 1 : Number(n);
      return /^[A-Za-z0-9_-]{1,32}$/.test(sku) && Number.isInteger(copies) && copies >= 0 && copies <= 500 ? [{ sku, copies }] : [];
    });
}

function readTemplate(raw: string | undefined) {
  if (!raw || raw.length > 4000) return null;
  try {
    return normalizeLabelTemplate(JSON.parse(Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"))).template;
  } catch {
    return null;
  }
}

export default async function PrintLabelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const items = readItems(params);
  const productIds = (first(params.products) ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 100);
  const setup = await getLabelSetup();
  const template = readTemplate(first(params.t)) ?? setup.template;

  let labels: LabelDataJson[] = [];
  let error: string | null = null;
  if (items.length || productIds.length) {
    try {
      labels = (await adminApi<LabelDataJson[]>("/admin-app/labels/data", { method: "POST", body: { items, productIds, copiesFromStock: first(params.stock) === "1" } })).data;
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      error = err.message;
    }
  }
  const pages = paginate(expandCopies(labels), template);
  const count = pages.reduce((n, p) => n + p.length, 0);
  const pageWord = template.layout === "sheet" ? "A4 sheet" : "label";

  return (
    <div className="min-h-screen bg-cream print:bg-white">
      <style>{labelPrintCss(template)}</style>
      <InvoiceToolbar
        backHref="/admin/labels"
        backLabel="Back to label designer"
        title={template.layout === "sheet" ? `${count} labels · ${pages.length} ${pageWord}${pages.length === 1 ? "" : "s"}` : `${count} labels`}
        autoPrint={first(params.print) === "1" && count > 0}
      />
      <div className="overflow-x-auto px-4 py-8 print:overflow-visible print:p-0">
        {error && <p className="mx-auto mb-4 max-w-[210mm] rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-800 ring-1 ring-inset ring-red-200 print:hidden">{error}</p>}
        {count === 0 ? (
          <p className="mx-auto max-w-[210mm] rounded-2xl bg-white p-8 text-center text-sm text-black/50">
            No labels to print. Choose products in the label designer first.
          </p>
        ) : (
          <LabelPages pages={pages} template={template} storeName={setup.storeName} />
        )}
      </div>
    </div>
  );
}
