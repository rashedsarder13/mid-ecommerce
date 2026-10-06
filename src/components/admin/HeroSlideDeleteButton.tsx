"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteHeroSlideAction } from "@/lib/actions/hero-slides";
import { alertDialog, confirmDialog } from "@/lib/store/dialog";

export function HeroSlideDeleteButton({ id, heading }: { id: string; heading: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  async function handleDelete() {
    const ok = await confirmDialog({
      title: `Delete ${heading}?`,
      message: "It will be removed from the home page slider. This cannot be undone.",
      confirmLabel: "Delete Slide",
      tone: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deleteHeroSlideAction(id);
      if (!result.ok) await alertDialog({ title: "Couldn't delete the slide", message: result.error ?? "Failed to delete.", tone: "danger" });
      router.refresh();
    });
  }

  return (
    <button
      onClick={handleDelete}
      disabled={isPending}
      className="text-red-600 hover:underline text-xs font-medium flex items-center gap-1 disabled:opacity-50"
    >
      <Trash2 size={12} /> Delete
    </button>
  );
}
