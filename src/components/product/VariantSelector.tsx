"use client";

import { ProductVariant } from "@/lib/types";
import { SafeImage } from "@/components/ui/SafeImage";

export function VariantSelector({
  variants,
  selected,
  onSelect,
}: {
  variants: ProductVariant[];
  selected: ProductVariant | null;
  onSelect: (variant: ProductVariant) => void;
}) {
  const labels = Array.from(new Set(variants.flatMap((v) => v.attributes.map((a) => a.label))));

  return (
    <div className="flex flex-col gap-4">
      {labels.map((label) => (
        <div key={label}>
          <span className="block text-sm font-medium mb-2">{label}</span>
          <div className="flex flex-wrap gap-2">
            {variants
              .filter((v) => v.attributes.some((a) => a.label === label))
              .map((v) => {
                const attr = v.attributes.find((a) => a.label === label);
                const isSelected = selected?.id === v.id;
                const unavailable = v.stock <= 0;
                return (
                  <button
                    key={v.id}
                    onClick={() => onSelect(v)}
                    disabled={unavailable}
                    aria-pressed={isSelected}
                    className={`relative flex items-center gap-2 py-2 rounded-full text-sm border transition-colors ${
                      v.image ? "pl-1.5 pr-3.5" : "px-3.5"
                    } ${
                      isSelected
                        ? "border-brand bg-brand text-white"
                        : unavailable
                        ? "border-sand text-black/30 cursor-not-allowed line-through"
                        : "border-sand hover:border-brand"
                    }`}
                    title={unavailable ? `${attr?.value} — Out of stock` : attr?.value}
                  >
                    {v.image && (
                      <span className={`relative size-6 shrink-0 overflow-hidden rounded-full bg-cream ${unavailable ? "opacity-40" : ""}`}>
                        <SafeImage src={v.image} alt="" fill sizes="24px" className="object-cover" />
                      </span>
                    )}
                    {attr?.value}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}
