// Documentation of every route, keyed by "METHOD /pattern" exactly as declared in src/server/modules/*.ts.
// src/server/openapi/spec.ts walks the live route table and looks each route up here, so a route can never be
// left out of the OpenAPI document: an undocumented one still appears (flagged `x-undocumented`).
import { ENUMS, t, type Schema } from "@/server/openapi/schemas";

export type Param = { name: string; schema: Schema; description?: string; required?: boolean };

export type OperationDoc = {
  tag: string;
  summary: string;
  description?: string;
  query?: Param[];
  body?: Schema;
  /** multipart/form-data body instead of JSON. */
  multipart?: Schema;
  /** Schema of the envelope's `data`; omit for "no data" (message only). */
  data?: Schema;
  paginated?: boolean;
  /** Success status, default 200. */
  status?: number;
  /** Extra error statuses this route can return (400/401/404/500 are added automatically where they apply). */
  errors?: number[];
  /** Descriptions of path parameters. */
  params?: Record<string, string>;
};

const { ref, arr, obj, str, int, num, bool, uuid, nullable } = t;

const paging = (sorts: string[], defaultSort: string, searchHelp?: string): Param[] => [
  { name: "page", schema: int({ minimum: 1, default: 1 }) },
  { name: "limit", schema: int({ minimum: 1, maximum: 100, default: 10 }) },
  ...(sorts.length ? [{ name: "sort", schema: t.enum(sorts, { default: defaultSort }) }] : []),
  ...(searchHelp ? [{ name: "search", schema: str({ maxLength: 100 }), description: searchHelp }] : []),
];
const filter = (help: string): Param => ({ name: "filter", schema: str(), description: `URL-encoded JSON object: ${help}` });
const dateRange: Param[] = [
  { name: "startDate", schema: str({ format: "date" }), description: "YYYY-MM-DD, inclusive Asia/Dhaka day" },
  { name: "endDate", schema: str({ format: "date" }), description: "YYYY-MM-DD, inclusive Asia/Dhaka day" },
];
const PRODUCT_SORTS = ["-createdAt", "createdAt", "name", "-name", "minPrice", "-maxPrice", "-soldCount"];
const productListQuery = (admin: boolean): Param[] => [
  ...paging(PRODUCT_SORTS, "-createdAt", "Matches name and description"),
  { name: "categoryId", schema: int() },
  filter(admin ? '{ "isActive"?: boolean, "isAttributes"?: boolean }' : '{ "isAttributes"?: boolean }'),
];

