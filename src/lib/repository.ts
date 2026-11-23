import "server-only";
import { cache } from "react";
import { adminApi, ApiError, fetchAllPages, publicApi, type Pagination } from "@/lib/server/api";
import {
  BackendCategory,
  BackendOrder,
  BackendProduct,
  BackendSetting,
  mapCategory,
  mapHeroSlides,
  mapOrder,
  mapProduct,
  mapStoreSettings,
} from "@/lib/server/mappers";
import { AttributeWithValues, Category, Customer, HeroSlide, HomeSection, Order, OrderStatus, Product, StoreSettings } from "@/lib/types";
import { ORDER_STATUSES } from "@/lib/order-status";
import { productSkus } from "@/lib/repository-client";
export { productDiscountPercent, isProductAvailable, productSkus } from "@/lib/repository-client";

/**
 * Data access layer for the storefront and admin panel, backed by the
 * the in-process API (see `lib/server/api.ts`). Components call these
 * functions and never talk to the API directly.
 */

const ACTIVE_ONLY = JSON.stringify({ isActive: true });

async function orNull<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/* ------------------------------ Categories ------------------------------ */

export const listCategories = cache(async (): Promise<Category[]> => {
  const rows = await fetchAllPages((page, limit) =>
    publicApi<BackendCategory[]>("/user-app/categories", { query: { page, limit, sort: "name" } })
  );
  return rows.map(mapCategory);
});

/** Categories flagged for the header navigation ("header categories", max 3). */
export const listFeaturedCategories = cache(async (): Promise<Category[]> => {
  const { data } = await publicApi<BackendCategory[]>("/user-app/categories/header");
  return (data ?? []).map(mapCategory);
});

export const getCategoryBySlug = cache(async (slug: string): Promise<Category | null> => {
  const categories = await listCategories();
  return categories.find((c) => c.slug === slug) ?? null;
});

/*
 * Layout data (header / footer) must never take the whole storefront down when the API is
 * unreachable, so these variants log and fall back to empty values. Admin pages use the strict versions.
 */
export const listCategoriesSafe = cache(async (): Promise<Category[]> => {
  try {
    return await listCategories();
  } catch (err) {
    console.error("[storefront] categories unavailable", err);
    return [];
  }
});

export const listFeaturedCategoriesSafe = cache(async (): Promise<Category[]> => {
  try {
    return await listFeaturedCategories();
  } catch (err) {
    console.error("[storefront] featured categories unavailable", err);
    return [];
  }
});

export const getStoreSettingsSafe = cache(async (): Promise<StoreSettings> => {
  try {
    return await getStoreSettings();
  } catch (err) {
    console.error("[storefront] store settings unavailable", err);
    return { logo: "", phone: "", email: "", address: "", lowStockThreshold: 5 };
  }
});

export async function getCategoryById(id: string): Promise<Category | null> {
  const row = await orNull(() => adminApi<BackendCategory>(`/admin-app/categories/${id}`));
  return row ? mapCategory(row.data) : null;
}

/* ------------------------------- Products ------------------------------- */

// The storefront filters and searches its product list client-side, so it loads the whole catalogue.
export async function listProducts(): Promise<Product[]> {
  const rows = await fetchAllPages(
    (page, limit) => publicApi<BackendProduct[]>("/user-app/products", { query: { page, limit, filter: ACTIVE_ONLY } }),
    10
  );
  return rows.map(mapProduct);
}

/** Admin view: includes inactive products. */
export async function listAdminProducts(): Promise<Product[]> {
  const rows = await fetchAllPages(
    (page, limit) => adminApi<BackendProduct[]>("/admin-app/products", { query: { page, limit } }),
    10
  );
  return rows.map(mapProduct);
}

export type ProductQuery = {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  /** "active" | "inactive" */
  status?: string;
  /** "variants" | "simple" */
  type?: string;
  sort?: string;
};

/**
 * Admin product list: filtered, sorted and paginated by the API. The API search only looks at
 * names and descriptions, so a search also scans SKUs; products with a matching SKU come first.
 */
