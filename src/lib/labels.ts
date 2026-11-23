// Barcode label design shared by the server (validation, API) and the admin label designer (preview, print).
// A template describes the label size, how labels are laid out on paper and which fields are printed.

export type LabelField = "storeName" | "productName" | "variant" | "price" | "regularPrice" | "sku" | "barcode";

export type LabelTemplate = {
  /** Label size in millimetres. */
  widthMm: number;
  heightMm: number;
  /** "roll": one label per page (thermal label printers). "sheet": a grid of labels on A4 paper. */
  layout: "roll" | "sheet";
  columns: number;
  rows: number;
  /** Sheet only: page margin and gap between labels, mm. */
  marginMm: number;
  gapMm: number;
  fields: Record<LabelField, boolean>;
  /** Barcode height in mm. */
  barcodeHeightMm: number;
  /** Text size multiplier, 0.7 to 1.5. */
  fontScale: number;
  align: "center" | "left";
  /** Draw a thin outline around each label (handy on plain paper to cut along). */
  border: boolean;
};

export type LabelPreset = { id: string; name: string; template: Partial<LabelTemplate> };

export const DEFAULT_LABEL_TEMPLATE: LabelTemplate = {
  widthMm: 50,
  heightMm: 30,
  layout: "roll",
  columns: 1,
  rows: 1,
  marginMm: 0,
  gapMm: 0,
  fields: { storeName: true, productName: true, variant: true, price: true, regularPrice: true, sku: true, barcode: true },
  barcodeHeightMm: 10,
  fontScale: 1,
  align: "center",
  border: false,
};

export const LABEL_PRESETS: LabelPreset[] = [
  { id: "roll-50x30", name: "Thermal roll 50 × 30 mm", template: { widthMm: 50, heightMm: 30, layout: "roll", columns: 1, rows: 1, marginMm: 0, gapMm: 0, barcodeHeightMm: 10 } },
  { id: "roll-50x25", name: "Thermal roll 50 × 25 mm", template: { widthMm: 50, heightMm: 25, layout: "roll", columns: 1, rows: 1, marginMm: 0, gapMm: 0, barcodeHeightMm: 8 } },
  { id: "roll-38x25", name: "Thermal roll 38 × 25 mm", template: { widthMm: 38, heightMm: 25, layout: "roll", columns: 1, rows: 1, marginMm: 0, gapMm: 0, barcodeHeightMm: 8, fontScale: 0.85 } },
  { id: "roll-40x30", name: "Thermal roll 40 × 30 mm", template: { widthMm: 40, heightMm: 30, layout: "roll", columns: 1, rows: 1, marginMm: 0, gapMm: 0, barcodeHeightMm: 10, fontScale: 0.9 } },
  { id: "roll-60x40", name: "Thermal roll 60 × 40 mm", template: { widthMm: 60, heightMm: 40, layout: "roll", columns: 1, rows: 1, marginMm: 0, gapMm: 0, barcodeHeightMm: 13, fontScale: 1.15 } },
  { id: "a4-3x8", name: "A4 sheet, 3 × 8 (24 labels, 70 × 37 mm)", template: { widthMm: 70, heightMm: 37, layout: "sheet", columns: 3, rows: 8, marginMm: 0, gapMm: 0, barcodeHeightMm: 12, fontScale: 1.1 } },
  { id: "a4-4x10", name: "A4 sheet, 4 × 10 (40 labels, 48.5 × 25.4 mm)", template: { widthMm: 48.5, heightMm: 25.4, layout: "sheet", columns: 4, rows: 10, marginMm: 21.5, gapMm: 0, barcodeHeightMm: 8, fontScale: 0.85 } },
  { id: "a4-5x13", name: "A4 sheet, 5 × 13 (65 labels, 38.1 × 21.2 mm)", template: { widthMm: 38.1, heightMm: 21.2, layout: "sheet", columns: 5, rows: 13, marginMm: 10.7, gapMm: 2.5, barcodeHeightMm: 7, fontScale: 0.75 } },
];

export const LABEL_FIELDS: { key: LabelField; label: string }[] = [
  { key: "storeName", label: "Store name" },
  { key: "productName", label: "Product name" },
  { key: "variant", label: "Variant (colour, weight…)" },
  { key: "price", label: "Price" },
  { key: "regularPrice", label: "Regular price (struck through when discounted)" },
  { key: "sku", label: "SKU text" },
  { key: "barcode", label: "Barcode" },
];

const A4 = { widthMm: 210, heightMm: 297 };

const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : fallback;
};

/**
 * A complete, sane template from any input (missing or out-of-range values fall back to defaults and limits).
 * `strict` reports what does not fit instead of silently fixing it.
 */
export function normalizeLabelTemplate(raw: unknown, strict = false): { template: LabelTemplate; errors: string[] } {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_LABEL_TEMPLATE;
  const errors: string[] = [];
  const fieldsIn = o.fields && typeof o.fields === "object" ? (o.fields as Record<string, unknown>) : {};
  const fields = Object.fromEntries(
    (Object.keys(d.fields) as LabelField[]).map((k) => [k, typeof fieldsIn[k] === "boolean" ? fieldsIn[k] : d.fields[k]])
  ) as Record<LabelField, boolean>;

  const template: LabelTemplate = {
    widthMm: clampNum(o.widthMm, 15, 200, d.widthMm),
    heightMm: clampNum(o.heightMm, 10, 200, d.heightMm),
    layout: o.layout === "sheet" ? "sheet" : "roll",
    columns: Math.round(clampNum(o.columns, 1, 10, 1)),
    rows: Math.round(clampNum(o.rows, 1, 30, 1)),
    marginMm: clampNum(o.marginMm, 0, 40, d.marginMm),
    gapMm: clampNum(o.gapMm, 0, 20, d.gapMm),
    fields,
    barcodeHeightMm: clampNum(o.barcodeHeightMm, 4, 60, d.barcodeHeightMm),
    fontScale: clampNum(o.fontScale, 0.7, 1.5, d.fontScale),
    align: o.align === "left" ? "left" : "center",
    border: o.border === true,
  };
  if (template.layout === "roll") {
    template.columns = 1;
    template.rows = 1;
  } else {
    const usedW = template.marginMm * 2 + template.columns * template.widthMm + (template.columns - 1) * template.gapMm;
    const usedH = template.marginMm * 2 + template.rows * template.heightMm + (template.rows - 1) * template.gapMm;
    if (usedW > A4.widthMm + 0.5) errors.push(`The labels are ${usedW.toFixed(1)} mm wide in total; an A4 page is 210 mm.`);
    if (usedH > A4.heightMm + 0.5) errors.push(`The labels are ${usedH.toFixed(1)} mm tall in total; an A4 page is 297 mm.`);
  }
  if (template.fields.barcode && template.barcodeHeightMm > template.heightMm - 2) {
    errors.push("The barcode is taller than the label.");
  }
  if (!Object.values(template.fields).some(Boolean)) errors.push("Choose at least one field to print.");
  return { template, errors: strict ? errors : [] };
}

export const A4_PAGE = A4;
