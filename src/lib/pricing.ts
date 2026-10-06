/**
 * Price inputs shared by the product and each variant in the admin product form.
 * `sellingPrice` is what customers pay (required). `price` is the optional regular price: left blank (or equal to
 * the selling price) there is no discount; otherwise it must be at least the selling price and the discount links the two.
 * Whichever of selling price / discount was typed last is kept, and the other is recalculated from it.
 */
export type DiscountType = "percentage" | "fixed";

export type PriceFields = {
  price: string;
  sellingPrice: string;
  discountType: DiscountType;
  discount: string;
  /** The field the admin typed last; the other one is derived from it. */
  anchor: "selling" | "discount";
};

export type PriceErrors = { price?: string; sellingPrice?: string; discount?: string };

export const DISCOUNT_TYPES: { value: DiscountType; label: string }[] = [
  { value: "percentage", label: "Percentage (%)" },
  { value: "fixed", label: "Fixed amount (BDT)" },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (value: string) => (value.trim() === "" ? NaN : Number(value));
const text = (n: number) => (Number.isFinite(n) ? String(round2(n)) : "");

function discountFor(price: number, selling: number, type: DiscountType): string {
  if (!(price > 0) || !Number.isFinite(selling) || selling > price) return "";
  return text(type === "percentage" ? ((price - selling) / price) * 100 : price - selling);
}

function sellingFor(price: number, discount: number, type: DiscountType): string {
  if (!(price > 0) || !Number.isFinite(discount)) return "";
  return text(type === "percentage" ? price * (1 - discount / 100) : price - discount);
}

export function emptyPriceFields(): PriceFields {
  return { price: "", sellingPrice: "", discountType: "percentage", discount: "", anchor: "selling" };
}

/** Fields for stored prices: `price` is the regular price (leave it undefined when there is no discount) and `sellingPrice` the price customers pay. */
export function priceFieldsFrom(price?: number, sellingPrice?: number): PriceFields {
  const fields = emptyPriceFields();
  fields.price = price ? String(price) : "";
  fields.sellingPrice = sellingPrice ? String(sellingPrice) : "";
  fields.discount = discountFor(num(fields.price), num(fields.sellingPrice), fields.discountType);
  return fields;
}

/** Applies one edit and recalculates the linked field. */
export function editPriceField<K extends Exclude<keyof PriceFields, "anchor">>(
  fields: PriceFields,
  key: K,
  value: PriceFields[K]
): PriceFields {
  const next: PriceFields = { ...fields, [key]: value };
  if (key === "sellingPrice") next.anchor = "selling";
  if (key === "discount") next.anchor = "discount";

  const price = num(next.price);
  if (!(price > 0)) {
    // Without a regular price there is nothing to discount: the selling price stands on its own.
    next.discount = "";
    return next;
  }
  if (next.anchor === "selling") {
    next.discount = next.sellingPrice.trim() === "" ? "" : discountFor(price, num(next.sellingPrice), next.discountType);
  } else if (key === "discountType") {
    // Switching the type keeps the selling price and re-expresses the same discount in the new unit.
    next.discount = discountFor(price, num(next.sellingPrice), next.discountType);
  } else {
    // A cleared discount means the selling price is the regular price; an unusable one leaves the selling price alone.
    const derived = next.discount.trim() === "" ? text(price) : sellingFor(price, num(next.discount), next.discountType);
    if (derived !== "") next.sellingPrice = derived;
  }
  return next;
}

/**
 * Field-level checks. Only the selling price is required; the regular price is optional and, when given,
 * must not be lower than the selling price (the error is reported on the selling price). A discount of 0 (or none at all) is fine.
 */
export function validatePriceFields(fields: PriceFields): PriceErrors {
  const errors: PriceErrors = {};
  const price = num(fields.price);
  const selling = num(fields.sellingPrice);
  const discount = num(fields.discount);
  const hasRegular = fields.price.trim() !== "";

  if (fields.sellingPrice.trim() === "") errors.sellingPrice = "Selling price is required.";
  else if (!(selling > 0)) errors.sellingPrice = "Selling price must be greater than 0.";
  else if (price > 0 && price < selling) errors.sellingPrice = "Selling price cannot be higher than the regular price.";

  if (hasRegular && !(price > 0)) errors.price = "Regular price must be greater than 0 (or leave it empty for no discount).";

  if (fields.discount.trim() !== "") {
    if (!(discount >= 0)) errors.discount = "Discount cannot be negative.";
    else if (fields.discountType === "percentage" && discount >= 100) errors.discount = "Discount must be below 100%.";
    else if (fields.discountType === "fixed" && price > 0 && discount >= price) errors.discount = "Discount must be less than the regular price.";
    else if (discount > 0 && !(price > 0)) errors.discount = "Enter the regular price to use a discount.";
  }

  return errors;
}

/** Live hint shown while typing, before the form is submitted. */
export function livePriceError(fields: PriceFields): string | undefined {
  const price = num(fields.price);
  const selling = num(fields.sellingPrice);
  if (price > 0 && selling > 0 && price < selling) return "Selling price cannot be higher than the regular price.";
  return undefined;
}

/**
 * The numbers to send: `sellingPrice` is what customers pay; `price` is the regular price, which falls back to
 * the selling price when left blank (equal prices mean no discount).
 */
export function priceNumbers(fields: PriceFields): { price: number; sellingPrice: number } {
  const sellingPrice = num(fields.sellingPrice);
  const regular = num(fields.price);
  return { price: regular > 0 ? regular : sellingPrice, sellingPrice };
}