export async function listAdminProductsPage(q: ProductQuery): Promise<Paged<Product>> {
  const term = q.search?.trim().toLowerCase();
  if (!term) return listAdminProductsBackendPage(q);

  const [all, byText] = await Promise.all([
    listAdminProducts(),
    listAdminProductsBackendPage({ ...q, page: 1, limit: 100 }),
  ]);
  const skuHits = all.filter(
    (p) =>
      productSkus(p).some((s) => s.toLowerCase().includes(term)) &&
      (!q.categoryId || p.categoryId === q.categoryId) &&
      (!q.status || (q.status === "active") === (p.isActive !== false)) &&
      (!q.type || (q.type === "variants") === (p.variants.length > 0))
  );
  if (skuHits.length === 0) return listAdminProductsBackendPage(q);

  const hitIds = new Set(skuHits.map((p) => p.id));
  const merged = [...skuHits, ...byText.items.filter((p) => !hitIds.has(p.id))];
  const totalPages = Math.max(Math.ceil(merged.length / q.limit), 1);
  return {
    items: merged.slice((q.page - 1) * q.limit, q.page * q.limit),
    pageInfo: { page: q.page, limit: q.limit, totalItems: merged.length, totalPages },
  };
}

async function listAdminProductsBackendPage(q: ProductQuery): Promise<Paged<Product>> {
  const filter = {
    ...(q.status ? { isActive: q.status === "active" } : {}),
    ...(q.type ? { isAttributes: q.type === "variants" } : {}),
  };
  const categoryId = Number(q.categoryId);
  const { data, pagination } = await adminApi<BackendProduct[]>("/admin-app/products", {
    query: {
      page: q.page,
      limit: q.limit,
      sort: q.sort || "-createdAt",
      search: q.search,
      categoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : undefined,
      filter: Object.keys(filter).length ? JSON.stringify(filter) : undefined,
    },
  });
  const products = (data ?? []).map(mapProduct);
  return { items: products, pageInfo: pageInfoFrom(pagination, q.page, q.limit, products.length) };
}

export const getProductBySlug = cache(async (slug: string): Promise<Product | null> => {
  const row = await orNull(() => publicApi<BackendProduct>(`/user-app/products/${encodeURIComponent(slug)}`));
  return row ? mapProduct(row.data) : null;
});

export const getProductById = cache(async (id: string): Promise<Product | null> => {
  const row = await orNull(() => adminApi<BackendProduct>(`/admin-app/products/${id}`));
  return row ? mapProduct(row.data) : null;
});

/** Products in a category, including its sub-categories. */
export async function listProductsByCategory(categorySlug: string): Promise<Product[]> {
  const rows = await fetchAllPages(
    (page, limit) =>
      publicApi<BackendProduct[]>(`/user-app/products/category/${encodeURIComponent(categorySlug)}`, {
        query: { page, limit, filter: ACTIVE_ONLY },
      }),
    10
  );
  return rows.map(mapProduct);
}

/** "You May Also Like": the API picks up to 8 products from the same category, excluding this one. */
export async function listSimilarProducts(product: Product, limit = 8): Promise<Product[]> {
  let rows: BackendProduct[];
  try {
    const { data } = await publicApi<BackendProduct[]>(`/user-app/products/similar/${encodeURIComponent(product.id)}`);
    rows = data ?? [];
  } catch (err) {
    // A secondary section: if it fails, the product page still renders without it.
    console.error(`[similar-products] ${product.id}:`, err instanceof Error ? err.message : err);
    return [];
  }
  return rows
    .filter((p) => p.id !== product.id && p.isActive !== false)
    .map(mapProduct)
    .slice(0, limit);
}

/* --------------------------- Settings & hero slides --------------------------- */

const loadPublicSetting = cache(async (): Promise<BackendSetting | null> => {
  const { data } = await publicApi<BackendSetting | null>("/user-app/settings");
  return data ?? null;
});

export async function listHeroSlides(onlyVisible = true): Promise<HeroSlide[]> {
  void onlyVisible; // every slide that is stored is live
  return mapHeroSlides(await loadPublicSetting());
}

