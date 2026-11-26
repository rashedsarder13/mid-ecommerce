// OpenAPI 3.1 component schemas for the ecommerce-svc API. They describe the JSON the handlers in
// src/server/modules/*.ts return; keep them in step when a response shape changes.

export type Schema = Record<string, unknown>;

export const t = {
  str: (extra: Schema = {}): Schema => ({ type: "string", ...extra }),
  nstr: (extra: Schema = {}): Schema => ({ type: ["string", "null"], ...extra }),
  int: (extra: Schema = {}): Schema => ({ type: "integer", ...extra }),
  nint: (extra: Schema = {}): Schema => ({ type: ["integer", "null"], ...extra }),
  num: (extra: Schema = {}): Schema => ({ type: "number", ...extra }),
  nnum: (extra: Schema = {}): Schema => ({ type: ["number", "null"], ...extra }),
  bool: (extra: Schema = {}): Schema => ({ type: "boolean", ...extra }),
  uuid: (extra: Schema = {}): Schema => ({ type: "string", format: "uuid", ...extra }),
  dt: (extra: Schema = {}): Schema => ({ type: "string", format: "date-time", ...extra }),
  ndt: (extra: Schema = {}): Schema => ({ type: ["string", "null"], format: "date-time", ...extra }),
  enum: (values: readonly string[], extra: Schema = {}): Schema => ({ type: "string", enum: [...values], ...extra }),
  arr: (items: Schema, extra: Schema = {}): Schema => ({ type: "array", items, ...extra }),
  obj: (properties: Record<string, Schema>, required: string[] = Object.keys(properties), extra: Schema = {}): Schema => ({
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
    ...extra,
  }),
  ref: (name: string): Schema => ({ $ref: `#/components/schemas/${name}` }),
  nullable: (schema: Schema): Schema => ({ anyOf: [schema, { type: "null" }] }),
};

