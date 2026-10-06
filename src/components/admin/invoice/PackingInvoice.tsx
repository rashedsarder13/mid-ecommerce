import { Logo } from "@/components/ui/Logo";
import { BRAND } from "@/lib/brand";
import { formatBdt } from "@/lib/currency";
import { formatDate } from "@/lib/format-date";
import { orderStatusLabel } from "@/lib/order-status";
import type { Order, StoreSettings } from "@/lib/types";

/** Item rows that fit on a quarter-A4 slip; longer orders show the rest as "+N more". */
const MAX_ROWS = 7;
const PER_SHEET = 4;

const LABEL = "text-[8px] font-semibold uppercase tracking-wider text-black/50";

/** A4 sheets with four delivery-slip invoices each (2 × 2, A6-sized, dashed cut lines between them). */
export function PackingInvoiceSheets({ orders, store }: { orders: Order[]; store: StoreSettings }) {
  const sheets: Order[][] = [];
  for (let i = 0; i < orders.length; i += PER_SHEET) sheets.push(orders.slice(i, i + PER_SHEET));

  return (
    <div className="flex flex-col items-center gap-8 print:block">
      {sheets.map((sheet, s) => (
        <section
          key={s}
          aria-label={`Sheet ${s + 1} of ${sheets.length}`}
          // Slightly under 297mm so rounding never spills a blank page after each sheet.
          className={`grid h-[296.5mm] w-[210mm] shrink-0 grid-cols-2 grid-rows-2 overflow-hidden bg-white shadow-xl ring-1 ring-black/5 print:shadow-none print:ring-0 ${
            s < sheets.length - 1 ? "break-after-page" : ""
          }`}
        >
          {sheet.map((order, i) => (
            <PackingInvoice
              key={order.id}
              order={order}
              store={store}
              className={`${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b" : ""}`}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function PackingInvoice({ order, store, className = "" }: { order: Order; store: StoreSettings; className?: string }) {
  const { customer } = order;
  const voided = order.status === "cancelled" || order.status === "returned";
  const totalQty = order.items.reduce((sum, i) => sum + i.quantity, 0);

  const overflow = order.items.length > MAX_ROWS;
  const shown = overflow ? order.items.slice(0, MAX_ROWS - 1) : order.items;
  const hidden = overflow ? order.items.slice(MAX_ROWS - 1) : [];

  return (
    <article
      className={`relative flex h-full min-h-0 flex-col overflow-hidden border-dashed border-black/30 p-[6mm] text-[10px] leading-snug text-ink ${className}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Logo className="h-[10mm]" priority />
          {store.phone && <p className="mt-1 text-[9px] text-black/60">Hotline: {store.phone}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[13px] font-bold tracking-[0.18em] text-brand">INVOICE</p>
          <p className="font-semibold">#{order.reference}</p>
          <p className="text-black/60">{formatDate(order.createdAt)}</p>
        </div>
      </header>

      {voided && (
        <span className="absolute right-[6mm] top-[22mm] rotate-[-8deg] rounded border-2 border-red-600 px-1.5 text-[10px] font-bold uppercase tracking-widest text-red-600">
          {orderStatusLabel(order.status)}
        </span>
      )}

      <div className="my-[2.5mm] h-[0.5mm] shrink-0 bg-brand" />

      <section className="rounded-md border border-sand px-[3mm] py-[2mm]">
        <div className="flex items-center justify-between gap-2">
          <h2 className={LABEL}>Deliver To</h2>
          {customer.area && <span className="text-[9px] font-semibold text-black/70">{customer.area}</span>}
        </div>
        <p className="mt-0.5 text-[12px] font-semibold leading-tight">{customer.fullName}</p>
        <p className="text-[11px] font-semibold">{customer.phone}</p>
        <p className="line-clamp-3 whitespace-pre-line text-black/80">{customer.address}</p>
      </section>

      {customer.remarks && (
        <p className="mt-[1.5mm] line-clamp-2 rounded bg-cream px-[2mm] py-[1mm] text-[9px]">
          <span className="font-semibold">Note:</span> {customer.remarks}
        </p>
      )}

      <table className="mt-[2.5mm] w-full border-collapse">
        <thead>
          <tr className="border-b border-sand text-left text-[8px] uppercase tracking-wider text-black/50">
            <th className="pb-1 font-semibold">Item</th>
            <th className="w-[16mm] pb-1 font-semibold">SKU</th>
            <th className="w-[8mm] pb-1 text-center font-semibold">Qty</th>
            <th className="w-[17mm] pb-1 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((item, i) => (
            <tr key={i} className="border-b border-sand/70">
              <td className="py-[1mm] pr-1">
                <p className="line-clamp-1 font-medium">{item.name}</p>
                {item.variantName && <p className="line-clamp-1 text-[9px] text-black/55">{item.variantName}</p>}
              </td>
              <td className="max-w-[16mm] truncate py-[1mm] pr-1 font-mono text-[9.5px] font-semibold">{item.sku || "—"}</td>
              <td className="py-[1mm] text-center">{item.quantity}</td>
              <td className="py-[1mm] text-right">{formatBdt(item.unitPrice * item.quantity)}</td>
            </tr>
          ))}
          {hidden.length > 0 && (
            <tr className="border-b border-sand/70 text-black/60">
              <td colSpan={2} className="py-[1mm] pr-1 italic">
                + {hidden.length} more {hidden.length === 1 ? "item" : "items"}
              </td>
              <td className="py-[1mm] text-center">{hidden.reduce((sum, i) => sum + i.quantity, 0)}</td>
              <td className="py-[1mm] text-right">{formatBdt(hidden.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0))}</td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="mt-[2mm] flex items-end justify-between gap-3">
        <div className="text-[9px] text-black/60">
          <p>
            {order.items.length} {order.items.length === 1 ? "product" : "products"} · {totalQty} pcs
          </p>
          <p>
            {order.paymentMethod}
          </p>
        </div>
        <dl className="w-[42mm] shrink-0">
          <div className="flex justify-between">
            <dt className="text-black/60">Subtotal</dt>
            <dd>{formatBdt(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-black/60">Delivery</dt>
            <dd>{formatBdt(order.shippingCharge)}</dd>
          </div>
          <div className="mt-0.5 flex justify-between border-t border-ink/70 pt-0.5 font-semibold">
            <dt>Total</dt>
            <dd>{formatBdt(order.total)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-[2mm] flex items-center justify-between rounded-md bg-cream px-[3mm] py-[1.5mm] font-display">
        <span className="text-[10px] font-semibold uppercase tracking-wide">Collect Amount</span>
        <span className="text-[14px] font-bold text-brand">{formatBdt(order.total)}</span>
      </div>

      <footer className="mt-auto pt-[2mm] text-center text-[8.5px] font-medium text-black/70">
        <p>Please check your items in front of the delivery rider. Questions? Call our hotline. Thank you for crafting with {BRAND.name}!</p>
      </footer>
    </article>
  );
}
