import "server-only";
import { areaLabel } from "@/lib/delivery";
import { sanitizeRichHtml } from "@/lib/server/sanitize";
import { toOrderStatus } from "@/lib/order-status";
import { Category, HeroSlide, Order, OrderItem, Product, ProductVariant, StoreSettings } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Raw API payload shapes (as returned by src/server/modules/*).        */
/* Decimals arrive as numbers and timestamps as ISO-8601 strings.       */
/* ------------------------------------------------------------------ */

export type BackendCategory = {
  id: number;
  name: string;
  slug: string;
  image: string | null;
  headerCategory: boolean;
  featureCategory: boolean;
  featureSerial: number | null;
  campaigns?: string | null;
  parentId: number | null;
};

export type BackendVariant = {
  id: string;
  price: number;
  discountType: string;
  discountValue: number;
  salePrice: number;
  isInventory: boolean;
  quantity: number;
  sku: string;
  image: string | null;
  variantAttributes?: {
    attribute: { id?: string; name: string; slug?: string };
    attributeValue: { id?: string; value: string; slug?: string };
  }[];
};

export type BackendProduct = {
  id: string;
  name: string;
  slug: string;
  thumbnailImage: string | null;
  galleryImages: string[];
  shortDescription: string | null;
  description: string | null;
  categoryId: number;
  isAttributes: boolean;
  isActive: boolean;
  soldCount: number;
  createdAt: string;
  variants?: BackendVariant[];
};

export type BackendOrder = {
  id: string;
  invoiceId: string;
  orderStatus: string;
  paymentStatus?: string | null;
  paymentMethod: string | null;
  subtotalAmount: number;
  shippingCharge: number;
  totalAmount: number;
  orderAddress: string;
  orderPhone: string;
  orderName: string;
  orderArea: string | null;
  createdAt: string;
  orderProducts?: {
    quantity: number;
    price: number;
    salePrice?: number | null;
    product: { id: string; name: string; slug: string; thumbnailImage?: string | null; galleryImages?: string[] | null };
    productVariant?: {
      id: string;
      sku?: string | null;
      image?: string | null;
      price?: number | null;
      salePrice?: number | null;
      variantAttributes?: { attribute: { name: string }; attributeValue: { value: string } }[] | null;
    } | null;
  }[];
};

export type BackendSetting = {
  logo: string | null;
  sliders: { image: string; url?: string }[] | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  lowStockThreshold?: number;
};

/* ------------------------------------------------------------------ */
/* Mappers                                                              */
/* ------------------------------------------------------------------ */

// Backend variants have no stock cap when inventory tracking is off.
const UNLIMITED_STOCK = 9999;

export function mapCategory(c: BackendCategory, index = 0): Category {
  return {
    id: String(c.id),
    slug: c.slug,
    name: c.name,
    image: c.image ?? "",
    featured: c.headerCategory,
    order: index + 1,
    homeSection: !!c.featureCategory,
    homeSerial: c.featureSerial ?? null,
    homeLabel: c.campaigns ?? "",
  };
}

function variantStock(v: BackendVariant): number {
  return v.isInventory ? v.quantity : UNLIMITED_STOCK;
}

function variantName(v: BackendVariant): string {
  const values = (v.variantAttributes ?? []).map((a) => a.attributeValue.value);
  return values.length ? values.join(" / ") : v.sku;
}

function mapVariant(v: BackendVariant): ProductVariant {
  return {
    id: v.id,
    name: variantName(v),
    sku: v.sku,
    attributes: (v.variantAttributes ?? []).map((a) => ({
      label: a.attribute.name,
      value: a.attributeValue.value,
      attributeId: a.attribute.id,
      valueId: a.attributeValue.id,
    })),
    image: v.image ?? undefined,
    price: v.salePrice,
    compareAtPrice: v.price > v.salePrice ? v.price : undefined,
    stock: variantStock(v),
  };
}

export function mapProduct(p: BackendProduct): Product {
  const backendVariants = p.variants ?? [];
  const hasOptions = p.isAttributes && backendVariants.length > 0;
  const images = p.galleryImages?.length ? p.galleryImages : p.thumbnailImage ? [p.thumbnailImage] : [];

  const base = {
    id: p.id,
    slug: p.slug,
    name: p.name,
    categoryId: String(p.categoryId),
    images,
    description: sanitizeRichHtml(p.description ?? p.shortDescription),
    specifications: [],
    createdAt: p.createdAt,
    isActive: p.isActive,
  };

  if (hasOptions) {
    const variants = backendVariants.map(mapVariant);
    const cheapest = variants.reduce((min, v) => ((v.price ?? 0) < (min.price ?? 0) ? v : min), variants[0]);
    return {
      ...base,
      price: cheapest.price ?? 0,
      compareAtPrice: cheapest.compareAtPrice,
      stock: variants.reduce((sum, v) => sum + v.stock, 0),
      variants,
    };
  }

  const single = backendVariants[0];
  return {
    ...base,
    defaultVariantId: single?.id,
    defaultVariantSku: single?.sku,
    price: single?.salePrice ?? 0,
    compareAtPrice: single && single.price > single.salePrice ? single.price : undefined,
    stock: single ? variantStock(single) : 0,
    variants: [],
  };
}

const NOTE_MARKER = "\nNote: ";

/** The backend order has no remarks field, so the checkout appends the note to `orderAddress` as "<address>[
Note: <remarks>]". */
export function joinOrderAddress(address: string, remarks?: string): string {
  return remarks ? `${address}${NOTE_MARKER}${remarks}` : address;
}

export function parseOrderAddress(orderAddress: string): { address: string; remarks?: string } {
  const noteIdx = orderAddress.indexOf(NOTE_MARKER);
  if (noteIdx === -1) return { address: orderAddress };
  return { address: orderAddress.slice(0, noteIdx), remarks: orderAddress.slice(noteIdx + NOTE_MARKER.length) };
}

export function mapOrder(o: BackendOrder): Order {
  const { address, remarks } = parseOrderAddress(o.orderAddress ?? "");
  const items: OrderItem[] = (o.orderProducts ?? []).map((op) => {
    const attrs = op.productVariant?.variantAttributes ?? [];
    // The line's `price` is the regular price; the order total was charged at the selling price.
    const sellingPrice = op.salePrice ?? op.productVariant?.salePrice ?? null;
    return {
      productId: op.product.id,
      productSlug: op.product.slug,
      variantId: op.productVariant?.id ?? null,
      name: op.product.name,
      variantName: attrs.length ? attrs.map((a) => a.attributeValue.value).join(" / ") : null,
      // Variant image first, then the product's main image; still-empty ones are filled in by the repository.
      image: op.productVariant?.image || op.product.thumbnailImage || op.product.galleryImages?.[0] || "",
      sku: op.productVariant?.sku ?? "",
      unitPrice: sellingPrice ?? op.price,
      quantity: op.quantity,
    };
  });

  const status = toOrderStatus(o.orderStatus);

  return {
    id: o.id,
    reference: o.invoiceId,
    createdAt: o.createdAt,
    customer: {
      fullName: o.orderName,
      phone: o.orderPhone,
      area: areaLabel(o.orderArea),
      address,
      remarks,
    },
    items,
    subtotal: o.subtotalAmount,
    shippingCharge: o.shippingCharge,
    total: o.totalAmount,
    paymentStatus: o.paymentStatus || "pending",
    paymentMethod: !o.paymentMethod || o.paymentMethod.toUpperCase() === "CASH" ? "Cash on Delivery" : o.paymentMethod,
    status,
  };
}

export function mapHeroSlides(setting: BackendSetting | null): HeroSlide[] {
  return (setting?.sliders ?? []).map((s, i) => ({
    id: String(i),
    image: s.image,
    heading: "",
    subtext: "",
    ctaLabel: "",
    ctaLink: s.url ?? "",
    order: i + 1,
    visible: true,
  }));
}

export function mapStoreSettings(setting: BackendSetting | null): StoreSettings {
  return {
    logo: setting?.logo ?? "",
    phone: setting?.phone ?? "",
    email: setting?.email ?? "",
    address: setting?.address ?? "",
    lowStockThreshold: setting?.lowStockThreshold ?? 5,
  };
}
