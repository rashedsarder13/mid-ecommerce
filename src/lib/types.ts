export type VariantAttribute = {
  label: string;
  value: string;
  /** Backend ids (present on products loaded from the API). */
  attributeId?: string;
  valueId?: string;
};

/** A variant option (e.g. Colour) with its selectable values, managed under Admin → Variants. */
export type AttributeWithValues = {
  id: string;
  name: string;
  values: { id: string; value: string }[];
};

export type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  attributes: VariantAttribute[];
  image?: string;
  price?: number;
  compareAtPrice?: number;
  stock: number;
};

export type ProductSpecification = {
  label: string;
  value: string;
};

export type Product = {
  id: string;
  /** For products without options: the single backend variant orders are placed against. */
  defaultVariantId?: string;
  defaultVariantSku?: string;
  slug: string;
  name: string;
  categoryId: string;
  images: string[];
  price: number;
  compareAtPrice?: number;
  stock: number;
  description: string;
  specifications: ProductSpecification[];
  variants: ProductVariant[];
  createdAt: string;
  /** False when hidden from the storefront (admin lists only). */
  isActive?: boolean;
};

export type Category = {
  id: string;
  slug: string;
  name: string;
  image: string;
  featured: boolean;
  order: number;
  /** Homepage section settings (backend feature categories). */
  homeSection: boolean;
  homeSerial: number | null;
  /** Custom section title, stored in the category's `campaigns` field. */
  homeLabel: string;
};

export type HomeSection = {
  category: Category;
  /** Custom label, falling back to the category name. */
  label: string;
  serial: number;
  products: Product[];
};

export type HeroSlide = {
  id: string;
  image: string;
  heading: string;
  subtext: string;
  ctaLabel: string;
  ctaLink: string;
  order: number;
  visible: boolean;
};

/** Store details the backend provides (`/settings`); empty string when not set. */
export type StoreSettings = {
  logo: string;
  phone: string;
  email: string;
  address: string;
  /** Stock at or below this counts as low (inventory alerts). */
  lowStockThreshold: number;
};

export type OrderItem = {
  productId: string;
  productSlug: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  image: string;
  /** SKU of the ordered variant ("" when unknown). */
  sku?: string;
  unitPrice: number;
  quantity: number;
};

export type OrderStatus =
  | "pending"
  | "on_hold"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned"
  | "completed";

export type Order = {
  id: string;
  reference: string;
  createdAt: string;
  customer: {
    fullName: string;
    phone: string;
    /** Delivery area label, e.g. "Inside Dhaka". */
    area: string;
    address: string;
    remarks?: string;
  };
  items: OrderItem[];
  subtotal: number;
  shippingCharge: number;
  total: number;
  paymentMethod: string;
  /** Backend payment status: pending, paid, failed, refunded, partially_refunded. */
  paymentStatus: string;
  status: OrderStatus;
};


/** Admin customer list row (GET /admin-app/users/customers). */
export type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
  deliveredOrders: number;
  cancelledOrders: number;
  runningOrders: number;
  /** Total of delivered orders, BDT. */
  totalSpent: number;
};
