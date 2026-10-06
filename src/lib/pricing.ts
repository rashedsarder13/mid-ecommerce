/**
 * Price inputs shared by the product and each variant in the admin product form.
 * `price` is the original price, `sellingPrice` what customers pay; the discount links the two.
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
  if (!(price > 0) || !Number.isFinite(selling)) return "";
  return text(type === "percentage" ? ((price - selling) / price) * 100 : price - selling);
}

function sellingFor(price: number, discount: number, type: DiscountType): string {
  if (!(price > 0) || !Number.isFinite(discount)) return "";
  return text(type === "percentage" ? price * (1 - discount / 100) : price - discount);
}

export function emptyPriceFields(): PriceFields {
  return { price: "", sellingPrice: "", discountType: "percentage", discount: "", anchor: "selling" };
}

/** Fields for stored prices (original + selling); the discount is shown as a percentage by default. */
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
  if (next.anchor === "selling") {
    next.discount = next.sellingPrice.trim() === "" ? "" : discountFor(price, num(next.sellingPrice), next.discountType);
  } else if (key === "discountType") {
    // Switching the type keeps the selling price and re-expresses the same discount in the new unit.
    next.discount = discountFor(price, num(next.sellingPrice), next.discountType);
  } else {
    next.sellingPrice = next.discount.trim() === "" ? "" : sellingFor(price, num(next.discount), next.discountType);
  }
  return next;
}

/** Field-level checks. The backend needs a real discount, so the selling price must be below the price. */
export function validatePriceFields(fields: PriceFields): PriceErrors {
  const errors: PriceErrors = {};
  const price = num(fields.price);
  const selling = num(fields.sellingPrice);
  const discount = num(fields.discount);

  if (fields.price.trim() === "") errors.price = "Price is required.";
  else if (!(price > 0)) errors.price = "Price must be greater than 0.";

  if (fields.discount.trim() !== "") {
    if (!(discount > 0)) errors.discount = "Discount must be greater than 0.";
    else if (fields.discountType === "percentage" && discount >= 100) errors.discount = "Discount must be below 100%.";
    else if (fields.discountType === "fixed" && price > 0 && discount >= price) errors.discount = "Discount must be less than the price.";
  }

  if (fields.sellingPrice.trim() === "") errors.sellingPrice = "Selling price is required.";
  else if (!(selling > 0)) errors.sellingPrice = errors.discount ? undefined : "Selling price must be greater than 0.";
  else if (price > 0 && !(selling < price)) errors.sellingPrice = "Selling price must be lower than the price (a discount is required).";

  if (!errors.sellingPrice) delete errors.sellingPrice;
  return errors;
}

/** Live hint shown while typing, before the form is submitted. */
export function livePriceError(fields: PriceFields): string | undefined {
  const price = num(fields.price);
  const selling = num(fields.sellingPrice);
  if (price > 0 && selling > 0 && !(selling < price)) {
    return "Selling price must be lower than the price (a discount is required).";
  }
  return undefined;
}

export const priceNumbers = (fields: PriceFields) => ({
  price: num(fields.price),
  sellingPrice: num(fields.sellingPrice),
});
