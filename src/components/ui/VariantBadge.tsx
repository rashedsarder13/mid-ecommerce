const STYLES = [
  "bg-brand/10 text-brand ring-brand/25",
  "bg-gold/25 text-brand-dark ring-gold/50",
  "bg-emerald-100 text-emerald-800 ring-emerald-300/60",
];

/** Colourful pill(s) for a cart / order line's selected options, e.g. "Ruby / XL" becomes two pills. */
export function VariantBadge({ label, className = "" }: { label: string; className?: string }) {
  const parts = label.split(" / ").filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <span className={`inline-flex flex-wrap gap-1.5 ${className}`}>
      {parts.map((part, i) => (
        <span
          key={`${part}-${i}`}
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STYLES[i % STYLES.length]}`}
        >
          {part}
        </span>
      ))}
    </span>
  );
}