/** Admin settings row, deduped per request (hero slides and store settings both read it). */
const loadAdminSetting = cache(async (): Promise<BackendSetting | null> => {
  const { data } = await adminApi<BackendSetting | null>("/admin-app/settings");
  return data ?? null;
});

export async function listAdminHeroSlides(): Promise<HeroSlide[]> {
  return mapHeroSlides(await loadAdminSetting());
}

export async function getHeroSlideById(id: string): Promise<HeroSlide | null> {
  const slides = await listAdminHeroSlides();
  return slides.find((s) => s.id === id) ?? null;
}

export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  return mapStoreSettings(await loadPublicSetting());
});

/** Store settings as saved in the database (admin form). */
export async function getAdminStoreSettings(): Promise<StoreSettings> {
  return mapStoreSettings(await loadAdminSetting());
}

/* ---------------------------------- Orders ---------------------------------- */

/**
 * Order lines carry an image only when the API sends one, so lines without it get the ordered
 * variant's image, else the product's main image.
 */
function fillOrderItemImages(orders: Order[], byId: Map<string, Product>) {
  for (const item of orders.flatMap((o) => o.items)) {
    if (item.image) continue;
    const product = byId.get(item.productId);
    if (!product) continue;
    const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
    item.image = variant?.image || product.images[0] || "";
  }
}

/** Lines whose order payload had no variant SKU get the ordered variant's (or simple product's) current SKU. */
function fillOrderItemSkus(orders: Order[], byId: Map<string, Product>) {
  for (const item of orders.flatMap((o) => o.items)) {
    if (item.sku) continue;
    const product = byId.get(item.productId);
    if (!product) continue;
    const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
    item.sku = variant?.sku || (product.variants.length === 0 ? product.defaultVariantSku : undefined) || "";
  }
}

/**
 * The order line `price` is the regular price while the order total was charged at selling prices.
 * When the lines do not add up to the saved subtotal (and the order snapshot carried no selling price),
 * recover it from the product's current selling price.
 */
function fillOrderItemPrices(priceOrders: Order[], byId: Map<string, Product>) {
  for (const order of priceOrders) {
    for (const item of order.items) {
      const product = byId.get(item.productId);
      if (!product) continue;
      const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
      const selling = variant ? variant.price : product.variants.length === 0 ? product.price : undefined;
      if (typeof selling === "number" && selling > 0) item.unitPrice = selling;
    }
  }
}

const MAX_ENRICH_LOOKUPS = 60;
const LOOKUP_CONCURRENCY = 20;

/** Maps `items` with at most `limit` calls of `fn` in flight, keeping result order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Fills missing line images, SKUs and selling prices using ONE best-effort product lookup per call. */
async function enrichOrderItems(orders: Order[]) {
  // Tolerance, not equality: percentage discounts leave sub-paisa float noise in the sums.
  const priceOrders = orders.filter((o) => Math.abs(o.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0) - o.subtotal) > 0.005);
  const ids = [
    ...new Set([
      ...orders.flatMap((o) => o.items.filter((i) => !i.image || !i.sku).map((i) => i.productId)),
      ...priceOrders.flatMap((o) => o.items.map((i) => i.productId)),
    ]),
  ];
  if (ids.length === 0) return;
  const products = await mapLimit(ids.slice(0, MAX_ENRICH_LOOKUPS), LOOKUP_CONCURRENCY, (id) => getProductById(id).catch(() => null));
  const byId = new Map(products.filter((p): p is Product => !!p).map((p) => [p.id, p]));
  fillOrderItemImages(orders, byId);
  fillOrderItemSkus(orders, byId);
  fillOrderItemPrices(priceOrders, byId);
}

export type PageInfo = { page: number; limit: number; totalItems: number; totalPages: number };

export type Paged<T> = { items: T[]; pageInfo: PageInfo };