export const OPERATIONS: Record<string, OperationDoc> = {
  /* ---------------- Auth ---------------- */
  "POST /public/auth/login": {
    tag: "Auth",
    summary: "Sign in (admin)",
    description: "Returns an access token (Bearer, 15 min) and a single-use refresh token (30 days).",
    body: obj({ email: str({ format: "email" }), password: str() }),
    data: ref("TokenPair"),
    errors: [429],
  },
  "POST /public/auth/refresh": {
    tag: "Auth",
    summary: "Exchange a refresh token for a new pair",
    description: "Refresh tokens rotate: store the new one. Re-using a token rotated over 60 s ago revokes every session of that admin.",
    body: obj({ refreshToken: str() }),
    data: ref("TokenPair"),
  },
  "POST /public/auth/logout": { tag: "Auth", summary: "Revoke a refresh token", body: obj({ refreshToken: str() }) },
  "PATCH /admin-app/auth/change-password": {
    tag: "Auth",
    summary: "Change the signed-in admin's password",
    description: "Revokes all refresh tokens of the admin.",
    body: obj({ oldPassword: str(), newPassword: str({ minLength: 8, maxLength: 256 }) }),
  },

  /* ---------------- Storefront catalogue ---------------- */
  "GET /user-app/categories": { tag: "Storefront", summary: "List categories", query: paging(["name", "-name", "createdAt", "-createdAt"], "name"), data: arr(ref("Category")), paginated: true },
  "GET /user-app/categories/header": { tag: "Storefront", summary: "Header menu categories (in menu order)", data: arr(ref("Category")) },
  "GET /user-app/products": { tag: "Storefront", summary: "List active products", query: productListQuery(false), data: arr(ref("Product")), paginated: true },
  "GET /user-app/products/feature-categories": {
    tag: "Storefront",
    summary: "Home-page sections",
    description: "Each feature category with its 8 newest active products (sub-categories included).",
    data: arr(ref("FeatureCategory")),
  },
  "GET /user-app/products/category/:categorySlug": {
    tag: "Storefront",
    summary: "Active products of a category (and its sub-categories)",
    description: "An unknown slug returns an empty list.",
    query: productListQuery(false),
    data: arr(ref("Product")),
    paginated: true,
  },
  "GET /user-app/products/similar/:productId": { tag: "Storefront", summary: "Up to 8 products of the same category", data: arr(ref("Product")) },
  "GET /user-app/products/:slug": { tag: "Storefront", summary: "One active product by slug", data: ref("Product") },
  "GET /user-app/settings": { tag: "Storefront", summary: "Store settings (logo, contact, hero slides)", data: nullable(ref("Settings")) },
  "GET /user-app/pages/:slug": {
    tag: "Storefront",
    summary: "A content page",
    description: "Slugs used by the shop: shipping-policy, returns-policy, privacy-policy, terms-of-service.",
    data: ref("Page"),
  },
  "GET /user-app/checkout/config": {
    tag: "Checkout",
    summary: "Checkout configuration",
    description: "Delivery areas with their charges, payment methods and limits. Apps should read charges from here instead of hard-coding them.",
    data: ref("CheckoutConfig"),
  },
  "POST /public/orders": {
    tag: "Checkout",
    summary: "Place an order (guest checkout, cash on delivery)",
    description:
      "The server prices the order from the database (client prices are ignored), checks and takes stock and records the customer by phone, all in one transaction.",
    body: ref("CheckoutInput"),
    data: ref("PublicOrder"),
    status: 201,
    errors: [409],
  },
  "GET /public/users/phone/:phone": {
    tag: "Checkout",
    summary: "Saved name and address for a phone (checkout prefill)",
    description: "Rate limited to 20 lookups per 10 minutes per IP.",
    data: obj({ name: t.nstr(), address: t.nstr() }),
    errors: [429],
    params: { phone: "11-digit Bangladeshi mobile number, e.g. 01712345678" },
  },
  "GET /public/orders/track": {
    tag: "Checkout",
    summary: "Track an order",
    description: "Order status, items and courier tracking for an invoice id + the phone used at checkout. Rate limited (30 per 10 minutes per IP).",
    query: [
      { name: "invoiceId", schema: str({ examples: ["SUT1001"] }), required: true },
      { name: "phone", schema: str({ examples: ["01712345678"] }), required: true },
    ],
    data: ref("OrderTracking"),
    errors: [429],
  },

  /* ---------------- Admin: categories ---------------- */
  "GET /admin-app/categories": { tag: "Categories", summary: "List categories", query: paging(["name", "-name", "createdAt", "-createdAt"], "name"), data: arr(ref("Category")), paginated: true },
  "GET /admin-app/categories/:id": { tag: "Categories", summary: "Get a category", data: ref("Category") },
  "POST /admin-app/categories": { tag: "Categories", summary: "Create a category", body: { allOf: [ref("CategoryInput")], required: ["name", "slug"] }, data: ref("Category"), status: 201, errors: [409] },
  "PATCH /admin-app/categories/:id": { tag: "Categories", summary: "Update a category", body: ref("CategoryInput"), data: ref("Category"), errors: [409] },
  "DELETE /admin-app/categories/:id": { tag: "Categories", summary: "Delete a category", description: "409 while products use it; sub-categories become top level.", errors: [409] },
  "PUT /admin-app/categories/header": {
    tag: "Categories",
    summary: "Set the header menu categories",
    body: obj({ categoryIds: arr(int(), { maxItems: 3, description: "Array order is the menu order" }) }),
    data: arr(ref("Category")),
  },
  "PUT /admin-app/categories/feature": {
    tag: "Categories",
    summary: "Set the home-page section categories",
    body: obj({ categories: arr(obj({ categoryId: int(), serial: int({ minimum: 1, maximum: 6 }) }), { maxItems: 6 }) }),
    data: arr(ref("Category")),
  },

  /* ---------------- Admin: products ---------------- */
  "GET /admin-app/products": { tag: "Products", summary: "List products", query: productListQuery(true), data: arr(ref("Product")), paginated: true },
  "GET /admin-app/products/:id": { tag: "Products", summary: "Get a product", data: ref("Product") },
  "POST /admin-app/products": {
    tag: "Products",
    summary: "Create a product",
    body: { allOf: [ref("ProductInput")], required: ["name", "slug", "categoryId", "variants"] },
    data: ref("Product"),
    status: 201,
    errors: [409],
  },
  "PATCH /admin-app/products/:id": {
    tag: "Products",
    summary: "Update a product",
    description: "Partial. `variants`, when sent, is the complete list: matching SKUs are updated, new ones added, missing ones removed. Stock changes are recorded in the stock history.",
    body: ref("ProductInput"),
    data: ref("Product"),
    errors: [409],
  },
  "DELETE /admin-app/products/:id": { tag: "Products", summary: "Delete a product", description: "Past orders keep their own snapshot of what was bought." },

  /* ---------------- Admin: variant options ---------------- */
  "GET /admin-app/variant-attributes/all-with-values": { tag: "Variant options", summary: "All options with their values", data: arr(ref("Attribute")) },
  "POST /admin-app/attributes": { tag: "Variant options", summary: "Create an option (e.g. Colour)", body: obj({ name: str({ maxLength: 100 }) }), data: ref("Attribute"), status: 201, errors: [409] },
  "PATCH /admin-app/attributes/:id": { tag: "Variant options", summary: "Rename an option", body: obj({ name: str({ maxLength: 100 }) }), data: ref("Attribute"), errors: [409] },
  "DELETE /admin-app/attributes/:id": { tag: "Variant options", summary: "Delete an option and its values", errors: [409] },
  "POST /admin-app/attribute-values": {
    tag: "Variant options",
    summary: "Add a value to an option",
    body: obj({ attributeId: uuid(), value: str({ maxLength: 100 }) }),
    data: obj({ id: uuid(), value: str(), slug: str(), attributeId: uuid() }),
    status: 201,
    errors: [409],
  },
  "DELETE /admin-app/attribute-values/:id": { tag: "Variant options", summary: "Delete an option value", errors: [409] },

  /* ---------------- Admin: inventory ---------------- */
  "GET /admin-app/inventory": {
    tag: "Inventory",
    summary: "Stock per SKU",
    description: "One row per variant with its stock status. `status=attention` lists low and out-of-stock SKUs together.",
    query: [
      ...paging(["name", "-name", "sku", "quantity", "-quantity", "-updatedAt"], "name", "SKU or product name"),
      { name: "status", schema: t.enum(["all", "in_stock", "low_stock", "out_of_stock", "untracked", "attention"]) },
      { name: "categoryId", schema: int() },
      filter('{ "status"?: string, "categoryId"?: number, "isActive"?: boolean }'),
    ],
    data: arr(ref("InventoryItem")),
    paginated: true,
  },
  "GET /admin-app/inventory/summary": { tag: "Inventory", summary: "Stock totals and value", data: ref("InventorySummary") },
  "GET /admin-app/inventory/reasons": {
    tag: "Inventory",
    summary: "Stock movement reasons",
    description: "`manual: true` reasons can be used with POST /admin-app/inventory/adjust; the others are recorded by the system.",
    data: arr(obj({ value: str(), label: str(), manual: bool() })),
  },
  "GET /admin-app/inventory/movements": {
    tag: "Inventory",
    summary: "Stock history",
    description: "Every change of stock, newest first: sales, cancellations/returns, product edits and manual adjustments.",
    query: [
      ...paging([], "", "SKU, product name or reference"),
      { name: "sku", schema: str() },
      { name: "variantId", schema: uuid() },
      { name: "reason", schema: str() },
      { name: "direction", schema: t.enum(["in", "out"]) },
      ...dateRange,
    ],
    data: arr(ref("StockMovement")),
    paginated: true,
  },
  "GET /admin-app/inventory/sku/:sku": { tag: "Inventory", summary: "Look up a SKU (barcode scan)", data: ref("InventoryItem"), params: { sku: "SKU, case-insensitive" } },
  "POST /admin-app/inventory/adjust": {
    tag: "Inventory",
    summary: "Adjust stock",
    description: "Add, remove or set stock for up to 200 SKUs in one transaction, with a reason. Each change is recorded in the stock history with the admin who made it.",
    body: ref("StockAdjustInput"),
    data: arr(ref("InventoryItem")),
  },
  "PATCH /admin-app/inventory/:variantId": {
    tag: "Inventory",
    summary: "Set a SKU's low-stock threshold",
    body: obj({ lowStockThreshold: t.nint({ minimum: 0, maximum: 100000, description: "null follows the store setting" }) }),
    data: ref("InventoryItem"),
  },

  /* ---------------- Admin: labels ---------------- */
  "GET /admin-app/labels/template": {
    tag: "Labels",
    summary: "Saved label design, defaults and presets",
    data: obj({ template: ref("LabelTemplate"), defaults: ref("LabelTemplate"), presets: arr(obj({ id: str(), name: str(), template: obj({}, []) })), storeName: str() }),
  },
  "PUT /admin-app/labels/template": { tag: "Labels", summary: "Save the label design", body: ref("LabelTemplate"), data: ref("LabelTemplate") },
  "POST /admin-app/labels/data": {
    tag: "Labels",
    summary: "Label data for SKUs or products",
    description: "Prices, names and a Code 128 barcode SVG per SKU. Copies default to 1; `copiesFromStock` prints one per unit in stock.",
    body: obj(
      {
        items: arr(obj({ sku: str(), variantId: uuid(), copies: int({ minimum: 0, maximum: 500 }) }, [])),
        productIds: arr(uuid(), { description: "Every variant of these products" }),
        copiesFromStock: bool(),
      },
      []
    ),
    data: arr(ref("LabelData")),
  },

  /* ---------------- Admin: settings & pages ---------------- */
  "GET /admin-app/settings": { tag: "Settings", summary: "Store settings", data: nullable(ref("Settings")) },
  "PATCH /admin-app/settings": {
    tag: "Settings",
    summary: "Update store settings",
    description: 'Partial; "" or null clears a text field.',
    body: obj(
      {
        logo: t.nstr(),
        phone: t.nstr({ maxLength: 50 }),
        email: t.nstr({ maxLength: 254 }),
        address: t.nstr({ maxLength: 500 }),
        sliders: { anyOf: [arr(obj({ image: str(), url: str() }, ["image"]), { maxItems: 20 }), { type: "null" }] },
        lowStockThreshold: int({ minimum: 0, maximum: 100000 }),
      },
      []
    ),
    data: ref("Settings"),
  },
  "GET /admin-app/pages": { tag: "Settings", summary: "List content pages", data: arr(ref("Page")) },
  "POST /admin-app/pages": {
    tag: "Settings",
    summary: "Create or update a content page (upsert by slug)",
    body: obj({ name: str({ maxLength: 150 }), slug: str(), details: str({ maxLength: 500000 }) }, ["name"]),
    data: ref("Page"),
    status: 201,
  },
  "DELETE /admin-app/pages/:id": { tag: "Settings", summary: "Delete a content page" },
  "POST /admin-app/media": {
    tag: "Settings",
    summary: "Upload an image",
    description: "PNG, JPEG, WebP, GIF or AVIF up to 4 MB; the part's type must match the file. Store the returned `path` on your records.",
    query: [
      { name: "folder_name", schema: t.enum(["categories", "brands", "products", "slides", "settings"]), required: true },
      { name: "previous_path", schema: str(), description: "A media path to delete once the upload succeeds" },
    ],
    multipart: obj({ file: str({ format: "binary" }) }),
    data: obj({ path: str(), url: str() }),
    status: 201,
    errors: [413],
  },

  /* ---------------- Admin: orders ---------------- */
  "GET /admin-app/orders": {
    tag: "Orders",
    summary: "List orders",
    query: [
      ...paging(["-createdAt", "createdAt", "-totalAmount", "totalAmount"], "-createdAt", "Invoice id, phone or name"),
      ...dateRange,
      filter(`{ "status"?: ${ENUMS.ORDER_STATUSES.join("|")}, "paymentStatus"?: ${ENUMS.PAYMENT_STATUSES.join("|")} }`),
    ],
    data: arr(ref("Order")),
    paginated: true,
  },
  "GET /admin-app/orders/summary": { tag: "Orders", summary: "Order counts by status", query: dateRange, data: obj({ total: int(), statuses: ref("StatusCounts") }) },
  "GET /admin-app/orders/:id": { tag: "Orders", summary: "Get an order", data: ref("Order") },
  "PATCH /admin-app/orders/:id/status": {
    tag: "Orders",
    summary: "Change an order's status",
    description: "Moving into cancelled/returned puts the stock back; moving out takes it again (recorded in the stock history).",
    body: obj({ status: t.enum(ENUMS.ORDER_STATUSES) }),
    data: ref("Order"),
  },
  "PATCH /admin-app/orders/:id/payment-status": { tag: "Orders", summary: "Change an order's payment status", body: obj({ paymentStatus: t.enum(ENUMS.PAYMENT_STATUSES) }), data: ref("Order") },
  "GET /admin-app/users/customers": {
    tag: "Orders",
    summary: "Customers with order totals",
    query: paging([], "", "Name or phone"),
    data: arr(ref("Customer")),
    paginated: true,
  },
  "GET /admin-app/reports/dashboard": {
    tag: "Orders",
    summary: "Dashboard report",
    query: [{ name: "days", schema: int({ minimum: 1, maximum: 365, default: 30 }) }],
    data: ref("DashboardReport"),
  },

  /* ---------------- Admin: shipping ---------------- */
  "GET /admin-app/couriers": {
    tag: "Shipping",
    summary: "Couriers and their setup state",
    description: "Which couriers have credentials, whether their webhook is set up, and the courier-specific booking fields.",
    data: arr(ref("Courier")),
  },
  "GET /admin-app/couriers/:courier/balance": {
    tag: "Shipping",
    summary: "Merchant balance at a courier (Steadfast)",
    data: obj({ courier: str(), balance: num() }),
    errors: [502],
    params: { courier: "steadfast" },
  },
  "GET /admin-app/couriers/pathao/stores": { tag: "Shipping", summary: "Pathao stores of the merchant account", data: arr(obj({ id: int(), name: str(), address: t.nstr() })), errors: [502] },
  "GET /admin-app/couriers/pathao/cities": { tag: "Shipping", summary: "Pathao cities", data: arr(obj({ id: int(), name: str() })), errors: [502] },
  "GET /admin-app/couriers/pathao/cities/:cityId/zones": { tag: "Shipping", summary: "Pathao zones of a city", data: arr(obj({ id: int(), name: str() })), errors: [502] },
  "GET /admin-app/couriers/pathao/zones/:zoneId/areas": {
    tag: "Shipping",
    summary: "Pathao areas of a zone",
    data: arr(obj({ id: int(), name: str(), homeDelivery: bool() })),
    errors: [502],
  },
  "GET /admin-app/couriers/redx/areas": {
    tag: "Shipping",
    summary: "RedX delivery areas",
    query: [
      { name: "district", schema: str(), description: "District name, e.g. Dhaka" },
      { name: "postCode", schema: str({ pattern: "^\\d{4}$" }) },
    ],
    data: arr(obj({ id: int(), name: str(), postCode: t.nstr(), district: t.nstr(), division: t.nstr() })),
    errors: [502],
  },
  "GET /admin-app/shipments": {
    tag: "Shipping",
    summary: "List shipments",
    query: [
      ...paging(["-createdAt", "createdAt", "-updatedAt"], "-createdAt", "Invoice id, phone, name, consignment id or tracking code"),
      { name: "courier", schema: t.enum(ENUMS.COURIERS) },
      { name: "status", schema: t.enum(["open", ...ENUMS.SHIPMENT_STATUSES]) },
      { name: "active", schema: t.enum(["true", "false", "all"], { default: "true" }), description: "Cancelled bookings are inactive" },
      ...dateRange,
    ],
    data: arr(ref("Shipment")),
    paginated: true,
  },
  "GET /admin-app/shipments/stats": { tag: "Shipping", summary: "Live shipments by status and COD totals", data: ref("ShipmentStats") },
  "GET /admin-app/shipments/statuses": { tag: "Shipping", summary: "Shipment status vocabulary", data: arr(obj({ value: t.enum(ENUMS.SHIPMENT_STATUSES), label: str() })) },
  "POST /admin-app/shipments/bulk": {
    tag: "Shipping",
    summary: "Book many orders with one courier",
    description: "Steadfast, Pathao or manual (RedX needs an area per parcel). Each order is booked independently; the result lists successes and failures.",
    body: { allOf: [ref("BookingInput"), obj({ orderIds: arr(uuid(), { minItems: 1, maxItems: 50 }) })] },
    data: obj({ booked: int(), failed: int(), results: arr(obj({ orderId: uuid(), ok: bool(), shipment: ref("Shipment"), error: str() }, ["orderId", "ok"])) }),
  },
  "POST /admin-app/shipments/sync": {
    tag: "Shipping",
    summary: "Refresh the status of live shipments",
    description: "Asks the couriers about unfinished shipments, oldest check first.",
    query: [{ name: "limit", schema: int({ minimum: 1, maximum: 200, default: 40 }) }],
    data: obj({ checked: int(), updated: int(), failed: arr(obj({ id: uuid(), error: str() })) }),
  },
  "GET /admin-app/shipments/:id": { tag: "Shipping", summary: "Get a shipment with its events", data: ref("Shipment") },
  "POST /admin-app/shipments/:id/sync": { tag: "Shipping", summary: "Refresh one shipment's status from the courier", data: ref("Shipment"), errors: [502] },
  "PATCH /admin-app/shipments/:id/status": {
    tag: "Shipping",
    summary: "Set a shipment's status by hand",
    description: "For manual couriers, or to correct a status. Delivered/returned move the order like a courier update would.",
    body: obj({ status: t.enum(ENUMS.SHIPMENT_STATUSES), message: str({ maxLength: 500 }) }, ["status"]),
    data: ref("Shipment"),
  },
  "POST /admin-app/shipments/:id/cancel": {
    tag: "Shipping",
    summary: "Cancel a shipment (shop side)",
    description: "Frees the order for a new booking; an order still marked shipped goes back to processing. Also cancel the parcel in the courier's portal.",
    body: obj({ reason: str({ maxLength: 500 }) }, []),
    data: ref("Shipment"),
  },
  "GET /admin-app/orders/:id/shipments": { tag: "Shipping", summary: "Shipments of an order (newest first)", data: arr(ref("Shipment")) },
  "POST /admin-app/orders/:id/shipments": {
    tag: "Shipping",
    summary: "Book a parcel for an order",
    description: "Sends the parcel to the courier (or records a manual courier's tracking) and marks the order shipped.",
    body: ref("BookingInput"),
    data: ref("Shipment"),
    status: 201,
    errors: [409, 502],
  },

  /* ---------------- Admin: chat ---------------- */
  "GET /admin-app/chat/conversations": {
    tag: "Chat",
    summary: "List conversations",
    query: [...paging([], "", "Visitor name or phone"), { name: "status", schema: t.enum(["all", "open", "closed"], { default: "all" }) }],
    data: arr(ref("ChatConversation")),
    paginated: true,
  },
  "GET /admin-app/chat/unread-count": { tag: "Chat", summary: "Unread conversations and messages", data: obj({ conversations: int(), messages: int() }) },
  "GET /admin-app/chat/conversations/:id": {
    tag: "Chat",
    summary: "A conversation with its latest 100 messages (marks it read)",
    data: obj({ conversation: ref("ChatConversation"), messages: arr(ref("ChatMessage")) }),
  },
  "GET /admin-app/chat/conversations/:id/messages": {
    tag: "Chat",
    summary: "Messages newer than a cursor (marks read)",
    query: [{ name: "after", schema: int({ default: 0 }), description: "Id of the last message you have" }],
    data: obj({ conversation: ref("ChatConversation"), messages: arr(ref("ChatMessage")) }),
  },
  "POST /admin-app/chat/conversations/:id/messages": { tag: "Chat", summary: "Reply", body: obj({ body: str({ minLength: 1, maxLength: 2000 }) }), data: ref("ChatMessage"), status: 201 },
  "PATCH /admin-app/chat/conversations/:id": { tag: "Chat", summary: "Open or close a conversation", body: obj({ status: t.enum(["open", "closed"]) }), data: ref("ChatConversation") },
  "DELETE /admin-app/chat/conversations/:id": { tag: "Chat", summary: "Delete a conversation and its messages" },
};
