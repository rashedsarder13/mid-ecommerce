"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = {
  lineId: string;
  productId: string;
  productSlug: string;
  name: string;
  variantId: string | null;
  variantName: string | null;
  /** Optional: carts saved before SKUs were tracked don't have it. */
  sku?: string | null;
  image: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
};

type CartState = {
  lines: CartLine[];
  addLine: (line: Omit<CartLine, "lineId">) => void;
  removeLine: (lineId: string) => void;
  setQuantity: (lineId: string, quantity: number) => void;
  setSkus: (skus: Record<string, string>) => void;
  clear: () => void;
};

function lineKey(productId: string, variantId: string | null) {
  return `${productId}::${variantId ?? "base"}`;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      addLine: (line) => {
        const lineId = lineKey(line.productId, line.variantId);
        const existing = get().lines.find((l) => l.lineId === lineId);
        if (existing) {
          const nextQty = Math.min(existing.quantity + line.quantity, line.maxStock);
          set({
            lines: get().lines.map((l) => (l.lineId === lineId ? { ...l, quantity: nextQty } : l)),
          });
        } else {
          set({ lines: [...get().lines, { ...line, lineId, quantity: Math.min(line.quantity, line.maxStock) }] });
        }
      },
      removeLine: (lineId) => set({ lines: get().lines.filter((l) => l.lineId !== lineId) }),
      setQuantity: (lineId, quantity) =>
        set({
          lines: get().lines.map((l) =>
            l.lineId === lineId ? { ...l, quantity: Math.max(1, Math.min(quantity, l.maxStock)) } : l
          ),
        }),
      setSkus: (skus) => set({ lines: get().lines.map((l) => (skus[l.lineId] ? { ...l, sku: skus[l.lineId] } : l)) }),
      clear: () => set({ lines: [] }),
    }),
    { name: "weavers-cart" }
  )
);

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
}
