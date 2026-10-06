import { Tag } from "lucide-react";

/** Small "SKU 1A2B" line for admin product and order lines; renders nothing without a SKU. */
export function SkuText({ sku, className = "" }: { sku?: string | null; className?: string }) {
  if (!sku) return null;
  return <span className={`block font-mono text-[11px] text-black/45 ${className}`}>SKU {sku}</span>;
}

/** Storefront SKU label (tag-style pill); renders nothing without a SKU. */
export function SkuLabel({ sku, size = "sm", className = "" }: { sku?: string | null; size?: "sm" | "md"; className?: string }) {
  if (!sku) return null;
  const sizing = size === "md" ? "gap-1.5 px-2.5 py-1 text-xs" : "gap-1 px-2 py-0.5 text-[11px]";
  return (
    <span
      className={`inline-flex w-fit items-center rounded-md bg-cream font-medium text-black/65 ring-1 ring-inset ring-sand ${sizing} ${className}`}
    >
      <Tag size={size === "md" ? 12 : 10} className="text-brand" aria-hidden="true" />
      <span className="text-black/45">SKU</span>
      <span className="font-mono font-semibold tracking-wide text-black/80">{sku}</span>
    </span>
  );
}
