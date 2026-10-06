"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteProductAction } from "@/lib/actions/products";
import { alertDialog, confirmDialog } from "@/lib/store/dialog";

/** Confirm-then-delete for a product; `remove` opens the confirmation dialog. */
export function useDeleteProduct(id: string, name: string) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  async function remove() {
    const ok = await confirmDialog({
      title: "Delete this product?",
      message: (
        <>
          <span className="font-medium text-black/80">{name}</span> and all its variants will be removed. This cannot be
          undone.
        </>
      ),
      confirmLabel: "Delete Product",
      tone: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deleteProductAction(id);
      if (!result.ok) await alertDialog({ title: "Couldn't delete the product", message: result.error ?? "Failed to delete.", tone: "danger" });
      router.refresh();
    });
  }

  return { remove, isPending };
}
