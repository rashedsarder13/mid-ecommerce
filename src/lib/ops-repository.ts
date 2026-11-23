import "server-only";
import { adminApi, type Pagination } from "@/lib/server/api";
import type { LabelPreset, LabelTemplate } from "@/lib/labels";
import type { InventoryItemJson, StockMovementJson } from "@/server/modules/inventory";
import type { CourierInfo } from "@/server/couriers/types";
import type { ShipmentJson } from "@/server/shipping/shipment-json";

/**
 * Admin reads for inventory, shipping and labels (the operations side of the shop). Like `repository.ts`, pages
 * call these and never talk to the API directly. The JSON shapes come straight from the server modules.
 */

export type { InventoryItemJson as InventoryItem, StockMovementJson as StockMovement, ShipmentJson as Shipment, CourierInfo };

export type PageInfo = { page: number; limit: number; totalItems: number; totalPages: number };
export type Paged<T> = { items: T[]; pageInfo: PageInfo };

const pageInfo = (p: Pagination | undefined, page: number, limit: number, count: number): PageInfo => ({
  page: p?.currentPage ?? page,
  limit: p?.pageSize ?? limit,
  totalItems: p?.totalItems ?? count,
  totalPages: Math.max(p?.totalPages ?? 1, 1),
});

export type InventorySummary = {
  totalSkus: number;
  trackedSkus: number;
  outOfStock: number;
  lowStock: number;
  totalUnits: number;
  stockValue: number;
  retailValue: number;
  lowStockThreshold: number;
};

export async function getInventorySummary(): Promise<InventorySummary> {
  return (await adminApi<InventorySummary>("/admin-app/inventory/summary")).data;
}

export type InventoryQuery = { page: number; limit: number; search?: string; status?: string; categoryId?: string; sort?: string };

export async function listInventoryPage(q: InventoryQuery): Promise<Paged<InventoryItemJson>> {
  const { data, pagination } = await adminApi<InventoryItemJson[]>("/admin-app/inventory", {
    query: { page: q.page, limit: q.limit, search: q.search, status: q.status, categoryId: q.categoryId, sort: q.sort },
  });
  return { items: data ?? [], pageInfo: pageInfo(pagination, q.page, q.limit, data?.length ?? 0) };
}

export type MovementQuery = { page: number; limit: number; search?: string; reason?: string; direction?: string; sku?: string; startDate?: string; endDate?: string };

export async function listStockMovementsPage(q: MovementQuery): Promise<Paged<StockMovementJson>> {
  const { data, pagination } = await adminApi<StockMovementJson[]>("/admin-app/inventory/movements", { query: q });
  return { items: data ?? [], pageInfo: pageInfo(pagination, q.page, q.limit, data?.length ?? 0) };
}

export type StockReasonOption = { value: string; label: string; manual: boolean };

export async function listStockReasons(): Promise<StockReasonOption[]> {
  return (await adminApi<StockReasonOption[]>("/admin-app/inventory/reasons")).data ?? [];
}

export async function listCouriers(): Promise<CourierInfo[]> {
  return (await adminApi<CourierInfo[]>("/admin-app/couriers")).data ?? [];
}

export type ShipmentQuery = { page: number; limit: number; search?: string; courier?: string; status?: string; active?: string; startDate?: string; endDate?: string };

export async function listShipmentsPage(q: ShipmentQuery): Promise<Paged<ShipmentJson>> {
  const { data, pagination } = await adminApi<ShipmentJson[]>("/admin-app/shipments", { query: q });
  return { items: data ?? [], pageInfo: pageInfo(pagination, q.page, q.limit, data?.length ?? 0) };
}

export type ShipmentStats = { byStatus: Record<string, number>; open: number; codPending: number; codCollected: number };

export async function getShipmentStats(): Promise<ShipmentStats> {
  return (await adminApi<ShipmentStats>("/admin-app/shipments/stats")).data;
}

export async function listOrderShipments(orderId: string): Promise<ShipmentJson[]> {
  return (await adminApi<ShipmentJson[]>(`/admin-app/orders/${encodeURIComponent(orderId)}/shipments`)).data ?? [];
}

export type LabelSetup = { template: LabelTemplate; defaults: LabelTemplate; presets: LabelPreset[]; storeName: string };

export async function getLabelSetup(): Promise<LabelSetup> {
  return (await adminApi<LabelSetup>("/admin-app/labels/template")).data;
}
