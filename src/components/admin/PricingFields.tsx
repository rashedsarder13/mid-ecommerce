"use client";

import { FieldError } from "@/components/ui/FieldError";
import { DISCOUNT_TYPES, DiscountType, editPriceField, livePriceError, PriceErrors, PriceFields } from "@/lib/pricing";

type Props = {
  /** Prefix for input ids (e.g. "pf" → pf-selling, pf-price, pf-discount-type, pf-discount). */
  idPrefix: string;
  value: PriceFields;
  onChange: (next: PriceFields) => void;
  errors?: PriceErrors;
  /** Disabled fields show empty (their values are not used). */
  disabled?: boolean;
  compact?: boolean;
};

/** Selling Price → Regular Price (optional) → Discount Type → Discount, with selling price and discount kept in sync. */
export function PricingFields({ idPrefix, value, onChange, errors = {}, disabled = false, compact = false }: Props) {
  const input = compact
    ? "w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
    : "w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";
  const label = compact ? "block text-xs font-medium text-black/60 mb-1" : "block text-sm font-medium mb-1";
  const state = "disabled:bg-cream disabled:text-black/40 disabled:cursor-not-allowed";
  const border = (error?: string) => (error ? "border-red-400" : "border-sand");

  const sellingError = errors.sellingPrice ?? (disabled ? undefined : livePriceError(value));
  const isPercent = value.discountType === "percentage";
  // A discount only exists relative to a regular price.
  const noRegular = !(Number(value.price) > 0);
  const discountOff = disabled || noRegular;
  const shown = (v: string) => (disabled ? "" : v);
  const edit = <K extends "price" | "sellingPrice" | "discount">(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement>) => onChange(editPriceField(value, key, e.target.value));

  return (
    <div className={`grid grid-cols-2 lg:grid-cols-4 ${compact ? "gap-2" : "gap-4"}`}>
      <div>
        <label htmlFor={`${idPrefix}-selling`} className={label}>
          Selling Price (BDT) {!disabled && "*"}
        </label>
        <input
          id={`${idPrefix}-selling`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder="e.g. 950"
          value={shown(value.sellingPrice)}
          onChange={edit("sellingPrice")}
          disabled={disabled}
          aria-invalid={!!sellingError}
          className={`${input} ${border(sellingError)} ${state}`}
        />
        <FieldError message={sellingError} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-price`} className={label}>
          Regular Price (BDT)
        </label>
        <input
          id={`${idPrefix}-price`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder="Optional, e.g. 1200"
          value={shown(value.price)}
          onChange={edit("price")}
          disabled={disabled}
          aria-invalid={!!errors.price}
          className={`${input} ${border(errors.price)} ${state}`}
        />
        <FieldError message={errors.price} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-discount-type`} className={label}>
          Discount Type
        </label>
        <select
          id={`${idPrefix}-discount-type`}
          value={value.discountType}
          onChange={(e) => onChange(editPriceField(value, "discountType", e.target.value as DiscountType))}
          disabled={discountOff}
          className={`${input} border-sand bg-white ${state}`}
        >
          {DISCOUNT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-discount`} className={label}>
          Discount {isPercent ? "(%)" : "(BDT)"}
        </label>
        <div className="relative">
          <input
            id={`${idPrefix}-discount`}
            type="number"
            min="0"
            max={isPercent ? "99.99" : undefined}
            inputMode="decimal"
            placeholder={noRegular ? "Regular price first" : isPercent ? "e.g. 20" : "e.g. 250"}
            value={shown(value.discount)}
            onChange={edit("discount")}
            disabled={discountOff}
            aria-invalid={!!errors.discount}
            className={`${input} pr-9 ${border(errors.discount)} ${state}`}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-black/40">
            {isPercent ? "%" : "৳"}
          </span>
        </div>
        <FieldError message={errors.discount} />
      </div>
    </div>
  );
}
