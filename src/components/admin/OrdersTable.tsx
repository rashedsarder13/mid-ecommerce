"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronRight, Printer, Truck } from "lucide-react";
import { Order } from "@/lib/types";
import { formatBdt } from "@/lib/currency";
import { formatDate, formatTime } from "@/lib/format-date";
import { ProductThumb } from "@/components/ui/ProductThumb";
import { VariantBadge } from "@/components/ui/VariantBadge";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { PaymentStatusSelect } from "@/components/admin/PaymentStatusSelect";
import { BulkBookDialog } from "@/components/admin/ops/BulkBookDialog";
import type { CourierInfo } from "@/lib/ops-repository";

const COLUMNS = 11;

function invoicesHref(ids: string[], back: string) {
  return `/admin/invoices?${new URLSearchParams({ ids: ids.join(","), back, print: "1" })}`;
}

/** Orders list with a serial column; each order expands (accordion) to show its products underneath. */
/** `startIndex`: rows before this page, so serial numbers continue across pages. */
export function OrdersTable({ orders, startIndex = 0, couriers = [] }: { orders: Order[]; startIndex?: number; couriers?: CourierInfo[] }) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [booking, setBooking] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const listQuery = useSearchParams().toString();
  const listHref = listQuery ? `/admin/orders?${listQuery}` : "/admin/orders";

  // Selection covers the rows on screen: ids from an earlier page or filter are ignored.
  const selected = orders.filter((o) => selectedIds.has(o.id)).map((o) => o.id);
  const allSelected = orders.length > 0 && selected.length === orders.length;

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelectedIds(allSelected ? new Set() : new Set(orders.map((o) => o.id)));
  }

  return (
    <div className="surface rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand px-4 py-2.5 text-sm">
        <span className="text-black/60" aria-live="polite">
          {selected.length > 0
            ? `${selected.length} ${selected.length === 1 ? "order" : "orders"} selected · ${Math.ceil(selected.length / 4)} A4 ${
                Math.ceil(selected.length / 4) === 1 ? "sheet" : "sheets"
              }`
            : "Select orders to print their invoices (4 per A4 sheet)."}
        </span>
        <div className="flex items-center gap-2">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-black/60 hover:bg-cream hover:text-black"
            >
              Clear
            </button>
          )}
          {selected.length > 0 && couriers.length > 0 && (
            <button
              type="button"
              onClick={() => setBooking(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-sand bg-white px-4 py-1.5 text-xs font-semibold hover:border-brand hover:text-brand focus-ring"
            >
              <Truck size={14} /> Book courier ({selected.length})
            </button>
          )}
          {selected.length > 0 ? (
            <Link
              href={invoicesHref(selected, listHref)}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark focus-ring"
            >
              <Printer size={14} /> Print invoices ({selected.length})
            </Link>
          ) : (
            <span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white opacity-40" aria-disabled="true">
              <Printer size={14} /> Print invoices
            </span>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/50 border-b border-sand bg-cream/60">
              <th className="py-3 pl-4 pr-1 w-8">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = selected.length > 0 && !allSelected;
                  }}
                  onChange={toggleAll}
                  aria-label="Select all orders on this page"
                  className="size-4 cursor-pointer accent-brand align-middle"
                />
              </th>
              <th className="py-3 pl-2 pr-2 w-12">#</th>
              <th className="py-3 px-4">Invoice</th>
              <th className="py-3 px-4">Order Date</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Phone</th>
              <th className="py-3 px-4">Items</th>
              <th className="py-3 px-4">Total</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Payment</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          {orders.map((o, index) => {
            const open = openIds.has(o.id);
            const panelId = `order-items-${o.id}`;
            const itemCount = o.items.length;
            const detailsHref = listQuery
              ? `/admin/orders/${o.id}?back=${encodeURIComponent(listQuery)}`
              : `/admin/orders/${o.id}`;

            return (
              <tbody key={o.id} className="border-b border-sand/60 last:border-b-0">
                <tr
                  className={`cursor-pointer ${selectedIds.has(o.id) ? "bg-brand/5 hover:bg-brand/10" : "hover:bg-cream/50"}`}
                  onClick={() => toggle(o.id)}
                >
                  <td className="py-3 pl-4 pr-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(o.id)}
                      onChange={() => toggleSelected(o.id)}
                      aria-label={`Select order ${o.reference}`}
                      className="size-4 cursor-pointer accent-brand align-middle"
                    />
                  </td>
                  <td className="py-3 pl-2 pr-2 text-black/50">{startIndex + index + 1}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(o.id);
                      }}
                      aria-expanded={open}
                      aria-controls={panelId}
                      className="flex items-center gap-2 text-left font-medium focus-ring rounded whitespace-nowrap"
                    >
                      <ChevronRight
                        size={16}
                        className={`shrink-0 text-black/50 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                      />
                      {o.reference}
                    </button>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="leading-tight">
                      <div>{formatDate(o.createdAt)}</div>
                      <div className="text-xs text-black/50 mt-0.5">{formatTime(o.createdAt)}</div>
                    </div>
                  </td>
                  <td className="py-3 px-4">{o.customer.fullName}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="leading-tight">
                      <div>{o.customer.phone}</div>
                      <div className="text-xs text-black/50 mt-0.5">{o.customer.area}</div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="flex -space-x-3">
                        {o.items.slice(0, 3).map((item, i) => (
                          <div key={i} className="rounded-lg ring-2 ring-white">
                            <ProductThumb src={item.image} size="sm" />
                          </div>
                        ))}
                      </div>
                      <span className="text-xs text-black/50 whitespace-nowrap">
                        {itemCount} {itemCount === 1 ? "item" : "items"}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{formatBdt(o.total)}</td>
                  <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                    <OrderStatusSelect orderId={o.id} status={o.status} reference={o.reference} />
                  </td>
                  <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                    <PaymentStatusSelect orderId={o.id} status={o.paymentStatus} reference={o.reference} />
                  </td>
                  <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={invoicesHref([o.id], listHref)}
                        target="_blank"
                        rel="noopener"
                        title="Print invoice"
                        aria-label={`Print invoice ${o.reference}`}
                        className="inline-flex size-8 items-center justify-center rounded-full text-black/50 hover:bg-cream hover:text-brand"
                      >
                        <Printer size={15} />
                      </Link>
                      <Link href={detailsHref} className="text-brand hover:underline text-xs font-medium">
                        View
                      </Link>
                    </div>
                  </td>
                </tr>

                {open && (
                  <tr id={panelId} className="bg-cream/40">
                    <td colSpan={COLUMNS} className="px-4 pb-4 pt-1">
                      <div className="ml-20 overflow-x-auto rounded-xl border border-sand bg-white">
                        {o.items.length === 0 ? (
                          <p className="px-3 py-3 text-xs text-black/50">This order has no products.</p>
                        ) : (
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-black/50 border-b border-sand">
                                <th className="py-2 pl-3 pr-2 w-10">#</th>
                                <th className="py-2 px-2 w-14">Image</th>
                                <th className="py-2 px-3">Product</th>
                                <th className="py-2 px-3">SKU</th>
                                <th className="py-2 px-3">Unit Price</th>
                                <th className="py-2 px-3">Qty</th>
                                <th className="py-2 px-3 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {o.items.map((item, i) => (
                                <tr key={i} className="border-b border-sand/60 last:border-b-0">
                                  <td className="py-2 pl-3 pr-2 text-black/50">{i + 1}</td>
                                  <td className="py-2 px-2">
                                    <ProductThumb src={item.image} size="sm" alt={item.name} />
                                  </td>
                                  <td className="py-2 px-3">
                                    <p className="font-medium">{item.name}</p>
                                    {item.variantName && <VariantBadge label={item.variantName} className="mt-1" />}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-black/60 whitespace-nowrap">{item.sku || "—"}</td>                                  <td className="py-2 px-3 whitespace-nowrap">{formatBdt(item.unitPrice)}</td>
                                  <td className="py-2 px-3">{item.quantity}</td>
                                  <td className="py-2 px-3 text-right font-medium whitespace-nowrap">
                                    {formatBdt(item.unitPrice * item.quantity)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            );
          })}
        </table>
      </div>
      {booking && (
        <BulkBookDialog
          orders={orders.filter((o) => selectedIds.has(o.id)).map((o) => ({ id: o.id, reference: o.reference }))}
          couriers={couriers}
          onClose={() => {
            setBooking(false);
            setSelectedIds(new Set());
          }}
        />
      )}
    </div>
  );
}