function pageInfoFrom(pagination: Pagination | undefined, page: number, limit: number, count: number): PageInfo {
  return {
    page: pagination?.currentPage ?? page,
    limit: pagination?.pageSize ?? limit,
    totalItems: pagination?.totalItems ?? count,
    totalPages: Math.max(pagination?.totalPages ?? 1, 1),
  };
}

export type OrderQuery = {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  paymentStatus?: string;
  startDate?: string;
  endDate?: string;
  sort?: string;
};

/** Admin order list: filtered, sorted and paginated by the API. */
export async function listOrdersPage(q: OrderQuery): Promise<Paged<Order>> {
  const filter = { ...(q.status ? { status: q.status } : {}), ...(q.paymentStatus ? { paymentStatus: q.paymentStatus } : {}) };
  const { data, pagination } = await adminApi<BackendOrder[]>("/admin-app/orders", {
    query: {
      page: q.page,
      limit: q.limit,
      sort: q.sort || "-createdAt",
      search: q.search,
      startDate: q.startDate,
      endDate: q.endDate,
      filter: Object.keys(filter).length ? JSON.stringify(filter) : undefined,
    },
  });
  const orders = (data ?? []).map(mapOrder);
  await enrichOrderItems(orders);
  return { items: orders, pageInfo: pageInfoFrom(pagination, q.page, q.limit, orders.length) };
}

/** Order count per status for the admin order list; same date filter as the list. */
export async function getOrderStatusSummary(q: { startDate?: string; endDate?: string }): Promise<OrderStatusSummary> {
  const { data } = await adminApi<OrderStatusSummary>("/admin-app/orders/summary", { query: { startDate: q.startDate, endDate: q.endDate } });
  return normalizeStatusSummary(data);
}

export type CustomerQuery = { page: number; limit: number; search?: string };

type BackendCustomer = {
  id: string;
  name: string | null;
  phone: string | null;
  address: string | null;
  totalDeliveredOrders?: number | null;
  totalOrderAmount?: number | null;
  totalCancelledOrders?: number | null;
  totalRunningOrders?: number | null;
};

/** Admin customer list with per-customer order stats, searched and paginated by the API. */
export async function listCustomersPage(q: CustomerQuery): Promise<Paged<Customer>> {
  const { data, pagination } = await adminApi<BackendCustomer[]>("/admin-app/users/customers", {
    query: { page: q.page, limit: q.limit, search: q.search },
  });
  const customers: Customer[] = (data ?? []).map((c) => ({
    id: c.id,
    name: c.name?.trim() || "—",
    phone: c.phone ?? "",
    address: c.address?.trim() || "",
    deliveredOrders: c.totalDeliveredOrders ?? 0,
    cancelledOrders: c.totalCancelledOrders ?? 0,
    runningOrders: c.totalRunningOrders ?? 0,
    totalSpent: c.totalOrderAmount ?? 0,
  }));
  return { items: customers, pageInfo: pageInfoFrom(pagination, q.page, q.limit, customers.length) };
}

export const getOrderById = cache(async (id: string): Promise<Order | null> => {
  const row = await orNull(() => adminApi<BackendOrder>(`/admin-app/orders/${id}`));
  if (!row) return null;
  const order = mapOrder(row.data);
  await enrichOrderItems([order]);
  return order;
});

/** Several orders by id (bulk invoice printing), in the given order; ids that do not exist are skipped. */
export async function getOrdersByIds(ids: string[]): Promise<Order[]> {
  const rows = await mapLimit(ids, LOOKUP_CONCURRENCY, (id) => orNull(() => adminApi<BackendOrder>(`/admin-app/orders/${id}`)));
  const orders = rows.filter((r): r is NonNullable<typeof r> => !!r).map((r) => mapOrder(r.data));
  await enrichOrderItems(orders);
  return orders;
}

/* ----------------------------------- Pages ----------------------------------- */

export type CmsPage = { id: string; name: string; slug: string; details: string; updatedAt?: string };

/** Storefront: a published page (null when it does not exist or has no content yet). */
export async function getPageBySlug(slug: string): Promise<CmsPage | null> {
  const row = await orNull(() => publicApi<CmsPage>(`/user-app/pages/${encodeURIComponent(slug)}`));
  return row?.data?.details ? row.data : null;
}

