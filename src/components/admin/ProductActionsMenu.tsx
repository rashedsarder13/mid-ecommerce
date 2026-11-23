"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Boxes, Eye, MoreVertical, Pencil, Tag, Trash2 } from "lucide-react";
import { Product } from "@/lib/types";
import { StockDialog } from "@/components/admin/StockUpdateButton";
import { useDeleteProduct } from "@/components/admin/useDeleteProduct";

const MENU_WIDTH = 176;
const itemClass =
  "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-black/80 hover:bg-cream focus:bg-cream focus:outline-none";

/**
 * Three-dot row menu: View, Update Stock, Print Labels, Edit, Delete.
 * Fixed positioning so the table's overflow container doesn't clip it.
 */
export function ProductActionsMenu({ product, backParam }: { product: Product; backParam: string }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [stockOpen, setStockOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const { remove, isPending } = useDeleteProduct(product.id, product.name);
  const open = pos !== null;

  function toggle() {
    if (open) return setPos(null);
    const rect = buttonRef.current!.getBoundingClientRect();
    const menuHeight = 172;
    const below = rect.bottom + 4;
    const top = below + menuHeight > window.innerHeight ? Math.max(8, rect.top - menuHeight - 4) : below;
    setPos({ top, left: Math.max(8, rect.right - MENU_WIDTH) });
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const close = () => setPos(null);
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        disabled={isPending}
        aria-label={`Actions for ${product.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="rounded-full p-1.5 text-black/60 hover:bg-sand hover:text-black focus-ring disabled:opacity-40"
      >
        <MoreVertical size={18} />
      </button>

      {pos && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          style={{ top: pos.top, left: pos.left, width: MENU_WIDTH }}
          className="fixed z-50 overflow-hidden rounded-xl border border-sand bg-white py-1 shadow-xl"
        >
          <Link role="menuitem" href={`/admin/products/${product.id}/view${backParam}`} className={itemClass}>
            <Eye size={15} className="text-black/50" /> View
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setPos(null);
              setStockOpen(true);
            }}
            className={itemClass}
          >
            <Boxes size={15} className="text-black/50" /> Update Stock
          </button>
          <Link role="menuitem" href={`/admin/labels?product=${product.id}`} className={itemClass}>
            <Tag size={15} className="text-black/50" /> Print Labels
          </Link>
          <Link role="menuitem" href={`/admin/products/${product.id}${backParam}`} className={itemClass}>
            <Pencil size={15} className="text-black/50" /> Edit
          </Link>
          <div className="my-1 border-t border-sand" />
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setPos(null);
              remove();
            }}
            className={`${itemClass} !text-red-600 hover:!bg-red-50 focus:!bg-red-50`}
          >
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}

      {stockOpen && <StockDialog product={product} onClose={() => setStockOpen(false)} />}
    </>
  );
}
