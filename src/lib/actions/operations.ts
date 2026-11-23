"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import type { LabelTemplate } from "@/lib/labels";
import type { InventoryItemJson } from "@/server/modules/inventory";
import type { LabelDataJson } from "@/server/modules/labels";
import type { ShipmentJson } from "@/server/shipping/shipment-json";

// Server Actions for inventory, shipping and labels. Each returns { ok, data } or { ok: false, error } so client
// components can show the API's own message.

export type Result<T> = { ok: true; data: T; message?: string } | { ok: false; error: string };

async function run<T>(fallback: string, call: () => Promise<{ data: T; message?: string }>, revalidate = false): Promise<Result<T>> {
  try {
    const { data, message } = await call();
    if (revalidate) revalidateStorefront();
    return { ok: true, data, message };
  } catch (err) {
    return { ok: false, error: actionError(err, fallback) };
  }
}

/* ---------------- inventory ---------------- */

export type AdjustLine = { sku: string; mode: "add" | "remove" | "set"; quantity: number };

export async function adjustStockAction(input: { items: AdjustLine[]; reason: string; note?: string; reference?: string }): Promise<Result<InventoryItemJson[]>> {
  return run("Failed to update stock.", () => adminApi<InventoryItemJson[]>("/admin-app/inventory/adjust", { method: "POST", body: input }), true);
}

export async function lookupSkuAction(sku: string): Promise<Result<InventoryItemJson>> {
  const clean = String(sku ?? "").trim().slice(0, 64);
  if (!clean) return { ok: false, error: "Enter or scan a SKU." };
  return run("SKU lookup failed.", () => adminApi<InventoryItemJson>(`/admin-app/inventory/sku/${encodeURIComponent(clean)}`));
}

export async function searchInventoryAction(search: string): Promise<Result<InventoryItemJson[]>> {
  return run("Search failed.", () => adminApi<InventoryItemJson[]>("/admin-app/inventory", { query: { search: String(search ?? "").slice(0, 100), limit: 20 } }));
}

export async function setThresholdAction(variantId: string, lowStockThreshold: number | null): Promise<Result<InventoryItemJson>> {
  return run("Failed to save the threshold.", () =>
    adminApi<InventoryItemJson>(`/admin-app/inventory/${encodeURIComponent(variantId)}`, { method: "PATCH", body: { lowStockThreshold } })
  );
}

/* ---------------- shipping ---------------- */

export async function bookShipmentAction(orderId: string, body: Record<string, unknown>): Promise<Result<ShipmentJson>> {
  return run("Booking failed.", () => adminApi<ShipmentJson>(`/admin-app/orders/${encodeURIComponent(orderId)}/shipments`, { method: "POST", body }), true);
}

export type BulkResult = { booked: number; failed: number; results: { orderId: string; ok: boolean; error?: string }[] };

export async function bulkBookAction(orderIds: string[], body: Record<string, unknown>): Promise<Result<BulkResult>> {
  return run("Bulk booking failed.", () => adminApi<BulkResult>("/admin-app/shipments/bulk", { method: "POST", body: { ...body, orderIds } }), true);
}

export async function syncShipmentAction(id: string): Promise<Result<ShipmentJson>> {
  return run("Status check failed.", () => adminApi<ShipmentJson>(`/admin-app/shipments/${encodeURIComponent(id)}/sync`, { method: "POST" }), true);
}

export async function syncAllShipmentsAction(): Promise<Result<{ checked: number; updated: number; failed: { id: string; error: string }[] }>> {
  return run("Status check failed.", () => adminApi("/admin-app/shipments/sync", { method: "POST" }), true);
}

export async function cancelShipmentAction(id: string, reason: string): Promise<Result<ShipmentJson>> {
  return run("Failed to cancel the shipment.", () => adminApi<ShipmentJson>(`/admin-app/shipments/${encodeURIComponent(id)}/cancel`, { method: "POST", body: { reason } }), true);
}

export async function setShipmentStatusAction(id: string, status: string, message: string): Promise<Result<ShipmentJson>> {
  return run("Failed to update the shipment.", () =>
    adminApi<ShipmentJson>(`/admin-app/shipments/${encodeURIComponent(id)}/status`, { method: "PATCH", body: { status, message } }), true
  );
}

type Place = { id: number; name: string };

export async function pathaoCitiesAction(): Promise<Result<Place[]>> {
  return run("Could not load Pathao cities.", () => adminApi<Place[]>("/admin-app/couriers/pathao/cities"));
}

export async function pathaoZonesAction(cityId: number): Promise<Result<Place[]>> {
  return run("Could not load Pathao zones.", () => adminApi<Place[]>(`/admin-app/couriers/pathao/cities/${Number(cityId)}/zones`));
}

export async function pathaoAreasAction(zoneId: number): Promise<Result<Place[]>> {
  return run("Could not load Pathao areas.", () => adminApi<Place[]>(`/admin-app/couriers/pathao/zones/${Number(zoneId)}/areas`));
}

export async function redxAreasAction(district: string): Promise<Result<(Place & { postCode: string | null; district: string | null })[]>> {
  const q = String(district ?? "").trim();
  return run("Could not load RedX areas.", () => adminApi("/admin-app/couriers/redx/areas", { query: /^\d{4}$/.test(q) ? { postCode: q } : { district: q } }));
}

export async function courierBalanceAction(courier: string): Promise<Result<{ courier: string; balance: number }>> {
  return run("Could not read the balance.", () => adminApi(`/admin-app/couriers/${encodeURIComponent(courier)}/balance`));
}

/* ---------------- labels ---------------- */

export async function saveLabelTemplateAction(template: LabelTemplate): Promise<Result<LabelTemplate>> {
  return run("Failed to save the label design.", () => adminApi<LabelTemplate>("/admin-app/labels/template", { method: "PUT", body: template }));
}

export async function labelDataAction(input: { items?: { sku: string; copies?: number }[]; productIds?: string[]; copiesFromStock?: boolean }): Promise<Result<LabelDataJson[]>> {
  return run("Could not load the labels.", () => adminApi<LabelDataJson[]>("/admin-app/labels/data", { method: "POST", body: input }));
}
