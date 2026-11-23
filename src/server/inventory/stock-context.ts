// Describes the stock changes a transaction is about to make, for the `product_variants_stock_log` trigger
// (db/migrations/0004_inventory_shipping.sql), which writes one `stock_movements` row per quantity change.
// The settings are transaction-local (`set_config(..., true)`), so call this inside `tx()` before the UPDATE.
import type { Queryable } from "@/server/db";

/** Reasons the system records by itself. */
export const SYSTEM_STOCK_REASONS = ["initial", "sale", "sale_reversed", "sale_reinstated", "product_edit"] as const;

/** Reasons an admin can pick for a manual adjustment. */
export const MANUAL_STOCK_REASONS = ["restock", "adjustment", "stock_count", "damaged", "lost", "customer_return"] as const;

export type ManualStockReason = (typeof MANUAL_STOCK_REASONS)[number];
export type StockReason = (typeof SYSTEM_STOCK_REASONS)[number] | ManualStockReason;

export const STOCK_REASON_LABELS: Record<StockReason, string> = {
  initial: "Opening stock",
  sale: "Sold (order placed)",
  sale_reversed: "Order cancelled / returned",
  sale_reinstated: "Order reinstated",
  product_edit: "Product edited",
  restock: "Restock / purchase",
  adjustment: "Manual adjustment",
  stock_count: "Stock count",
  damaged: "Damaged",
  lost: "Lost / missing",
  customer_return: "Customer return",
};

export const isManualStockReason = (v: unknown): v is ManualStockReason =>
  typeof v === "string" && (MANUAL_STOCK_REASONS as readonly string[]).includes(v);

export type StockContext = {
  reason: StockReason;
  /** e.g. the invoice id of the order that moved the stock. */
  reference?: string | null;
  note?: string | null;
  adminId?: string | null;
};

export async function setStockContext(q: Queryable, ctx: StockContext): Promise<void> {
  await q.query(
    `SELECT set_config('sutora.stock_reason', $1, true), set_config('sutora.stock_reference', $2, true),
            set_config('sutora.stock_note', $3, true), set_config('sutora.stock_admin', $4, true)`,
    [ctx.reason, ctx.reference ?? "", (ctx.note ?? "").slice(0, 500), ctx.adminId ?? ""]
  );
}
