import { InvoiceToolbar } from "@/components/admin/invoice/InvoiceToolbar";
import { PackingInvoiceSheets } from "@/components/admin/invoice/PackingInvoice";
import { getAdminStoreSettings, getOrdersByIds } from "@/lib/repository";
import type { SearchParams } from "@/lib/list-params";
export const metadata = { title: { absolute: "Print Invoices" } };

/** Matches the orders list's largest page size, so a whole page can be printed at once. */
const MAX_ORDERS = 100;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function readIds(params: SearchParams): string[] {
  const ids = (first(params.ids) ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[\w-]{1,64}$/.test(id));
  return [...new Set(ids)].slice(0, MAX_ORDERS);
}

/** `back`: the admin orders page (list with its filters, or one order) the print was started from. */
function readBack(params: SearchParams): string {
  const back = first(params.back);
  return back && /^\/admin\/orders(\/[\w-]+)?(\?[^#\\]*)?$/.test(back) ? back : "/admin/orders";
}

export default async function PrintInvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const ids = readIds(params);
  const backHref = readBack(params);
  const [orders, store] = await Promise.all([ids.length ? getOrdersByIds(ids) : Promise.resolve([]), getAdminStoreSettings()]);
  const sheets = Math.ceil(orders.length / 4);
  const missing = ids.length - orders.length;

  return (
    <div className="min-h-screen bg-cream print:bg-white">
      <InvoiceToolbar
        backHref={backHref}
        backLabel={backHref === "/admin/orders" || backHref.startsWith("/admin/orders?") ? "Back to orders" : "Back to order"}
        title={`${orders.length} ${orders.length === 1 ? "invoice" : "invoices"} · ${sheets} A4 ${sheets === 1 ? "sheet" : "sheets"}`}
        autoPrint={first(params.print) === "1" && orders.length > 0}
      />
      <div className="overflow-x-auto px-4 py-8 print:overflow-visible print:p-0">
        {missing > 0 && (
          <p className="print:hidden mx-auto mb-4 max-w-[210mm] rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            {missing} selected {missing === 1 ? "order was" : "orders were"} not found and {missing === 1 ? "is" : "are"} not included.
          </p>
        )}
        {orders.length === 0 ? (
          <p className="mx-auto max-w-[210mm] rounded-2xl bg-white p-8 text-center text-sm text-black/50">
            No orders selected. Go back to the orders list, tick the orders to print and choose “Print invoices”.
          </p>
        ) : (
          <PackingInvoiceSheets orders={orders} store={store} />
        )}
      </div>
    </div>
  );
}
