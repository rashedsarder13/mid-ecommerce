"use server";

import { adminApi, publicApi, actionError } from "@/lib/server/api";
import { BackendOrder, joinOrderAddress, mapOrder } from "@/lib/server/mappers";
import { Order, OrderItem, OrderStatus, Product } from "@/lib/types";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";
import { DELIVERY_AREAS, DeliveryArea, areaLabel, deliveryCharge } from "@/lib/delivery";
import { getProductBySlug } from "@/lib/repository";
import { isValidBangladeshPhone } from "@/lib/validation";
import { PAYMENT_STATUSES } from "@/lib/order-status";

export type CheckoutPayload = {
  customer: {
    fullName: string;
    phone: string;
    area: DeliveryArea;
    address: string;
    remarks?: string;
  };
  items: (OrderItem & { variantId: string | null })[];
};

export type CheckoutResult = { ok: true; order: Order } | { ok: false; error: string };

const UNAVAILABLE = "Some items in your cart are no longer available. Please review your cart.";
const isStr = (v: unknown): v is string => typeof v === "string";

/** SKUs for cart lines saved without one, keyed by `lineId`; lines whose product can't be found are left out. */
export async function cartLineSkusAction(
  lines: { lineId: string; productSlug: string; variantId: string | null }[]
): Promise<Record<string, string>> {
  if (!Array.isArray(lines)) return {};
  const valid = lines.slice(0, 50).filter((l) => l && isStr(l.lineId) && isStr(l.productSlug) && l.productSlug.trim());
  const slugs = [...new Set(valid.map((l) => l.productSlug))];
  const products = new Map<string, Product | null>();
  await Promise.all(slugs.map(async (slug) => products.set(slug, await getProductBySlug(slug).catch(() => null))));
  const skus: Record<string, string> = {};
  for (const l of valid) {
    const product = products.get(l.productSlug);
    if (!product) continue;
    const sku = product.variants.length
      ? product.variants.find((v) => v.id === l.variantId)?.sku
      : product.defaultVariantSku;
    if (sku) skus[l.lineId] = sku;
  }
  return skus;
}

export async function createOrderAction(payload: CheckoutPayload): Promise<CheckoutResult> {
  const bad = (error: string): CheckoutResult => ({ ok: false, error });
  if (!payload || !Array.isArray(payload.items) || !payload.customer || typeof payload.customer !== "object") {
    return bad("Invalid order request.");
  }
  if (!payload.items.length) return bad("Your cart is empty.");
  if (payload.items.length > 50) return bad("Too many items in one order.");
  for (const i of payload.items) {
    if (
      !i ||
      !isStr(i.productId) ||
      !i.productId.trim() ||
      !isStr(i.productSlug) ||
      !i.productSlug.trim() ||
      !(i.variantId == null || isStr(i.variantId)) ||
      !Number.isInteger(i.quantity) ||
      i.quantity < 1 ||
      i.quantity > 99
    ) {
      return bad("Invalid items in your cart. Please review your cart.");
    }
  }
  const { customer } = payload;
  if (!isStr(customer.fullName) || !isStr(customer.phone) || !isStr(customer.address) || !(customer.remarks == null || isStr(customer.remarks))) {
    return bad("Missing required customer details.");
  }
  if (customer.fullName.trim().length > 100 || customer.address.trim().length > 500 || (customer.remarks?.trim().length ?? 0) > 500) {
    return bad("Some details are too long. Please shorten your name, address or remarks.");
  }
  if (!customer.fullName.trim() || !customer.phone.trim() || !DELIVERY_AREAS.some((a) => a.value === customer.area) || !customer.address.trim()) {
    return { ok: false, error: "Missing required customer details." };
  }
  if (!isValidBangladeshPhone(customer.phone)) {
    return { ok: false, error: "Enter a valid 11-digit mobile number, e.g. 01712345678." };
  }

  // Never trust client prices: re-price every line from the public catalogue.
  const slugs = [...new Set(payload.items.map((i) => i.productSlug))];
  const products = new Map<string, Product | null>();
  try {
    await Promise.all(slugs.map(async (slug) => products.set(slug, await getProductBySlug(slug))));
  } catch (err) {
    return { ok: false, error: actionError(err, "Could not verify your cart. Please try again.") };
  }
  const items: (OrderItem & { variantId: string | null })[] = [];
  const requested = new Map<string, number>();
  for (const line of payload.items) {
    const product = products.get(line.productSlug);
    if (!product || product.id !== line.productId || product.isActive === false) return bad(UNAVAILABLE);
    let unitPrice: number;
    let stock: number;
    let variantId: string | null;
    let sku: string;
    if (product.variants.length > 0) {
      const variant = product.variants.find((v) => v.id === line.variantId);
      if (!variant) return bad(UNAVAILABLE);
      variantId = variant.id;
      unitPrice = variant.price ?? product.price;
      stock = variant.stock;
      sku = variant.sku;
    } else {
      if (line.variantId && line.variantId !== product.defaultVariantId) return bad(UNAVAILABLE);
      variantId = line.variantId ?? product.defaultVariantId ?? null;
      unitPrice = product.price;
      stock = product.stock;
      sku = product.defaultVariantSku ?? "";
    }
    const key = `${product.id}:${variantId ?? ""}`;
    const total = (requested.get(key) ?? 0) + line.quantity;
    requested.set(key, total);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || stock < total) return bad(UNAVAILABLE);
    items.push({ ...line, variantId, unitPrice, sku });
  }

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const shippingCharge = deliveryCharge(customer.area);

  try {
    const { data } = await publicApi<BackendOrder>("/public/orders", {
      method: "POST",
      body: {
        orderName: customer.fullName.trim(),
        orderPhone: customer.phone.trim(),
        orderAddress: joinOrderAddress(customer.address.trim(), customer.remarks?.trim()),
        paymentMethod: "CASH",
        // The backend fixes the delivery charge by area (INSIDE 80 / OUTSIDE 120) and rejects any other amount.
        orderArea: customer.area,
        subtotalAmount: subtotal,
        shippingCharge,
        totalAmount: subtotal + shippingCharge,
        products: items.map((i) => ({
          productId: i.productId,
          ...(i.variantId ? { productVariantId: i.variantId } : {}),
          price: i.unitPrice,
          quantity: i.quantity,
        })),
      },
    });

    // The API's create response omits product names/images, so rebuild the summary from what was submitted.
    const order = mapOrder(data);
    order.items = items;
    order.customer = { ...customer, area: areaLabel(customer.area), remarks: customer.remarks?.trim() || undefined };
    revalidateStorefront(); // stock changed
    return { ok: true, order };
  } catch (err) {
    return { ok: false, error: actionError(err, "Could not place your order.") };
  }
}

export async function updatePaymentStatusAction(orderId: string, paymentStatus: string): Promise<ActionResult> {
  if (!(PAYMENT_STATUSES as readonly string[]).includes(paymentStatus)) return { ok: false, error: "Unknown payment status." };
  try {
    await adminApi(`/admin-app/orders/${encodeURIComponent(orderId)}/payment-status`, { method: "PATCH", body: { paymentStatus } });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to update payment status.") };
  }
  revalidateStorefront();
  return { ok: true };
}

export async function updateOrderStatusAction(orderId: string, status: OrderStatus): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/orders/${encodeURIComponent(orderId)}/status`, { method: "PATCH", body: { status } });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to update status.") };
  }
  revalidateStorefront();
  return { ok: true };
}
