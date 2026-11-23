"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Loader2, Plus, Printer, Save, Search, Trash2 } from "lucide-react";
import { labelDataAction, saveLabelTemplateAction, searchInventoryAction } from "@/lib/actions/operations";
import { LABEL_FIELDS, normalizeLabelTemplate, type LabelPreset, type LabelTemplate } from "@/lib/labels";
import type { InventoryItem } from "@/lib/ops-repository";
import { formatBdt } from "@/lib/currency";
import { encodeTemplate, expandCopies, LabelPages, paginate, type LabelContent } from "@/components/admin/labels/LabelSheet";
import { ErrorText, inputClass, labelClass, primaryButton, secondaryButton } from "@/components/admin/ops/ui";

export type LabelRow = LabelContent & { copies: number; quantity: number; isInventory: boolean };

const num = (v: string, fallback: number) => (v.trim() === "" || !Number.isFinite(Number(v)) ? fallback : Number(v));

/** Design a barcode label, pick SKUs and copies, preview and print. */
export function LabelDesigner({
  initialTemplate,
  presets,
  storeName,
  initialRows,
}: {
  initialTemplate: LabelTemplate;
  presets: LabelPreset[];
  storeName: string;
  initialRows: LabelRow[];
}) {
  const [template, setTemplate] = useState(initialTemplate);
  const [rows, setRows] = useState<LabelRow[]>(initialRows);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<InventoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  const { errors } = normalizeLabelTemplate(template, true);
  const set = (patch: Partial<LabelTemplate>) => {
    setSaved(null);
    setTemplate((t) => normalizeLabelTemplate({ ...t, ...patch }).template);
  };
  const preset = presets.find((p) => Object.entries(p.template).every(([k, v]) => template[k as keyof LabelTemplate] === v))?.id ?? "custom";

  const allLabels = useMemo(() => expandCopies(rows), [rows]);
  const pages = useMemo(() => paginate(allLabels, template), [allLabels, template]);
  const sample: LabelContent = rows[0] ?? { sku: "MC01", productName: "Cloudspun Merino 8-Ply", variantName: "Ruby", price: 850, salePrice: 760 };
  const previewPages = pages.length ? pages.slice(0, template.layout === "sheet" ? 1 : 6) : [template.layout === "sheet" ? Array(template.columns * template.rows).fill(sample) : [sample]];
  const printHref = `/admin/label-sheet?${new URLSearchParams({
    items: rows.filter((r) => r.copies > 0).map((r) => `${r.sku}:${r.copies}`).join(","),
    t: encodeTemplate(template),
    print: "1",
  })}`;

  function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSearch(async () => {
      const r = await searchInventoryAction(query);
      if (!r.ok) return setError(r.error);
      setResults(r.data);
      // A scanned SKU that matches exactly is added straight away.
      const exact = r.data.find((i) => i.sku.toLowerCase() === query.trim().toLowerCase());
      if (exact) {
        add(exact);
        setQuery("");
        setResults([]);
      }
    });
  }

  function add(i: InventoryItem) {
    setRows((prev) =>
      prev.some((r) => r.sku === i.sku)
        ? prev.map((r) => (r.sku === i.sku ? { ...r, copies: r.copies + 1 } : r))
        : [...prev, { sku: i.sku, productName: i.productName, variantName: i.variantName, price: i.price, salePrice: i.salePrice, copies: 1, quantity: i.quantity, isInventory: i.isInventory }]
    );
    searchRef.current?.focus();
  }

  async function addWholeProduct(productId: string) {
    const r = await labelDataAction({ productIds: [productId] });
    if (!r.ok) return setError(r.error);
    setRows((prev) => {
      const next = [...prev];
      for (const d of r.data) if (!next.some((x) => x.sku === d.sku)) next.push({ ...d, copies: 1 });
      return next;
    });
  }

  function save() {
    setError(null);
    startSave(async () => {
      const r = await saveLabelTemplateAction(template);
      if (!r.ok) return setError(r.error);
      setSaved("Label design saved.");
    });
  }

  const total = allLabels.length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[22rem_1fr] gap-6">
      {/* ---------------- design ---------------- */}
      <div className="flex flex-col gap-4">
        <section className="surface rounded-2xl p-4 flex flex-col gap-3">
          <h2 className="font-display font-semibold">Label design</h2>
          <div>
            <label htmlFor="lbl-preset" className={labelClass}>
              Label size
            </label>
            <select
              id="lbl-preset"
              value={preset}
              onChange={(e) => {
                const p = presets.find((x) => x.id === e.target.value);
                if (p) set(p.template);
              }}
              className={inputClass}
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="custom">Custom size</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Width (mm)" value={template.widthMm} onChange={(v) => set({ widthMm: v })} step={0.5} />
            <NumberField label="Height (mm)" value={template.heightMm} onChange={(v) => set({ heightMm: v })} step={0.5} />
          </div>
          <div>
            <label htmlFor="lbl-layout" className={labelClass}>
              Paper
            </label>
            <select id="lbl-layout" value={template.layout} onChange={(e) => set({ layout: e.target.value as LabelTemplate["layout"] })} className={inputClass}>
              <option value="roll">Label roll (thermal printer, one label per page)</option>
              <option value="sheet">A4 sticker sheet</option>
            </select>
          </div>
          {template.layout === "sheet" && (
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Columns" value={template.columns} onChange={(v) => set({ columns: v })} />
              <NumberField label="Rows" value={template.rows} onChange={(v) => set({ rows: v })} />
              <NumberField label="Page margin (mm)" value={template.marginMm} onChange={(v) => set({ marginMm: v })} step={0.5} />
              <NumberField label="Gap (mm)" value={template.gapMm} onChange={(v) => set({ gapMm: v })} step={0.5} />
            </div>
          )}
          <fieldset className="flex flex-col gap-1.5">
            <legend className={labelClass}>Print on the label</legend>
            {LABEL_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={template.fields[f.key]}
                  onChange={(e) => set({ fields: { ...template.fields, [f.key]: e.target.checked } })}
                  className="size-4 accent-[var(--color-brand)]"
                />
                {f.label}
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Barcode height (mm)" value={template.barcodeHeightMm} onChange={(v) => set({ barcodeHeightMm: v })} step={0.5} />
            <div>
              <label htmlFor="lbl-font" className={labelClass}>
                Text size ({Math.round(template.fontScale * 100)}%)
              </label>
              <input id="lbl-font" type="range" min="0.7" max="1.5" step="0.05" value={template.fontScale} onChange={(e) => set({ fontScale: Number(e.target.value) })} className="w-full accent-[var(--color-brand)]" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              Align
              <select value={template.align} onChange={(e) => set({ align: e.target.value as LabelTemplate["align"] })} className="rounded-lg border border-sand bg-white px-2 py-1 text-sm">
                <option value="center">Centre</option>
                <option value="left">Left</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={template.border} onChange={(e) => set({ border: e.target.checked })} className="size-4 accent-[var(--color-brand)]" />
              Cutting outline
            </label>
          </div>
          {errors.map((e) => (
            <p key={e} className="text-xs font-medium text-amber-800">
              {e}
            </p>
          ))}
          <div className="flex items-center gap-3">
            <button type="button" onClick={save} disabled={saving || errors.length > 0} className={secondaryButton}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save as default
            </button>
            {saved && (
              <span className="text-xs text-teal-700" role="status">
                {saved}
              </span>
            )}
          </div>
        </section>
      </div>

      {/* ---------------- items + preview ---------------- */}
      <div className="flex min-w-0 flex-col gap-4">
        <section className="surface rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold">Products to label</h2>
            <span className="text-sm text-black/50">
              {total} {total === 1 ? "label" : "labels"}
              {template.layout === "sheet" && total > 0 ? ` · ${pages.length} A4 ${pages.length === 1 ? "sheet" : "sheets"}` : ""}
            </span>
          </div>
          <form onSubmit={search} className="flex gap-2">
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a product or scan a SKU"
              aria-label="Search products or SKUs"
              className={inputClass}
            />
            <button type="submit" disabled={searching || !query.trim()} className={secondaryButton}>
              {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Find
            </button>
          </form>
          {results.length > 0 && (
            <ul className="flex max-h-56 flex-col divide-y divide-sand overflow-y-auto rounded-xl border border-sand text-sm">
              {results.map((i) => (
                <li key={i.variantId} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block line-clamp-1 font-medium">
                      {i.productName}
                      {i.variantName ? ` — ${i.variantName}` : ""}
                    </span>
                    <span className="font-mono text-xs text-black/50">
                      {i.sku} · {formatBdt(i.salePrice)} · {i.isInventory ? `${i.quantity} in stock` : "not tracked"}
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => addWholeProduct(i.productId)} className="rounded-full px-2.5 py-1 text-xs text-black/60 hover:bg-cream" title="Add every variant of this product">
                      All variants
                    </button>
                    <button type="button" onClick={() => add(i)} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/20">
                      <Plus size={12} /> Add
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {rows.length === 0 ? (
            <p className="rounded-xl bg-cream/60 px-3 py-6 text-center text-sm text-black/50">
              No products yet. Search above, scan a SKU, or pick SKUs on the Inventory page and choose “Print labels”.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-sand">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-black/50 bg-cream/60">
                      <th className="py-2 px-3">Product</th>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3 text-right">Price</th>
                      <th className="py-2 px-3 text-right">Copies</th>
                      <th className="py-2 px-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.sku} className="border-t border-sand/70">
                        <td className="py-1.5 px-3">
                          <span className="line-clamp-1">{r.productName}</span>
                          {r.variantName && <span className="block text-xs text-black/50">{r.variantName}</span>}
                        </td>
                        <td className="py-1.5 px-3 font-mono text-xs">{r.sku}</td>
                        <td className="py-1.5 px-3 text-right whitespace-nowrap">{formatBdt(r.salePrice)}</td>
                        <td className="py-1.5 px-3 text-right">
                          <input
                            type="number"
                            min="0"
                            max="500"
                            value={r.copies}
                            onChange={(e) => setRows((prev) => prev.map((x) => (x.sku === r.sku ? { ...x, copies: Math.min(500, Math.max(0, Math.floor(num(e.target.value, 0)))) } : x)))}
                            aria-label={`Copies of ${r.sku}`}
                            className="w-20 rounded-lg border border-sand px-2 py-1 text-right text-sm"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-right">
                          <button type="button" onClick={() => setRows((prev) => prev.filter((x) => x.sku !== r.sku))} aria-label={`Remove ${r.sku}`} className="rounded-full p-1.5 text-black/40 hover:bg-red-50 hover:text-red-600">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.map((r) => ({ ...r, copies: r.isInventory ? Math.min(500, r.quantity) : 1 })))}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-black/60 hover:bg-cream"
                >
                  Copies = units in stock
                </button>
                <button type="button" onClick={() => setRows((prev) => prev.map((r) => ({ ...r, copies: 1 })))} className="rounded-full px-3 py-1.5 text-xs font-medium text-black/60 hover:bg-cream">
                  One of each
                </button>
                <button type="button" onClick={() => setRows([])} className="rounded-full px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">
                  Clear list
                </button>
              </div>
            </>
          )}
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex justify-end">
            {total > 0 && errors.length === 0 ? (
              <a href={printHref} target="_blank" rel="noopener" className={primaryButton}>
                <Printer size={16} /> Print {total} {total === 1 ? "label" : "labels"}
              </a>
            ) : (
              <span className={`${primaryButton} cursor-not-allowed opacity-40`} aria-disabled="true">
                <Printer size={16} /> Print labels
              </span>
            )}
          </div>
        </section>

        <section className="surface rounded-2xl p-4">
          <h2 className="mb-3 font-display font-semibold">
            Preview{" "}
            <span className="text-sm font-normal text-black/50">
              {rows.length === 0 ? "(sample product)" : template.layout === "sheet" ? "(first sheet)" : pages.length > 6 ? "(first 6 labels)" : ""}
            </span>
          </h2>
          <div className="overflow-auto rounded-xl bg-cream/70 p-4">
            {/* Real millimetre sizes, zoomed to fit the screen. */}
            <div style={{ zoom: template.layout === "sheet" ? 0.55 : 1.6 }} className={template.layout === "roll" ? "flex flex-wrap gap-3 [&>.label-page]:m-0" : ""}>
              <LabelPages pages={previewPages} template={template} storeName={storeName} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setText(String(value));
  }
  const id = `nf-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        step={step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(Number(e.target.value))) onChange(Number(e.target.value));
        }}
        onBlur={() => setText(String(value))}
        className={inputClass}
      />
    </div>
  );
}
