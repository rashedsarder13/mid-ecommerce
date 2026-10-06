import { Order } from "@/lib/types";

/**
 * The backend has no public "get order" endpoint (order lookup is admin-only), so the
 * confirmation page shows the order the checkout just placed, kept in sessionStorage.
 */
const KEY = "weavers:last-order";

export function saveLastOrder(order: Order) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(order));
  } catch {
    /* storage unavailable — the confirmation page falls back to a basic message */
  }
}

export function readLastOrder(id: string): Order | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const order = JSON.parse(raw) as Order;
    return order.id === id ? order : null;
  } catch {
    return null;
  }
}
