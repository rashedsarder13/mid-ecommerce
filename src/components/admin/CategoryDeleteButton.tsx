"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteCategoryAction } from "@/lib/actions/categories";
import { confirmDialog } from "@/lib/store/dialog";

export function CategoryDeleteButton({ id, name }: { id: string; name: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleDelete() {
    const ok = await confirmDialog({
      title: "Delete this category?",
      message: (
        <>
          <span className="font-medium text-black/80">{name}</span> will be removed. This cannot be undone.
        </>
      ),
      confirmLabel: "Delete Category",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(id);
      if (!result.ok) {
        setError(result.error ?? "Failed to delete.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-end">
      <button
        onClick={handleDelete}
        disabled={isPending}
        className="text-red-600 hover:underline text-xs font-medium flex items-center gap-1 disabled:opacity-50"
      >
        <Trash2 size={12} /> Delete
      </button>
      {error && <span className="text-[10px] text-red-600">{error}</span>}
    </span>
  );
}