const ORDER_STATUSES = ["pending", "on_hold", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned", "completed"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "partially_refunded"];
const SHIPMENT_STATUSES = ["pending", "in_transit", "on_hold", "delivered", "partial_delivered", "returned", "cancelled", "unknown"];
const COURIERS = ["steadfast", "pathao", "redx", "manual"];
const MEDIA_PATH = { description: "Media path relative to /media, e.g. products/merino-ruby_9f3a1c2b.webp", examples: ["products/merino-ruby_9f3a1c2b.webp"] };

export const ENUMS = { ORDER_STATUSES, PAYMENT_STATUSES, SHIPMENT_STATUSES, COURIERS };

export const schemas: Record<string, Schema> = {
  Error: t.obj({ message: t.str({ examples: ["Not found."] }) }),
  Pagination: t.obj({ totalItems: t.int(), totalPages: t.int({ minimum: 1 }), currentPage: t.int({ minimum: 1 }), pageSize: t.int() }),
  TokenPair: t.obj({ accessToken: t.str({ description: "HS256 JWT, 15 minutes by default" }), refreshToken: t.str({ description: "Single use; store the new one after every refresh" }) }),

  Category: t.obj({
    id: t.int(),
    name: t.str(),
    slug: t.str(),
    image: t.nstr(MEDIA_PATH),
    headerCategory: t.bool({ description: "Shown in the header menu (at most 3)" }),
    featureCategory: t.bool({ description: "Has a home-page section" }),
    featureSerial: t.nint({ minimum: 1, maximum: 6 }),
    campaigns: t.nstr({ description: "Label of the home-page section" }),
    parentId: t.nint(),
  }),
  CategoryInput: t.obj(
    {
      name: t.str({ maxLength: 100 }),
      slug: t.str({ maxLength: 200, description: "Made URL-safe by the server" }),
      image: t.nstr(MEDIA_PATH),
      campaigns: t.nstr({ maxLength: 100 }),
      parentId: t.nint(),
    },
    []
  ),
  FeatureCategory: { allOf: [t.ref("Category"), t.obj({ products: t.arr(t.ref("Product")) })] },

  VariantAttribute: t.obj({
    attribute: t.obj({ id: t.uuid(), name: t.str({ examples: ["Colour"] }), slug: t.str() }),
    attributeValue: t.obj({ id: t.uuid(), value: t.str({ examples: ["Ruby"] }), slug: t.str() }),
  }),
  Variant: t.obj({
    id: t.uuid(),
    sku: t.str({ examples: ["MC01"] }),
    image: t.nstr(MEDIA_PATH),
    price: t.num({ description: "Regular (compare-at) price, BDT" }),
    discountType: t.enum(["fixed", "percentage"]),
    discountValue: t.num(),
    salePrice: t.num({ description: "What the customer pays, BDT (derived from price and discount)" }),
    isInventory: t.bool({ description: "false = stock is not tracked (made to order)" }),
    quantity: t.int({ description: "Units in stock (meaningful when isInventory)" }),
    variantAttributes: t.arr(t.ref("VariantAttribute")),
  }),
  Product: t.obj({
    id: t.uuid(),
    name: t.str(),
    slug: t.str(),
    categoryId: t.int(),
    thumbnailImage: t.nstr(MEDIA_PATH),
    galleryImages: t.arr(t.str(MEDIA_PATH)),
    shortDescription: t.nstr(),
    description: t.nstr({ description: "HTML from the editor; sanitize before rendering" }),
    isAttributes: t.bool({ description: "true = the product has options (colour, weight, ...)" }),
    isActive: t.bool(),
    soldCount: t.int(),
    createdAt: t.dt(),
    variants: t.arr(t.ref("Variant")),
  }),
  VariantInput: t.obj(
    {
      sku: t.str({ maxLength: 32, pattern: "^[A-Za-z0-9_-]+$" }),
      price: t.num({ minimum: 0, maximum: 10000000 }),
      discountType: t.enum(["fixed", "percentage"], { default: "fixed" }),
      discountValue: t.num({ minimum: 0, default: 0 }),
      isInventory: t.bool({ default: true }),
      quantity: t.int({ minimum: 0, maximum: 1000000, default: 0 }),
      image: t.nstr(MEDIA_PATH),
      attributes: t.arr(t.obj({ attributeId: t.uuid(), attributeValueId: t.uuid() })),
    },
    ["sku", "price"]
  ),
  ProductInput: t.obj(
    {
      name: t.str({ maxLength: 150 }),
      slug: t.str({ maxLength: 200 }),
      categoryId: t.int(),
      description: t.nstr({ maxLength: 200000 }),
      shortDescription: t.nstr({ maxLength: 500 }),
      isAttributes: t.bool({ default: false }),
      isActive: t.bool({ default: true }),
      galleryImages: t.arr(t.str(MEDIA_PATH), { maxItems: 20 }),
      thumbnailImage: t.nstr(MEDIA_PATH),
      variants: t.arr(t.ref("VariantInput"), { minItems: 1, maxItems: 100, description: "On update: the complete desired list (matched by SKU)" }),
    },
    []
  ),

  Attribute: t.obj({ id: t.uuid(), name: t.str(), slug: t.str(), attributeValues: t.arr(t.obj({ id: t.uuid(), value: t.str(), slug: t.str() })) }),
  Settings: t.obj({
    logo: t.nstr(MEDIA_PATH),
    sliders: { anyOf: [t.arr(t.obj({ image: t.str(MEDIA_PATH), url: t.str() }, ["image"])), { type: "null" }] },
    phone: t.nstr(),
    email: t.nstr({ format: "email" }),
    address: t.nstr(),
    lowStockThreshold: t.int({ description: "Stock at or below this is low (variants can override)" }),
  }),
  Page: t.obj({ id: t.uuid(), name: t.str(), slug: t.str(), details: t.str({ description: "HTML" }), updatedAt: t.dt() }),

  OrderLine: t.obj({
    id: t.uuid(),
    quantity: t.int(),
    price: t.num({ description: "Regular unit price at order time" }),
    salePrice: t.num({ description: "Charged unit price at order time" }),
    product: t.obj({ id: t.str(), name: t.str(), slug: t.str(), thumbnailImage: t.nstr(), galleryImages: t.arr(t.str()) }),
    productVariant: t.nullable(
      t.obj({
        id: t.str(),
        sku: t.nstr(),
        image: t.nstr(),
        price: t.num(),
        salePrice: t.num(),
        variantAttributes: t.arr(t.obj({ attribute: t.obj({ name: t.str() }), attributeValue: t.obj({ value: t.str() }) })),
      })
    ),
  }),
  Order: t.obj({
    id: t.uuid(),
    invoiceId: t.str({ examples: ["SUT1001"] }),
    serialId: t.int(),
    orderStatus: t.enum(ORDER_STATUSES),
    paymentStatus: t.enum(PAYMENT_STATUSES),
    paymentMethod: t.str({ examples: ["CASH"] }),
    subtotalAmount: t.num(),
    shippingCharge: t.num(),
    totalAmount: t.num(),
    orderName: t.str(),
    orderPhone: t.str(),
    orderAddress: t.str({ description: 'Address, optionally followed by "\\nNote: <delivery note>"' }),
    orderArea: t.nullable(t.enum(["INSIDE", "OUTSIDE"])),
    createdAt: t.dt(),
    updatedAt: t.dt(),
    orderProducts: t.arr(t.ref("OrderLine")),
    shipment: t.nullable(t.ref("Shipment")),
  }),
  CheckoutInput: t.obj(
    {
      orderName: t.str({ maxLength: 100 }),
      orderPhone: t.str({ pattern: "^01[3-9]\\d{8}$", examples: ["01712345678"] }),
      orderAddress: t.str({ maxLength: 1100 }),
      orderArea: t.enum(["INSIDE", "OUTSIDE"]),
      paymentMethod: t.enum(["CASH"]),
      shippingCharge: t.num({ description: "Optional; must equal the area's charge when sent" }),
      products: t.arr(
        t.obj({ productId: t.uuid(), productVariantId: t.uuid({ description: "Required for products with options" }), quantity: t.int({ minimum: 1, maximum: 99 }) }, [
          "productId",
          "quantity",
        ]),
        { minItems: 1, maxItems: 50 }
      ),
    },
    ["orderName", "orderPhone", "orderAddress", "orderArea", "products"]
  ),
  CheckoutConfig: t.obj({
    currency: t.str({ examples: ["BDT"] }),
    deliveryAreas: t.arr(t.obj({ value: t.enum(["INSIDE", "OUTSIDE"]), label: t.str(), charge: t.num() })),
    paymentMethods: t.arr(t.obj({ value: t.str(), label: t.str() })),
    phonePattern: t.str(),
    maxLines: t.int(),
    maxQuantityPerLine: t.int(),
    invoicePrefix: t.str(),
  }),
  StatusCounts: t.obj(Object.fromEntries(ORDER_STATUSES.map((s) => [s, t.int()]))),
  OrderTracking: t.obj({
    invoiceId: t.str(),
    orderStatus: t.enum(ORDER_STATUSES),
    paymentStatus: t.enum(PAYMENT_STATUSES),
    paymentMethod: t.str(),
    subtotalAmount: t.num(),
    shippingCharge: t.num(),
    totalAmount: t.num(),
    orderArea: t.nullable(t.enum(["INSIDE", "OUTSIDE"])),
    createdAt: t.dt(),
    updatedAt: t.dt(),
    items: t.arr(t.obj({ name: t.str(), slug: t.str(), image: t.nstr(), sku: t.nstr(), variantName: t.nstr(), quantity: t.int(), salePrice: t.num() })),
    shipment: t.nullable(
      t.obj({
        courier: t.enum(COURIERS),
        courierLabel: t.str(),
        trackingCode: t.nstr(),
        trackingUrl: t.nstr({ format: "uri" }),
        status: t.enum(SHIPMENT_STATUSES),
        statusLabel: t.str(),
        updatedAt: t.dt(),
        events: t.arr(t.obj({ status: t.enum(SHIPMENT_STATUSES), statusLabel: t.str(), message: t.nstr(), createdAt: t.dt() })),
      })
    ),
  }),

  Customer: t.obj({
    id: t.uuid(),
    name: t.nstr(),
    phone: t.str(),
    address: t.nstr(),
    totalDeliveredOrders: t.int(),
    totalOrderAmount: t.num(),
    totalCancelledOrders: t.int(),
    totalRunningOrders: t.int(),
  }),
  DashboardReport: t.obj({
    summaryCards: t.obj({ totalOrders: t.int(), totalSoldAmount: t.num(), totalProducts: t.int(), totalCustomers: t.int(), rangeInDays: t.int() }),
    salesOverview: t.obj(
      Object.fromEntries(["today", "yesterday", "last7Days", "last30Days"].map((k) => [k, t.obj({ revenue: t.num(), orders: t.int(), avgOrderValue: t.num() })]))
    ),
    topProducts: t.arr(t.obj({ id: t.uuid(), name: t.str(), thumbnailImage: t.nstr(), soldCount: t.int(), minPrice: t.num(), maxPrice: t.num() })),
    recentOrders: t.arr(
      t.obj({ id: t.uuid(), invoiceId: t.str(), serialId: t.int(), orderName: t.str(), totalAmount: t.num(), orderStatus: t.str(), paymentStatus: t.str(), createdAt: t.dt() })
    ),
    orderStatusSummary: t.obj({ total: t.int(), statuses: t.ref("StatusCounts") }),
  }),

  ChatConversation: t.obj({
    id: t.uuid(),
    visitorName: t.str(),
    visitorPhone: t.nstr(),
    status: t.enum(["open", "closed"]),
    lastMessageAt: t.dt(),
    lastMessagePreview: t.str(),
    lastSender: t.nullable(t.enum(["visitor", "admin", "system"])),
    unreadForAdmin: t.int(),
    createdAt: t.dt(),
    pageUrl: t.nstr(),
  }),
  ChatMessage: t.obj({ id: t.int({ description: "Also the polling cursor" }), sender: t.enum(["visitor", "admin", "system"]), body: t.str(), createdAt: t.dt() }),

  /* ---------- inventory ---------- */
  InventoryItem: t.obj({
    variantId: t.uuid(),
    sku: t.str(),
    productId: t.uuid(),
    productName: t.str(),
    productSlug: t.str(),
    productActive: t.bool(),
    categoryId: t.int(),
    categoryName: t.nstr(),
    variantName: t.str({ description: 'Option values, e.g. "Ruby"; "" for a simple product' }),
    image: t.nstr(MEDIA_PATH),
    price: t.num(),
    salePrice: t.num(),
    isInventory: t.bool(),
    quantity: t.int(),
    lowStockThreshold: t.nint({ description: "Variant override; null follows the store setting" }),
    effectiveThreshold: t.int(),
    status: t.enum(["in_stock", "low_stock", "out_of_stock", "untracked"]),
    updatedAt: t.dt(),
  }),
  InventorySummary: t.obj({
    totalSkus: t.int(),
    trackedSkus: t.int(),
    outOfStock: t.int(),
    lowStock: t.int(),
    totalUnits: t.int(),
    stockValue: t.num({ description: "Units × selling price" }),
    retailValue: t.num({ description: "Units × regular price" }),
    lowStockThreshold: t.int(),
  }),
  StockMovement: t.obj({
    id: t.int(),
    variantId: t.nullable(t.uuid()),
    productId: t.nullable(t.uuid()),
    productName: t.nstr(),
    sku: t.str(),
    change: t.int({ description: "+ in, - out" }),
    quantityBefore: t.int(),
    quantityAfter: t.int(),
    reason: t.str({ examples: ["sale", "restock"] }),
    reasonLabel: t.str(),
    reference: t.nstr({ description: "e.g. the invoice id" }),
    note: t.nstr(),
    admin: t.nullable(t.obj({ id: t.uuid(), email: t.str() })),
    createdAt: t.dt(),
  }),
  StockAdjustInput: t.obj(
    {
      reason: t.enum(["restock", "adjustment", "stock_count", "damaged", "lost", "customer_return"], { default: "adjustment" }),
      note: t.str({ maxLength: 500 }),
      reference: t.str({ maxLength: 100, description: "e.g. a supplier invoice number" }),
      items: t.arr(
        t.obj(
          {
            sku: t.str({ description: "SKU (case-insensitive), or send variantId" }),
            variantId: t.uuid(),
            mode: t.enum(["add", "remove", "set"], { default: "add" }),
            quantity: t.int({ minimum: 0, maximum: 1000000 }),
          },
          ["quantity"]
        ),
        { minItems: 1, maxItems: 200 }
      ),
    },
    ["items"]
  ),

  /* ---------- shipping ---------- */
  ShipmentEvent: t.obj({
    id: t.int(),
    status: t.enum(SHIPMENT_STATUSES),
    statusLabel: t.str(),
    courierStatus: t.nstr({ description: "The courier's own wording" }),
    message: t.nstr(),
    source: t.enum(["booking", "sync", "webhook", "admin"]),
    createdAt: t.dt(),
  }),
  Shipment: t.obj(
    {
      id: t.uuid(),
      orderId: t.uuid(),
      courier: t.enum(COURIERS),
      courierLabel: t.str(),
      consignmentId: t.nstr(),
      trackingCode: t.nstr(),
      trackingUrl: t.nstr({ format: "uri" }),
      merchantRef: t.str({ description: "Reference sent to the courier (invoice id, suffixed on re-bookings)" }),
      status: t.enum(SHIPMENT_STATUSES),
      statusLabel: t.str(),
      courierStatus: t.nstr(),
      codAmount: t.num({ description: "Cash the rider collects" }),
      deliveryFee: t.nnum(),
      weightKg: t.nnum(),
      note: t.nstr(),
      isActive: t.bool({ description: "false once cancelled on the shop side" }),
      lastSyncedAt: t.ndt(),
      lastError: t.nstr(),
      createdAt: t.dt(),
      updatedAt: t.dt(),
      order: t.obj({ invoiceId: t.str(), orderName: t.str(), orderPhone: t.str(), totalAmount: t.num(), orderStatus: t.str(), orderArea: t.nstr() }),
      events: t.arr(t.ref("ShipmentEvent")),
    },
    ["id", "orderId", "courier", "courierLabel", "merchantRef", "status", "statusLabel", "codAmount", "isActive", "createdAt", "updatedAt"]
  ),
  BookingInput: t.obj(
    {
      courier: t.enum(COURIERS),
      codAmount: t.num({ minimum: 0, description: "Default: the order total, or 0 when the order is already paid" }),
      weightKg: t.num({ minimum: 0.1, maximum: 30, default: 0.5 }),
      note: t.str({ maxLength: 500, description: "Default: the customer's delivery note" }),
      itemDescription: t.str({ maxLength: 500, description: "Default: built from the order lines" }),
      recipientName: t.str({ maxLength: 100, description: "Default: the order's name" }),
      recipientPhone: t.str({ pattern: "^01[3-9]\\d{8}$", description: "Default: the order's phone" }),
      recipientAddress: t.str({ maxLength: 500, description: "Default: the order's address without the note" }),
      options: t.obj(
        {
          deliveryType: t.str({ description: "Steadfast: home | point. Pathao: normal | on_demand" }),
          cityId: t.int({ description: "Pathao" }),
          zoneId: t.int({ description: "Pathao" }),
          areaId: t.int({ description: "Pathao area id, or RedX area id (required for RedX)" }),
          areaName: t.str({ description: "RedX area name (required for RedX)" }),
          courierName: t.str({ description: "manual" }),
          trackingCode: t.str({ description: "manual" }),
          consignmentId: t.str({ description: "manual" }),
          trackingUrl: t.str({ description: "manual" }),
        },
        [],
        { description: "Courier-specific fields (see GET /admin-app/couriers bookingFields)" }
      ),
    },
    ["courier"]
  ),
  Courier: t.obj({
    code: t.enum(COURIERS),
    label: t.str(),
    configured: t.bool(),
    missing: t.arr(t.str(), { description: "Names of missing environment variables" }),
    webhookConfigured: t.bool(),
    supportsBalance: t.bool(),
    bookingFields: t.arr(t.obj({ name: t.str(), label: t.str(), required: t.bool(), help: t.str() }, ["name", "label", "required"])),
  }),
  ShipmentStats: t.obj({
    byStatus: t.obj(Object.fromEntries(SHIPMENT_STATUSES.map((s) => [s, t.int()]))),
    open: t.int(),
    codPending: t.num({ description: "COD of live parcels still on the way" }),
    codCollected: t.num({ description: "COD of delivered live parcels" }),
  }),

  /* ---------- labels ---------- */
  LabelTemplate: t.obj({
    widthMm: t.num({ minimum: 15, maximum: 200 }),
    heightMm: t.num({ minimum: 10, maximum: 200 }),
    layout: t.enum(["roll", "sheet"], { description: "roll: one label per page (thermal printer). sheet: a grid on A4" }),
    columns: t.int({ minimum: 1, maximum: 10 }),
    rows: t.int({ minimum: 1, maximum: 30 }),
    marginMm: t.num({ minimum: 0, maximum: 40 }),
    gapMm: t.num({ minimum: 0, maximum: 20 }),
    fields: t.obj(Object.fromEntries(["storeName", "productName", "variant", "price", "regularPrice", "sku", "barcode"].map((k) => [k, t.bool()]))),
    barcodeHeightMm: t.num({ minimum: 4, maximum: 60 }),
    fontScale: t.num({ minimum: 0.7, maximum: 1.5 }),
    align: t.enum(["center", "left"]),
    border: t.bool(),
  }),
  LabelData: t.obj({
    variantId: t.uuid(),
    productId: t.uuid(),
    sku: t.str(),
    productName: t.str(),
    variantName: t.str(),
    price: t.num(),
    salePrice: t.num(),
    quantity: t.int(),
    isInventory: t.bool(),
    copies: t.int(),
    barcodeSvg: t.nstr({ description: "Code 128 of the SKU as an SVG document (bars only)" }),
  }),
};

/** What guest checkout returns: an `Order` without the admin-side courier `shipment` (a new order has none). */
const orderProperties = (schemas.Order as { properties: Record<string, Schema> }).properties;
schemas.PublicOrder = t.obj(Object.fromEntries(Object.entries(orderProperties).filter(([name]) => name !== "shipment")));
