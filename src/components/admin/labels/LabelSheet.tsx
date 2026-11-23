import { canEncodeCode128, code128Svg } from "@/lib/barcode/code128";
import { formatBdt } from "@/lib/currency";
import { A4_PAGE, type LabelTemplate } from "@/lib/labels";

/** What one printed label shows. */
export type LabelContent = { sku: string; productName: string; variantName: string; price: number; salePrice: number };

/** One entry per physical label (an item with 3 copies appears 3 times). */
export function expandCopies<T extends LabelContent & { copies: number }>(items: T[]): LabelContent[] {
  return items.flatMap((i) => Array.from({ length: Math.max(0, i.copies) }, () => i));
}

/** Labels grouped into printed pages: one per page on a roll, columns × rows on an A4 sheet. */
export function paginate(labels: LabelContent[], t: LabelTemplate): LabelContent[][] {
  const perPage = t.layout === "sheet" ? t.columns * t.rows : 1;
  const pages: LabelContent[][] = [];
  for (let i = 0; i < labels.length; i += perPage) pages.push(labels.slice(i, i + perPage));
  return pages;
}

/** CSS for printing: the page size and one page per sheet/label. Values come from a normalised template. */
export function labelPrintCss(t: LabelTemplate): string {
  const size = t.layout === "sheet" ? "A4" : `${t.widthMm}mm ${t.heightMm}mm`;
  return `@page { size: ${size}; margin: 0; }
@media print {
  html, body { background: #fff !important; }
  .label-page { box-shadow: none !important; margin: 0 !important; break-after: page; page-break-after: always; }
  .label-page:last-child { break-after: auto; page-break-after: auto; }
  .label-page .label-outline { outline: none !important; }
}`;
}

function Label({ label, t, storeName }: { label: LabelContent; t: LabelTemplate; storeName: string }) {
  const f = t.fields;
  const s = t.fontScale;
  const discounted = f.regularPrice && label.price > label.salePrice;
  const barcode = f.barcode && canEncodeCode128(label.sku) ? code128Svg(label.sku, { stretch: true, quietZone: 6 }) : null;
  return (
    <div
      className={t.border ? "label-outline" : undefined}
      style={{
        width: `${t.widthMm}mm`,
        height: `${t.heightMm}mm`,
        padding: "1.2mm 1.6mm",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: t.align === "center" ? "center" : "flex-start",
        textAlign: t.align,
        overflow: "hidden",
        color: "#000",
        background: "#fff",
        fontFamily: "Arial, Helvetica, sans-serif",
        lineHeight: 1.15,
        outline: t.border ? "0.2mm dashed #9ca3af" : undefined,
        outlineOffset: "-0.2mm",
      }}
    >
      <div style={{ width: "100%", minHeight: 0 }}>
        {f.storeName && (
          <div style={{ fontSize: `${2.1 * s}mm`, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>{storeName}</div>
        )}
        {f.productName && (
          <div
            style={{
              fontSize: `${2.6 * s}mm`,
              fontWeight: 600,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {label.productName}
          </div>
        )}
        {f.variant && label.variantName && <div style={{ fontSize: `${2.2 * s}mm` }}>{label.variantName}</div>}
      </div>
      {(f.price || discounted) && (
        <div style={{ fontSize: `${3.4 * s}mm`, fontWeight: 800, whiteSpace: "nowrap" }}>
          {f.price && formatBdt(label.salePrice)}
          {discounted && (
            <span style={{ fontSize: `${2.3 * s}mm`, fontWeight: 400, textDecoration: "line-through", marginLeft: "1.2mm" }}>{formatBdt(label.price)}</span>
          )}
        </div>
      )}
      {(barcode || f.sku) && (
        <div style={{ width: "100%" }}>
          {/* The SVG is built by our own encoder from the SKU (XML-escaped), never from free HTML. */}
          {barcode && <div style={{ width: "100%", height: `${t.barcodeHeightMm}mm` }} dangerouslySetInnerHTML={{ __html: barcode }} />}
          {f.sku && <div style={{ fontSize: `${2.2 * s}mm`, fontFamily: "Consolas, Menlo, monospace", letterSpacing: "0.05em" }}>{label.sku}</div>}
        </div>
      )}
    </div>
  );
}

/** Renders labels as printable pages (exact millimetre sizes). */
export function LabelPages({ pages, template: t, storeName }: { pages: LabelContent[][]; template: LabelTemplate; storeName: string }) {
  if (t.layout === "roll") {
    return (
      <>
        {pages.map((page, i) => (
          <div key={i} className="label-page mx-auto mb-4 shadow-md print:shadow-none" style={{ width: `${t.widthMm}mm`, height: `${t.heightMm}mm`, background: "#fff" }}>
            <Label label={page[0]} t={t} storeName={storeName} />
          </div>
        ))}
      </>
    );
  }
  return (
    <>
      {pages.map((page, i) => (
        <div
          key={i}
          className="label-page mx-auto mb-6 shadow-md print:shadow-none"
          style={{
            width: `${A4_PAGE.widthMm}mm`,
            height: `${A4_PAGE.heightMm}mm`,
            padding: `${t.marginMm}mm`,
            boxSizing: "border-box",
            background: "#fff",
            display: "grid",
            gridTemplateColumns: `repeat(${t.columns}, ${t.widthMm}mm)`,
            gridAutoRows: `${t.heightMm}mm`,
            gap: `${t.gapMm}mm`,
            justifyContent: "center",
            alignContent: "start",
          }}
        >
          {page.map((label, j) => (
            <Label key={j} label={label} t={t} storeName={storeName} />
          ))}
        </div>
      ))}
    </>
  );
}

/** Base64url of a template, so an unsaved design can be printed through the URL. */
export function encodeTemplate(t: LabelTemplate): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(JSON.stringify(t))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