/** Admin: every page stored in the database. */
export const listAdminPages = cache(async (): Promise<CmsPage[]> => {
  const { data } = await adminApi<CmsPage[]>("/admin-app/pages");
  return (data ?? []).map((p) => ({ ...p, name: p.name ?? "", details: p.details ?? "" }));
});

/* --------------------------------- Dashboard --------------------------------- */

export type SalesPeriod = { revenue: number; orders: number; avgOrderValue: number };

export type DashboardReport = {
  summaryCards: { totalOrders: number; totalSoldAmount: number; totalProducts: number; totalCustomers: number; rangeInDays: number };
  salesOverview: { today: SalesPeriod; yesterday: SalesPeriod; last7Days: SalesPeriod; last30Days: SalesPeriod };
  topProducts: { id: string; name: string; thumbnailImage: string | null; soldCount: number; minPrice: number; maxPrice: number }[];
  recentOrders: {
    id: string; invoiceId: string; serialId: number; orderName: string; totalAmount: number;
    orderStatus: string; paymentStatus: string; createdAt: string;
  }[];
  orderStatusSummary: OrderStatusSummary;
};

export type OrderStatusSummary = { total: number; statuses: Record<OrderStatus, number> };

/** Every status present (missing ones count as 0); total falls back to the sum. */
function normalizeStatusSummary(raw: Partial<OrderStatusSummary> | null | undefined): OrderStatusSummary {
  const rawStatuses = (raw?.statuses ?? {}) as Partial<Record<OrderStatus, number>>;
  const statuses = Object.fromEntries(ORDER_STATUSES.map((s) => [s, rawStatuses[s] ?? 0])) as Record<OrderStatus, number>;
  return { total: raw?.total ?? Object.values(statuses).reduce((a, b) => a + b, 0), statuses };
}

export async function getDashboardReport(days = 30): Promise<DashboardReport> {
  const { data } = await adminApi<DashboardReport>("/admin-app/reports/dashboard", { query: { days } });
  const empty: SalesPeriod = { revenue: 0, orders: 0, avgOrderValue: 0 };
  return {
    ...data,
    salesOverview: { today: empty, yesterday: empty, last7Days: empty, last30Days: empty, ...(data?.salesOverview as Partial<DashboardReport["salesOverview"]> | undefined) },
    topProducts: data?.topProducts ?? [],
    recentOrders: data?.recentOrders ?? [],
    orderStatusSummary: normalizeStatusSummary(data?.orderStatusSummary),
  };
}

/* ------------------------------ Variant options ------------------------------ */

/** Attributes (Colour, Size, …) with their values — the source for the product form's variant pickers. */
export const listVariantOptions = cache(async (): Promise<AttributeWithValues[]> => {
  const { data } = await adminApi<
    { id: string; name: string; attributeValues: { id: string; value: string }[] }[]
  >("/admin-app/variant-attributes/all-with-values");
  return (data ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    values: (a.attributeValues ?? []).map((v) => ({ id: v.id, value: v.value })),
  }));
});

/* ------------------------------ Homepage sections ------------------------------ */

/** Live homepage sections: feature categories in serial order, each with its latest products. */
export async function listHomeSections(): Promise<HomeSection[]> {
  const { data } = await publicApi<(BackendCategory & { products: BackendProduct[] })[]>(
    "/user-app/products/feature-categories"
  );
  return (data ?? []).map((row, i) => {
    const category = mapCategory(row, i);
    return {
      category,
      label: category.homeLabel.trim() || category.name,
      serial: category.homeSerial ?? i + 1,
      products: (row.products ?? []).map(mapProduct),
    };
  });
}

/** Admin view of every category including its homepage-section settings. */
export const listAdminCategories = cache(async (): Promise<Category[]> => {
  const rows = await fetchAllPages((page, limit) =>
    adminApi<BackendCategory[]>("/admin-app/categories", { query: { page, limit, sort: "name" } })
  );
  return rows.map(mapCategory);
});
