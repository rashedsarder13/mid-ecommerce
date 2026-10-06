"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Category } from "@/lib/types";
import { saveHomeSectionsAction } from "@/lib/actions/home-sections";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

const MAX_SECTIONS = 6; // backend limit for feature categories

type Row = { key: number; categoryId: string; serial: string; label: string };

let rowKey = 0;

/** Choose which categories appear as sections on the homepage, in which order, and what each is called. */
export function HomeSectionsForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const initial = useMemo(
    () =>
      categories
        .filter((c) => c.homeSection)
        .sort((a, b) => (a.homeSerial ?? 99) - (b.homeSerial ?? 99))
        .map((c) => ({ categoryId: c.id, label: c.homeLabel })),
    [categories]
  );
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((r, i) => ({ key: rowKey++, categoryId: r.categoryId, serial: String(i + 1), label: r.label }))
  );

  const options = categories.map((c) => ({ value: c.id, label: c.name }));
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  function update(key: number, patch: Partial<Row>) {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setSaved(false);
    const used = new Set(rows.map((r) => Number(r.serial)));
    let serial = 1;
    while (used.has(serial)) serial++;
    setRows((rs) => [...rs, { key: rowKey++, categoryId: "", serial: String(serial), label: "" }]);
  }

  function removeRow(key: number) {
    setSaved(false);
    setRows((rs) => rs.filter((r) => r.key !== key));
  }

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveHomeSectionsAction(
        rows.map((r) => ({ categoryId: r.categoryId, serial: Number(r.serial), label: r.label })),
        initial.map((r) => r.categoryId)
      );
      if (!result.ok) {
        setError(result.error ?? "Failed to save sections.");
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  const inputClass =
    "w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";

  return (
    <div className="flex flex-col gap-4 max-w-4xl">
      {rows.length === 0 ? (
        <div className="surface rounded-2xl p-8 text-center text-sm text-black/50">
          No homepage sections yet. Add a section to show a category&apos;s products on the home page.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((row) => (
            <div key={row.key} className="surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-[5rem_1fr_1fr_auto] gap-3 items-end">
              <div>
                <label className="block text-xs font-medium mb-1 text-black/60">Serial</label>
                <input
                  type="number"
                  min={1}
                  max={MAX_SECTIONS}
                  value={row.serial}
                  onChange={(e) => update(row.key, { serial: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-black/60">Category</label>
                <SearchableSelect
                  options={options.filter((o) => o.value === row.categoryId || !rows.some((r) => r.categoryId === o.value))}
                  value={row.categoryId}
                  onChange={(categoryId) => update(row.key, { categoryId })}
                  placeholder="Choose a category"
                  searchPlaceholder="Search categories"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-black/60">Section label</label>
                <input
                  value={row.label}
                  onChange={(e) => update(row.key, { label: e.target.value })}
                  placeholder={nameOf(row.categoryId) || "Defaults to the category name"}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                className="text-red-600 hover:bg-red-50 rounded-lg p-2.5 justify-self-end"
                aria-label="Remove section"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={addRow}
        disabled={rows.length >= MAX_SECTIONS}
        className="self-start flex items-center gap-1.5 text-brand text-sm font-medium disabled:opacity-40"
      >
        <Plus size={14} /> Add Section {rows.length >= MAX_SECTIONS && `(maximum ${MAX_SECTIONS})`}
      </button>

      {error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
      {saved && <p className="text-sm font-medium text-green-700">Homepage sections saved.</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={isPending}
        className="self-start bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
      >
        {isPending ? "Saving..." : "Save Sections"}
      </button>
    </div>
  );
}
