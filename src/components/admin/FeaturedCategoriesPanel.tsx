"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Category } from "@/lib/types";
import { setFeaturedCategoriesAction } from "@/lib/actions/categories";

export function FeaturedCategoriesPanel({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(categories.filter((c) => c.featured).map((c) => c.id));
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev));
  }

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const result = await setFeaturedCategoriesAction(selected);
      setMessage(result.ok ? "Featured categories updated." : result.error ?? "Failed to update.");
      router.refresh();
    });
  }

  return (
    <div className="surface rounded-2xl p-5 flex flex-col gap-3">
      <h2 className="font-display font-semibold text-lg">Featured Navigation Categories</h2>
      <p className="text-xs text-black/50">Choose exactly up to three categories to feature in the main navigation.</p>
      {categories.length === 0 && <p className="text-sm text-black/50">Add a category first to choose featured ones.</p>}
      <div className="flex flex-col gap-2">
        {categories.map((c) => (
          <label key={c.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(c.id)}
              onChange={() => toggle(c.id)}
              disabled={!selected.includes(c.id) && selected.length >= 3}
              className="accent-brand h-4 w-4"
            />
            {c.name}
          </label>
        ))}
      </div>
      {message && <p className="text-sm text-brand">{message}</p>}
      <button
        onClick={handleSave}
        disabled={isPending}
        className="self-start bg-brand text-white text-sm font-medium rounded-full px-5 py-2 hover:bg-brand-dark disabled:opacity-60"
      >
        {isPending ? "Saving..." : "Save Featured Categories"}
      </button>
    </div>
  );
}
