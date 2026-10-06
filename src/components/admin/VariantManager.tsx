"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import { AttributeWithValues } from "@/lib/types";
import {
  addAttributeValueAction,
  createAttributeAction,
  deleteAttributeAction,
  deleteAttributeValueAction,
  renameAttributeAction,
} from "@/lib/actions/variants";
import { ActionResult } from "@/lib/actions/products";
import { confirmDialog } from "@/lib/store/dialog";

/** Manage variant options (Colour, Size, ...) and their values; products pick from these. */
export function VariantManager({ attributes }: { attributes: AttributeWithValues[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newValues, setNewValues] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<Record<string, string>>({});

  function run(action: () => Promise<ActionResult>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Something went wrong.");
        return;
      }
      onDone?.();
      router.refresh();
    });
  }

  const inputClass = "rounded-xl border border-sand px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand";

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => createAttributeAction(newName),
            () => setNewName("")
          );
        }}
        className="surface rounded-2xl p-5 flex flex-col sm:flex-row gap-3 sm:items-end"
      >
        <div className="flex-1">
          <label htmlFor="new-attribute" className="block text-sm font-medium mb-1">
            New variant option
          </label>
          <input
            id="new-attribute"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Colour, Size, Material"
            className={`${inputClass} w-full`}
          />
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center justify-center gap-1.5 bg-brand text-white text-sm font-medium rounded-full px-5 py-2.5 hover:bg-brand-dark disabled:opacity-60"
        >
          <Plus size={16} /> Add Option
        </button>
      </form>

      {error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}

      {attributes.length === 0 ? (
        <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
          No variant options yet. Add one above (for example &quot;Colour&quot;), then add its values.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {attributes.map((attr) => (
            <div key={attr.id} className="surface rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <input
                  value={renaming[attr.id] ?? attr.name}
                  onChange={(e) => setRenaming((r) => ({ ...r, [attr.id]: e.target.value }))}
                  onBlur={() => {
                    const next = renaming[attr.id];
                    if (next !== undefined && next.trim() && next.trim() !== attr.name) {
                      run(
                        () => renameAttributeAction(attr.id, next),
                        () =>
                          setRenaming((r) => {
                            const rest = { ...r };
                            delete rest[attr.id];
                            return rest;
                          })
                      );
                    }
                  }}
                  aria-label={`Rename ${attr.name}`}
                  className="flex-1 font-display font-semibold text-lg bg-transparent rounded-lg px-2 py-1 hover:bg-cream focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                />
                <button
                  type="button"
                  disabled={isPending}
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: `Delete "${attr.name}"?`,
                      message: "This option and all its values will be removed. Products using it may be affected.",
                      confirmLabel: "Delete Option",
                      tone: "danger",
                    });
                    if (ok) run(() => deleteAttributeAction(attr.id));
                  }}
                  className="text-red-600 hover:bg-red-50 rounded-lg p-2 disabled:opacity-50"
                  aria-label={`Delete ${attr.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 min-h-8">
                {attr.values.length === 0 && <span className="text-sm text-black/40">No values yet.</span>}
                {attr.values.map((v) => (
                  <span key={v.id} className="inline-flex items-center gap-1 rounded-full bg-sand pl-3 pr-1.5 py-1 text-sm">
                    {v.value}
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => run(() => deleteAttributeValueAction(v.id))}
                      className="rounded-full p-0.5 hover:bg-white text-black/50 hover:text-red-600 disabled:opacity-50"
                      aria-label={`Remove ${v.value}`}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () => addAttributeValueAction(attr.id, newValues[attr.id] ?? ""),
                    () => setNewValues((n) => ({ ...n, [attr.id]: "" }))
                  );
                }}
                className="flex gap-2"
              >
                <input
                  value={newValues[attr.id] ?? ""}
                  onChange={(e) => setNewValues((n) => ({ ...n, [attr.id]: e.target.value }))}
                  placeholder={`Add a ${attr.name.toLowerCase()} value`}
                  className={`${inputClass} flex-1`}
                  aria-label={`New ${attr.name} value`}
                />
                <button
                  type="submit"
                  disabled={isPending}
                  className="border border-sand rounded-xl px-4 text-sm font-medium hover:bg-sand disabled:opacity-60"
                >
                  Add
                </button>
              </form>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
