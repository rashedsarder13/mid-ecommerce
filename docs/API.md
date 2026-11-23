# API reference

The Sutora shop runs on one API. The storefront and admin pages call it in-process (a plain function call, `dispatch()` in `src/server/router.ts`), and the very same routes are exposed over HTTP for mobile apps, scripts and integrations. This page documents the HTTP face. Every table below follows the `routes` arrays in `src/server/modules/*.ts` (83 routes).

**Swagger / OpenAPI.** Open `https://<your-domain>/api/docs` for interactive Swagger UI (click **Authorize** and paste an access token to try admin routes), or download the OpenAPI 3.1 document from `/api/docs/openapi.json` to generate a client for the mobile app (for example with openapi-generator for Kotlin, Swift or Dart). The document is built from the live route table at request time, with per-route docs in `src/server/openapi/operations.ts`; a route without docs still appears, flagged `x-undocumented`, so the document can never silently miss an endpoint. Set `API_DOCS=off` to hide both pages.

- [Base URL and conventions](#base-url-and-conventions)
- [Authentication](#authentication)
- [Errors](#errors)
- [Endpoints](#endpoints)
  - [Auth](#auth) · [Categories](#categories) · [Products](#products) · [Variant options](#variant-options) · [Settings](#settings) · [Pages](#pages) · [Orders](#orders) · [Checkout config and order tracking](#checkout-config-and-order-tracking) · [Customers](#customers) · [Dashboard report](#dashboard-report) · [Media](#media) · [Chat (admin)](#chat-admin) · [Inventory](#inventory) · [Barcode labels](#barcode-labels) · [Shipping](#shipping)
- [Courier webhooks](#courier-webhooks)
- [Media files at `/media`](#media-files-at-media)
- [Visitor chat endpoints (`/api/chat`)](#visitor-chat-endpoints-apichat)
- [Examples](#examples)

## Base URL and conventions

```
https://<your-domain>/api/v1/ecommerce-svc
```

Every path in the tables below is relative to that base, for example `GET /user-app/products` means `GET https://<your-domain>/api/v1/ecommerce-svc/user-app/products`.

- Paths starting with `/public/` and `/user-app/` are **public** (no token). Paths starting with `/admin-app/` need an **admin** access token.
- Bodies are JSON (`Content-Type: application/json`), except image upload, which is `multipart/form-data`. Responses are always JSON with `Cache-Control: no-store`.
- The adapter sends **no CORS headers**, so a web page on another domain cannot call it from the browser. Use it from servers, scripts and native apps.
- Repeated query keys: the last value wins. Empty query values are ignored.
- Path segments are URL-decoded. A malformed one gives `400 "Invalid path."`.
- Ids: categories use integers; products, variants, orders, customers, options and pages use UUID strings. A malformed id on a UUID route gives `404`, never `500`.
- Timestamps are ISO 8601 in UTC (`2026-10-06T09:29:00.123Z`). Money is a plain JSON number in BDT. Date filters and the dashboard use **Asia/Dhaka** calendar days.
- Write requests (`POST`, `PUT`, `PATCH`, `DELETE`) that succeed also refresh the storefront cache (except the sign-in/refresh/logout and admin chat routes), so changes appear on the shop immediately.

### Response envelope

```json
{
  "data": { },
  "pagination": { "totalItems": 42, "totalPages": 5, "currentPage": 1, "pageSize": 10 },
  "message": "Product created."
}
```

`data` is the payload (an object, an array or `null`). `pagination` is only present on paginated lists. `message` is a short human sentence, present on most writes. Errors are `{ "message": "..." }` with a non-2xx status.

### Pagination, sorting, search and filters

Paginated lists (categories, products, orders, customers, chat conversations) accept:

| Parameter | Meaning |
| --- | --- |
| `page` | Page number, from 1 (default 1) |
| `limit` | Page size, 1 to 100 (default 10) |
| `sort` | A value from the endpoint's list (below). An unknown value gives `400 "Invalid sort."` |
| `search` | Text search, at most 100 characters; what it matches depends on the endpoint |
| `filter` | A **URL-encoded JSON object**, for example `filter={"isActive":true}`. A value that is not a JSON object gives `400 "Invalid filter."` |

`pagination.totalPages` is never below 1, even for an empty list.

## Authentication

Admin routes take an access token as a Bearer token:

```
Authorization: Bearer <accessToken>
```

1. **Sign in:** `POST /public/auth/login` with `{ "email": "...", "password": "..." }`. The response is `{ "data": { "accessToken": "...", "refreshToken": "..." } }`.
2. **Call admin routes** with the access token. It is an HS256 JWT valid for 15 minutes by default (`JWT_ACCESS_TTL_SECONDS`); the expiry is in its `exp` claim. After it expires an admin route answers `401 { "message": "Unauthorized" }`.
3. **Refresh:** `POST /public/auth/refresh` with `{ "refreshToken": "..." }` returns a **new pair**. Refresh tokens last 30 days by default (`JWT_REFRESH_TTL_DAYS`).
4. **Tokens rotate.** A refresh token works once; the response contains a new one that you must store. Do not refresh in parallel from several workers. If a retry presents a token that was rotated less than 60 seconds ago, the server hands out another fresh pair (this covers lost responses and races). A token that was rotated earlier than that and is presented again is treated as stolen: every session of that admin is revoked and the call returns `401`.
5. **Sign out:** `POST /public/auth/logout` with `{ "refreshToken": "..." }` revokes that refresh token. It always answers 200.

Changing the password (`PATCH /admin-app/auth/change-password`) revokes all refresh tokens of that admin. An access token that was already issued stays valid until it expires.

Browsers that use the admin panel are authenticated with the httpOnly cookie `sutora_admin_access` instead of a header. The adapter accepts that cookie when no `Authorization` header is present, but then requires a same-origin `Origin` header on writes (otherwise `403 "Cross-site request blocked."`). External clients should always use the Bearer header.

## Errors

The body is always `{ "message": "..." }`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid input: a validation message, `Invalid filter.`, `Invalid sort.`, `Invalid JSON body.`, `Invalid request body.`, `Invalid form data.`, `Invalid path.`. At checkout also "Some items in your cart are no longer available. Please review your cart." |
| `401` | `Unauthorized` (admin route without a valid, unexpired access token), `Invalid email or password.` (login), `Invalid or expired refresh token.` |
| `403` | `Cross-site request blocked.` (cookie-authenticated write from another site, or a visitor-chat write without a same-origin `Origin`) |
| `404` | `Not found.` (unknown route or record; routes also use messages such as `Product not found.`) |
| `405` | `Method not allowed.` The path exists but not for that method |
| `409` | Conflict: duplicate slug, SKU or option name; an item that is still in use (for example a category with products); items that sold out during checkout |
| `413` | Image larger than 4 MB (admin upload); chat message body too large (visitor chat) |
| `429` | Too many failed logins (10 per 15 minutes per IP + email, 50 per IP), phone lookups (20 per 10 minutes per IP) or order tracking requests (30 per 10 minutes per IP); visitor chat rate limit (20 messages a minute, 5 new conversations an hour per connection) |
| `502` | A courier refused a booking or status request, or could not be reached. The message carries the courier's own reason, e.g. `Steadfast: recipient phone: The recipient phone must be 11 digits.` |
| `500` | `Something went wrong.` The real error is in the server log. A missing or short `JWT_SECRET` returns `Server configuration error: ...` |

## Endpoints

"Auth" is `public` (no token) or `admin` (Bearer token). `:id`-style segments are path parameters.

### Auth

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| POST | `/public/auth/login` | public | Body `{ email, password }`. 400 if missing, 401 if wrong, 429 after too many failed attempts. | `{ accessToken, refreshToken }` |
| POST | `/public/auth/refresh` | public | Body `{ refreshToken }`. 400 if missing, 401 if invalid, expired or reused. | `{ accessToken, refreshToken }` |
| POST | `/public/auth/logout` | public | Body `{ refreshToken }`. Always 200. | none (`message: "Signed out."`) |
| PATCH | `/admin-app/auth/change-password` | admin | Body `{ oldPassword, newPassword }`. New password 8 to 256 characters and different from the old one. Wrong old password gives 400. | none (`message`) |

### Categories

A **category** is `{ id, name, slug, image, headerCategory, featureCategory, featureSerial, campaigns, parentId }`. `id` and `parentId` are integers (or `null`). `headerCategory` means shown in the header menu (at most 3); `featureCategory` plus `featureSerial` (1 to 6) means a home-page section, and `campaigns` holds that section's label. `image` is a media path (see [Media](#media)).

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/categories` | public | `page`, `limit`, `sort` = `name` (default), `-name`, `createdAt`, `-createdAt` | Category list + pagination |
| GET | `/user-app/categories/header` | public | none | Header categories, ordered by their position |
| GET | `/admin-app/categories` | admin | same as the public list | Category list + pagination |
| GET | `/admin-app/categories/:id` | admin | `:id` is an integer | Category (404 if missing) |
| POST | `/admin-app/categories` | admin | Body `{ name (required, max 100), slug (required, made URL-safe), image?, campaigns? (max 100), parentId? }` | 201 Category. 409 if the slug exists. |
| PATCH | `/admin-app/categories/:id` | admin | Any of the POST fields. `""` or `null` clears `image`, `campaigns`; `parentId: null` removes the parent. A category cannot be its own parent or sit under its own sub-category. | Category |
| DELETE | `/admin-app/categories/:id` | admin | none | No data. 409 if products still use it; its sub-categories become top level. |
| PUT | `/admin-app/categories/header` | admin | Body `{ categoryIds: [3, 1] }`: at most 3, no repeats, replaces the whole set; array order is the menu order. | Header categories |
| PUT | `/admin-app/categories/feature` | admin | Body `{ categories: [{ categoryId, serial }] }`: at most 6, `serial` 1 to 6 and unique, replaces the whole set. | Home-section categories |

### Products

A **product** is:

```json
{
  "id": "uuid", "name": "...", "slug": "...", "categoryId": 3,
  "thumbnailImage": "products/x.webp", "galleryImages": ["products/x.webp"],
  "shortDescription": null, "description": "<p>HTML</p>",
  "isAttributes": true, "isActive": true, "soldCount": 12,
  "createdAt": "2026-10-06T09:29:00.123Z",
  "variants": [
    {
      "id": "uuid", "sku": "MCRB", "image": "products/x.webp",
      "price": 950, "discountType": "fixed", "discountValue": 100, "salePrice": 850,
      "isInventory": true, "quantity": 40,
      "variantAttributes": [
        { "attribute": { "id": "uuid", "name": "Colour", "slug": "colour" },
          "attributeValue": { "id": "uuid", "value": "Ruby", "slug": "ruby" } }
      ]
    }
  ]
}
```

`price` is the regular price, `salePrice` what the customer pays. `quantity` only matters when `isInventory` is true; when it is false, stock is unlimited. `description` is stored exactly as sent (HTML from the editor) and is sanitized by the storefront when it renders; a client that displays it must sanitize it too.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/products` | public | `page`, `limit`, `search` (name and description), `categoryId` (integer), `filter` `{ isAttributes? }`, `sort` = `-createdAt` (default), `createdAt`, `name`, `-name`, `minPrice`, `-maxPrice`, `-soldCount`. Only **active** products are ever returned. | Product list + pagination |
| GET | `/user-app/products/feature-categories` | public | none | Home-section categories (category fields) each with `products`: its 8 newest active products, sub-categories included |
| GET | `/user-app/products/category/:categorySlug` | public | same query as the list. Includes products of sub-categories. An unknown slug gives an empty list, not 404. | Product list + pagination |
| GET | `/user-app/products/similar/:productId` | public | none | Up to 8 active products of the same category, newest first (`[]` for an unknown id) |
| GET | `/user-app/products/:slug` | public | none | Product (404 if missing or inactive) |
| GET | `/admin-app/products` | admin | same query; `filter` also accepts `isActive` | Product list + pagination |
| GET | `/admin-app/products/:id` | admin | none | Product (404 if missing) |
| POST | `/admin-app/products` | admin | see below | 201 Product |
| PATCH | `/admin-app/products/:id` | admin | Any of the fields below. `variants`, when sent, is the **complete** desired list. | Product |
| DELETE | `/admin-app/products/:id` | admin | none | Variants are deleted with it. Past orders keep their own copy of what was bought. |

**Create and update body:**

| Field | Rules |
| --- | --- |
| `name` | Required on create, max 150 |
| `slug` | Required on create, made URL-safe, max 200. Unique (409). `feature-categories`, `category` and `similar` are reserved. |
| `categoryId` | Required on create. An existing category id. |
| `description` | Optional text/HTML, max 200,000 |
| `shortDescription` | Optional, max 500 |
| `isAttributes` | Boolean, default `false`. `true` = the product has options (colour, weight, ...). |
| `isActive` | Boolean, default `true`. Inactive products are hidden from the storefront. |
| `galleryImages` | Up to 20 media paths. |
| `thumbnailImage` | Media path; defaults to the first gallery image. |
| `variants` | Required on create, 1 to 100 entries (below). |

**Variant entry:**

| Field | Rules |
| --- | --- |
| `sku` | Required, max 32, letters, digits, hyphen, underscore. Unique across all products, ignoring case (409). Within one product, variants are matched on SKU when you update. (The admin form is stricter: it only accepts 1 to 4 letters or digits for new SKUs.) |
| `price` | Required. The **regular** price, 0 to 10,000,000. |
| `discountType`, `discountValue` | `"fixed"` (default) or `"percentage"`, and a value (default 0). A fixed discount cannot exceed `price`; a percentage cannot exceed 100. `salePrice` is calculated: fixed gives `price - discountValue`, percentage gives `price * (1 - discountValue / 100)`. |
| `isInventory` | Boolean, default `true` |
| `quantity` | Whole number, 0 to 1,000,000, default 0 |
| `image` | Optional media path |
| `attributes` | `[{ attributeId, attributeValueId }]` (UUIDs of an option and one of its values) |

With `isAttributes: false` a product must have exactly one variant and no `attributes`. With `isAttributes: true` every variant needs at least one option, uses each option at most once, and no two variants may share the same combination. On update, variants whose SKU matches an existing one are updated (keeping their id), new SKUs are added and missing SKUs are removed. Switching `isAttributes` requires sending the matching `variants` in the same request.

### Variant options

An **option** (attribute) is something like Colour or Weight; its **values** are Ruby, 50 g, and so on. Shape: `{ id, name, slug, attributeValues: [{ id, value, slug }] }`. An option or value that any variant uses cannot be deleted (409 with the number of variants).

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/variant-attributes/all-with-values` | admin | none (not paginated) | Option list with values |
| POST | `/admin-app/attributes` | admin | Body `{ name }` (max 100, unique ignoring case) | 201 Option with empty `attributeValues` |
| PATCH | `/admin-app/attributes/:id` | admin | Body `{ name }` | Option |
| DELETE | `/admin-app/attributes/:id` | admin | none | Removes the option and its values |
| POST | `/admin-app/attribute-values` | admin | Body `{ attributeId, value }` (value max 100, unique within the option) | 201 `{ id, value, slug, attributeId }` |
| DELETE | `/admin-app/attribute-values/:id` | admin | none | |

### Settings

`{ logo, sliders, phone, email, address, lowStockThreshold }`: `sliders` is the hero slider, `[{ image, url? }]`; `lowStockThreshold` (default 5) is the stock level at or below which a SKU counts as low. The row is created the first time it is saved, so `data` is `null` until then.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/settings` | public | none | Settings or `null` |
| GET | `/admin-app/settings` | admin | none | Settings or `null` |
| PATCH | `/admin-app/settings` | admin | Partial. Only the fields you send change: `logo` (max 500), `phone` (max 50), `email` (valid address, max 254), `address` (max 500), `sliders` (max 20 slides, each `{ image (required), url? }`; `null` clears), `lowStockThreshold` (whole number 0 to 100000). `""` or `null` clears a text field. | Settings |

### Pages

Editable content pages: `{ id, name, slug, details, updatedAt }`, where `details` is HTML. The storefront shows these slugs: `shipping-policy`, `returns-policy`, `privacy-policy`, `terms-of-service`.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/pages/:slug` | public | none | Page (404 if missing) |
| GET | `/admin-app/pages` | admin | none (not paginated, ordered by name) | Page list |
| POST | `/admin-app/pages` | admin | Body `{ name (required, max 150), slug?, details? (max 500,000) }`. **Upsert by slug**; without `slug`, one is generated from the name. | Page: 201 when created, 200 when updated |
| DELETE | `/admin-app/pages/:id` | admin | none | |

### Orders

An **order**:

```json
{
  "id": "uuid", "invoiceId": "SUT1001", "serialId": 1001,
  "orderStatus": "pending", "paymentStatus": "pending", "paymentMethod": "CASH",
  "subtotalAmount": 1700, "shippingCharge": 80, "totalAmount": 1780,
  "orderName": "Nusrat Jahan", "orderPhone": "01712345678",
  "orderAddress": "House 12, Road 5, Dhanmondi, Dhaka\nNote: Please call before delivery",
  "orderArea": "INSIDE",
  "createdAt": "...", "updatedAt": "...",
  "orderProducts": [
    {
      "id": "uuid", "quantity": 2, "price": 950, "salePrice": 850,
      "product": { "id": "uuid", "name": "Merino Cloud 8ply", "slug": "merino-cloud-8ply", "thumbnailImage": "...", "galleryImages": ["..."] },
      "productVariant": { "id": "uuid", "sku": "MCRB", "image": "...", "price": 950, "salePrice": 850,
        "variantAttributes": [{ "attribute": { "name": "Colour" }, "attributeValue": { "value": "Ruby" } }] }
    }
  ],
  "shipment": null
}
```

`shipment` is the order's live courier shipment (or its most recent cancelled one), in the [shipment shape](#shipping), or `null` before the order is shipped.

Order lines are a **snapshot**: names, SKUs and prices stay as they were when the order was placed, even if the product changes or is deleted (`productVariant` can then be `null`). Statuses: `pending`, `on_hold`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`, `completed`. Payment statuses: `pending`, `paid`, `failed`, `refunded`, `partially_refunded`.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| POST | `/public/orders` | public | Checkout body (below) | 201 Order. 400 for a bad body or unavailable items. 409 if something sold out. |
| GET | `/admin-app/orders` | admin | `page`, `limit`, `sort` = `-createdAt` (default), `createdAt`, `-totalAmount`, `totalAmount`; `search` (invoice id, phone or name); `startDate`, `endDate` (`YYYY-MM-DD`, inclusive Dhaka days); `filter` `{ status?, paymentStatus? }` | Order list + pagination |
| GET | `/admin-app/orders/summary` | admin | `startDate`, `endDate` | `{ total, statuses: { pending: n, on_hold: n, ... } }` with all 9 status keys |
| GET | `/admin-app/orders/:id` | admin | none | Order |
| PATCH | `/admin-app/orders/:id/status` | admin | Body `{ status }`. Moving into `cancelled` or `returned` puts the stock back and lowers sold counts; moving out of them takes it again (both recorded in the stock history). | Order |
| PATCH | `/admin-app/orders/:id/payment-status` | admin | Body `{ paymentStatus }` | Order |

**Checkout body (`POST /public/orders`):**

| Field | Rules |
| --- | --- |
| `orderName` | Required, max 100 |
| `orderPhone` | Required. A Bangladeshi mobile number: 11 digits, `01` then `3` to `9`, for example `01712345678` |
| `orderAddress` | Required, max 1100. The storefront appends a delivery note as `"\nNote: ..."`. |
| `orderArea` | `"INSIDE"` (Inside Dhaka, 80 BDT) or `"OUTSIDE"` (120 BDT) |
| `products` | Required, 1 to 50 lines of `{ productId, productVariantId?, quantity }`. `quantity` is a whole number from 1 to 99. `productVariantId` is required for products with options; a simple product may omit it. |
| `paymentMethod` | Optional. Only `"CASH"` is accepted. |
| `shippingCharge` | Optional. If sent it must equal the charge for the area. |

Everything else (prices, `subtotalAmount`, `totalAmount`) is **ignored**: the server prices the order from the database. It checks stock, takes it and records the customer (by phone) in one transaction. Orders start as `pending` / payment `pending`. The invoice id is `SUT` plus a counter starting at 1001.

### Checkout config and order tracking

For the mobile app's checkout and "track my order" screens.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/checkout/config` | public | none | `{ currency: "BDT", deliveryAreas: [{ value: "INSIDE", label: "Inside Dhaka", charge: 80 }, ...], paymentMethods: [{ value: "CASH", label: "Cash on delivery" }], phonePattern, maxLines: 50, maxQuantityPerLine: 99, invoicePrefix: "SUT" }`. Read delivery charges from here instead of hard-coding them. |
| GET | `/public/orders/track` | public | Query `invoiceId` (e.g. `SUT1001`, case-insensitive) and `phone` (the checkout phone). 404 when either does not match (the same answer for both, so order numbers cannot be probed). 30 requests per 10 minutes per IP (429). | `{ invoiceId, orderStatus, paymentStatus, paymentMethod, subtotalAmount, shippingCharge, totalAmount, orderArea, createdAt, updatedAt, items: [{ name, slug, image, sku, variantName, quantity, salePrice }], shipment: { courier, courierLabel, trackingCode, trackingUrl, status, statusLabel, updatedAt, events: [{ status, statusLabel, message, createdAt }] } or null }` |

### Customers

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/users/customers` | admin | `page`, `limit`, `search` (name or phone). Most recent buyers first. | `[{ id, name, phone, address, totalDeliveredOrders, totalOrderAmount, totalCancelledOrders, totalRunningOrders }]` + pagination |
| GET | `/public/users/phone/:phone` | public | A valid 11-digit mobile number | `{ name, address }` of the saved customer (404 if unknown). Used by the checkout prefill. 429 when called more than 20 times in 10 minutes from one IP. |

`/public/users/phone/:phone` returns a customer's saved name and address to anyone who knows the number. See "Known limitations" in the [README](../README.md#known-limitations).

### Dashboard report

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/reports/dashboard` | admin | `days`: whole number 1 to 365, default 30 | see below |

```json
{
  "summaryCards": { "totalOrders": 24, "totalSoldAmount": 38250, "totalProducts": 26, "totalCustomers": 8, "rangeInDays": 30 },
  "salesOverview": {
    "today": { "revenue": 0, "orders": 0, "avgOrderValue": 0 },
    "yesterday": { "revenue": 0, "orders": 0, "avgOrderValue": 0 },
    "last7Days": { "revenue": 0, "orders": 0, "avgOrderValue": 0 },
    "last30Days": { "revenue": 0, "orders": 0, "avgOrderValue": 0 }
  },
  "topProducts": [{ "id": "uuid", "name": "...", "thumbnailImage": "...", "soldCount": 41, "minPrice": 850, "maxPrice": 950 }],
  "recentOrders": [{ "id": "uuid", "invoiceId": "SUT1016", "serialId": 1016, "orderName": "...", "totalAmount": 1780, "orderStatus": "pending", "paymentStatus": "pending", "createdAt": "..." }],
  "orderStatusSummary": { "total": 24, "statuses": { "pending": 3, "on_hold": 0, "...": 0 } }
}
```

`totalOrders` counts every status in the last `days` days; `totalSoldAmount` and the `salesOverview` figures leave out cancelled and returned orders. `totalProducts` and `totalCustomers` are all-time. `topProducts` is the 5 best sellers, `recentOrders` the 6 newest orders.

### Media

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| POST | `/admin-app/media` | admin | Query `folder_name` = `categories`, `brands`, `products`, `slides` or `settings`; optional `previous_path` (a relative path such as `products/old_1a2b3c4d.webp`, deleted after the new upload succeeds). Multipart form with the image in the field **`file`**. | 201 `{ path, url }` |

Accepted: PNG, JPEG, WebP, GIF, AVIF, up to **4 MB**. The part's `Content-Type` must be the real image type and must match the file's contents; SVG is refused. Errors: 400 (unknown folder, no file, not an image, SVG, type mismatch), 413 (too large). Store the returned **`path`** on your records, for example in a product's `galleryImages`. `url` is the same file as a site-relative address (`/media/<path>`).

On Vercel a function request body is limited (4.5 MB at the time of writing), which the 4 MB limit stays under. See [SETUP.md](SETUP.md#9-troubleshooting).

### Chat (admin)

The inbox of the built-in live chat. Shapes:

- Conversation: `{ id, visitorName, visitorPhone, status ("open" | "closed"), lastMessageAt, lastMessagePreview, lastSender ("visitor" | "admin" | "system" | null), unreadForAdmin, createdAt, pageUrl }`
- Message: `{ id (a number, also the polling cursor), sender ("visitor" | "admin" | "system"), body, createdAt }`

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/chat/conversations` | admin | `page`, `limit`, `status` = `all` (default), `open`, `closed`; `search` (name or phone). Unread first, then newest. | Conversation list + pagination |
| GET | `/admin-app/chat/unread-count` | admin | none | `{ conversations, messages }` |
| GET | `/admin-app/chat/conversations/:id` | admin | none. Marks the conversation read. | `{ conversation, messages }` (latest 100) |
| GET | `/admin-app/chat/conversations/:id/messages` | admin | `after` = id of the last message you have (default 0). Marks read. | `{ conversation, messages }` (newer than `after`, at most 100) |
| POST | `/admin-app/chat/conversations/:id/messages` | admin | Body `{ body }` (1 to 2000 characters, plain text). Reopens a closed conversation. | 201 Message |
| PATCH | `/admin-app/chat/conversations/:id` | admin | Body `{ status: "open" \| "closed" }` | Conversation |
| DELETE | `/admin-app/chat/conversations/:id` | admin | none. Deletes the conversation and all its messages. | |

For how the chat behaves (polling intervals, limits, privacy) see [CHAT.md](CHAT.md).

### Inventory

Stock is kept per variant (SKU). An **inventory item** is:

```json
{
  "variantId": "uuid", "sku": "MC01", "productId": "uuid", "productName": "Cloudspun Merino 8-Ply", "productSlug": "cloudspun-merino-8-ply",
  "productActive": true, "categoryId": 1, "categoryName": "Merino Wool", "variantName": "Ruby", "image": "products/x.webp",
  "price": 850, "salePrice": 760, "isInventory": true, "quantity": 24,
  "lowStockThreshold": null, "effectiveThreshold": 5, "status": "in_stock", "updatedAt": "..."
}
```

`status` is `in_stock`, `low_stock` (at or below `effectiveThreshold`), `out_of_stock` or `untracked` (made to order, `isInventory: false`). `lowStockThreshold` is the SKU's own threshold; `null` follows the store setting.

Every change of stock is recorded as a **stock movement** `{ id, variantId, productId, productName, sku, change, quantityBefore, quantityAfter, reason, reasonLabel, reference, note, admin: { id, email } | null, createdAt }`. The records are written by a database trigger, so checkout, order status changes, product edits and adjustments all appear. System reasons: `initial`, `sale` (reference = invoice id), `sale_reversed` (order cancelled or returned), `sale_reinstated`, `product_edit`. Manual reasons: `restock`, `adjustment`, `stock_count`, `damaged`, `lost`, `customer_return`.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/inventory` | admin | `page`, `limit`, `search` (SKU or product name), `status` = `all`, `in_stock`, `low_stock`, `out_of_stock`, `untracked`, `attention` (low + out), `categoryId`, `sort` = `name` (default), `-name`, `sku`, `quantity`, `-quantity`, `-updatedAt`; `filter` may also carry `{ status, categoryId, isActive }` | Inventory items + pagination |
| GET | `/admin-app/inventory/summary` | admin | none | `{ totalSkus, trackedSkus, outOfStock, lowStock, totalUnits, stockValue, retailValue, lowStockThreshold }` (values in BDT at selling and regular price) |
| GET | `/admin-app/inventory/reasons` | admin | none | `[{ value, label, manual }]` |
| GET | `/admin-app/inventory/sku/:sku` | admin | SKU, case-insensitive (for barcode scanners) | Inventory item (404 if unknown) |
| POST | `/admin-app/inventory/adjust` | admin | Body `{ items: [{ sku \| variantId, mode: "add" \| "remove" \| "set", quantity }], reason?, note?, reference? }`: 1 to 200 items, one transaction. `reason` defaults to `adjustment` and must be a manual reason. 400 when a SKU does not track stock or would go below 0; 404 for an unknown SKU. | The updated inventory items |
| PATCH | `/admin-app/inventory/:variantId` | admin | Body `{ lowStockThreshold }`: whole number 0 to 100000, or `null` to follow the store setting | Inventory item |
| GET | `/admin-app/inventory/movements` | admin | `page`, `limit`, `search` (SKU, product name or reference), `sku`, `variantId`, `reason`, `direction` = `in` or `out`, `startDate`, `endDate` | Stock movements, newest first + pagination |

### Barcode labels

A **label template** describes the printed label: `{ widthMm, heightMm, layout: "roll" | "sheet", columns, rows, marginMm, gapMm, fields: { storeName, productName, variant, price, regularPrice, sku, barcode }, barcodeHeightMm, fontScale, align: "center" | "left", border }`. `roll` prints one label per page (thermal label printers); `sheet` lays `columns × rows` labels on A4. Barcodes are **Code 128** of the SKU.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/labels/template` | admin | none | `{ template, defaults, presets: [{ id, name, template }], storeName }` |
| PUT | `/admin-app/labels/template` | admin | A label template. Out-of-range numbers are clamped; 400 when the labels do not fit on A4, the barcode is taller than the label, or no field is chosen. | The saved template |
| POST | `/admin-app/labels/data` | admin | Body `{ items?: [{ sku \| variantId, copies? }], productIds?: [uuid], copiesFromStock?: boolean }`. Copies default to 1 (0 to 500 each, at most 3000 labels); `copiesFromStock` makes it one label per unit in stock. 404 lists unknown SKUs. | `[{ variantId, productId, sku, productName, variantName, price, salePrice, quantity, isInventory, copies, barcodeSvg }]`. `barcodeSvg` is a ready SVG document of the barcode (bars only) |

### Shipping

Parcels are booked with **Steadfast**, **Pathao** or **RedX** through their merchant APIs, or recorded by hand for any other courier (`manual`). Credentials come from environment variables (see [SETUP.md](SETUP.md#10-couriers-steadfast-pathao-redx)). A **shipment**:

```json
{
  "id": "uuid", "orderId": "uuid", "courier": "steadfast", "courierLabel": "Steadfast",
  "consignmentId": "1424107", "trackingCode": "15BAEB8A", "trackingUrl": "https://steadfast.com.bd/t/15BAEB8A",
  "merchantRef": "SUT1042", "status": "in_transit", "statusLabel": "In transit", "courierStatus": "pending",
  "codAmount": 1780, "deliveryFee": 60, "weightKg": 0.5, "note": "Please call before delivery",
  "isActive": true, "lastSyncedAt": "...", "lastError": null, "createdAt": "...", "updatedAt": "...",
  "order": { "invoiceId": "SUT1042", "orderName": "...", "orderPhone": "...", "totalAmount": 1780, "orderStatus": "shipped", "orderArea": "INSIDE" },
  "events": [{ "id": 1, "status": "pending", "statusLabel": "Booked, awaiting pickup", "courierStatus": "in_review", "message": "...", "source": "booking", "createdAt": "..." }]
}
```

`status` is the shop's own vocabulary, the same for every courier: `pending` (booked, awaiting pickup), `in_transit`, `on_hold`, `delivered`, `partial_delivered`, `returned`, `cancelled`, `unknown`; `courierStatus` keeps the courier's wording. `order` and `events` are included where noted. Status changes move the order: **booked** → `shipped` (from pending, on hold, confirmed or processing), **delivered / partially delivered** → `delivered` (and a pending payment becomes `paid`), **returned** → `returned` (stock goes back). An order has at most one live shipment (`isActive`).

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/admin-app/couriers` | admin | none | `[{ code, label, configured, missing: [env var names], webhookConfigured, supportsBalance, bookingFields: [{ name, label, required, help? }] }]`, including `manual` |
| GET | `/admin-app/couriers/:courier/balance` | admin | `steadfast` | `{ courier, balance }` |
| GET | `/admin-app/couriers/pathao/stores` | admin | none (needs only the Pathao sign-in variables, to find `PATHAO_STORE_ID`) | `[{ id, name, address }]` |
| GET | `/admin-app/couriers/pathao/cities` | admin | none | `[{ id, name }]` |
| GET | `/admin-app/couriers/pathao/cities/:cityId/zones` | admin | none | `[{ id, name }]` |
| GET | `/admin-app/couriers/pathao/zones/:zoneId/areas` | admin | none | `[{ id, name, homeDelivery }]` |
| GET | `/admin-app/couriers/redx/areas` | admin | `district` (e.g. `Dhaka`) or `postCode` (4 digits) | `[{ id, name, postCode, district, division }]` |
| POST | `/admin-app/orders/:id/shipments` | admin | Booking body (below). 400 for an order that is cancelled, returned, delivered or completed, or a courier that is not set up; 409 when the order already has a live shipment; 502 when the courier refuses. | 201 Shipment (with `order` and `events`) |
| GET | `/admin-app/orders/:id/shipments` | admin | none | The order's shipments, newest first, with `events` |
| POST | `/admin-app/shipments/bulk` | admin | The booking body plus `orderIds` (1 to 50). Steadfast, Pathao or manual (RedX needs an area per parcel). Each order is booked on its own. | `{ booked, failed, results: [{ orderId, ok, shipment?, error? }] }` |
| GET | `/admin-app/shipments` | admin | `page`, `limit`, `search` (invoice, phone, name, consignment id or tracking code), `courier`, `status` (`open` or a status), `active` = `true` (default) / `false` / `all`, `startDate`, `endDate`, `sort` = `-createdAt` (default), `createdAt`, `-updatedAt` | Shipments with `order` + pagination |
| GET | `/admin-app/shipments/stats` | admin | none | `{ byStatus: { pending: n, ... }, open, codPending, codCollected }` for live shipments |
| GET | `/admin-app/shipments/statuses` | admin | none | `[{ value, label }]` |
| GET | `/admin-app/shipments/:id` | admin | none | Shipment with `order` and `events` |
| POST | `/admin-app/shipments/:id/sync` | admin | none. Asks the courier for the current status. | Shipment |
| POST | `/admin-app/shipments/sync` | admin | `limit` (default 40). Syncs live, unfinished shipments, longest-unchecked first. | `{ checked, updated, failed: [{ id, error }] }` |
| PATCH | `/admin-app/shipments/:id/status` | admin | Body `{ status, message? }`. Sets the status by hand (the way to move a manual courier's parcel along); has the same effect on the order as a courier update. | Shipment |
| POST | `/admin-app/shipments/:id/cancel` | admin | Body `{ reason? }`. Cancels on the shop's side: the order can be booked again and a Shipped order goes back to Processing. Also cancel the parcel in the courier's portal. | Shipment |

**Booking body:**

| Field | Rules |
| --- | --- |
| `courier` | Required: `steadfast`, `pathao`, `redx` or `manual` |
| `codAmount` | Cash the rider collects, 0 or more. Default: the order total, or 0 when the order is already paid |
| `weightKg` | 0.1 to 30, default 0.5 |
| `note` | Max 500. Default: the customer's delivery note |
| `itemDescription` | Max 500. Default: built from the order lines, e.g. `2x Cloudspun Merino 8-Ply (Ruby)` |
| `recipientName`, `recipientPhone`, `recipientAddress` | Defaults: the order's name, phone and address (without the note) |
| `options` | Courier-specific. Steadfast: `{ deliveryType: "home" \| "point" }`. Pathao: `{ cityId?, zoneId?, areaId?, deliveryType: "normal" \| "on_demand" }` (Pathao can detect the location from the address when left out). RedX: `{ areaId, areaName }` (required). Manual: `{ courierName?, trackingCode?, consignmentId?, trackingUrl? }` |

The order's invoice id is sent as the merchant reference (`SUT1042`); a re-booking after a cancellation sends `SUT1042-2`, and so on, because couriers refuse duplicate references.

## Courier webhooks

Couriers push status changes to `POST https://<your-domain>/api/webhooks/couriers/<courier>`. These are not part of `ecommerce-svc` (no envelope). Register the URL in the courier's merchant panel and set the matching secret in the environment; a webhook whose secret is not set answers `503` and changes nothing.

| Courier | URL | Authentication | Answer |
| --- | --- | --- | --- |
| Steadfast | `/api/webhooks/couriers/steadfast` | `Authorization: Bearer <STEADFAST_WEBHOOK_TOKEN>` | 200 `{ status: "success", message }` |
| Pathao | `/api/webhooks/couriers/pathao` | `X-PATHAO-Signature: <PATHAO_WEBHOOK_SECRET>` | 202, with the `X-Pathao-Merchant-Webhook-Integration-Secret` header Pathao checks |
| RedX | `/api/webhooks/couriers/redx?token=<REDX_WEBHOOK_TOKEN>` | the `token` query value (or an `X-Webhook-Token` header) | 200 |

Wrong or missing secrets get `401`. Updates for parcels the shop does not know (booked outside the admin) are acknowledged and ignored. As a safety net for missed webhooks, `GET /api/cron/shipments` with `Authorization: Bearer <CRON_SECRET>` syncs up to 40 unfinished shipments (Vercel Cron sends that header when `CRON_SECRET` is set).

## Media files at `/media`

Uploaded images (and the demo artwork) are stored in Postgres and served by the site itself:

```
GET  https://<your-domain>/media/<folder>/<file>
HEAD https://<your-domain>/media/<folder>/<file>
```

For example `/media/products/merino-ruby_9f3a1c2b.webp`. Records store only the part after `/media/`. The response carries the file's real `Content-Type` and these headers: `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`. A missing file gives a plain-text `404`. Uploaded files never change under the same path (each upload gets a random suffix), which is why they can be cached for a year.

## Visitor chat endpoints (`/api/chat`)

These belong to the shop's own chat widget. They are **not** part of the `ecommerce-svc` API and use **no envelope**: the JSON body is the payload itself, and errors are `{ "message": "..." }`. The visitor is identified by the httpOnly cookie `sutora_chat` (set on the first message, 90 days). Writes must carry an `Origin` header with the site's own host (otherwise `403`), and a body over 16 KB gets `413`, so they only work from the site's own pages. They are not meant for other clients.

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| GET | `/api/chat` | none | `{ conversation: { id, status, visitorName } or null, messages (latest 50), unread }`. Marks nothing read. |
| POST | `/api/chat` | Body `{ name (required, max 60), phone? (Bangladeshi mobile), message (required, max 1000), pageUrl? (a site path starting with a slash) }` | Same shape as GET. **201** and a new cookie when a conversation was created, **200** when the message was added to the visitor's existing one. |
| GET | `/api/chat/messages` | Query `after` (id of the newest message you have), `markRead` (`1` zeroes the unread counter) | `{ messages (newer than after, max 100), status, unread }`. `status: null` means the conversation no longer exists. |
| POST | `/api/chat/messages` | Body `{ body }` (max 1000) | **201** `{ message, status: "open" }`. 404 `"Start a chat first."` when there is no conversation. |

Limits: 20 visitor messages per minute per conversation and 5 new conversations per hour per connection (`429`).

## Examples

Replace `https://shop.example.com` with your domain.

### Sign in and keep the token

```bash
curl -s -X POST https://shop.example.com/api/v1/ecommerce-svc/public/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}'
```

```json
{ "data": { "accessToken": "eyJhbGciOiJIUzI1NiIs...", "refreshToken": "q3vK9...Zr2w" } }
```

```bash
TOKEN="eyJhbGciOiJIUzI1NiIs..."

# an admin call
curl -s "https://shop.example.com/api/v1/ecommerce-svc/admin-app/orders?limit=5" \
  -H "Authorization: Bearer $TOKEN"

# renew before it expires (and store the NEW refresh token)
curl -s -X POST https://shop.example.com/api/v1/ecommerce-svc/public/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"q3vK9...Zr2w"}'
```

### List products

Public, no token. The 12 best sellers whose name or description contains "merino":

```bash
curl -s -G "https://shop.example.com/api/v1/ecommerce-svc/user-app/products" \
  --data-urlencode "search=merino" \
  --data-urlencode "sort=-soldCount" \
  --data-urlencode "limit=12"
```

```json
{
  "data": [ { "id": "…", "name": "Merino Cloud 8ply", "slug": "merino-cloud-8ply", "variants": [ "…" ] } ],
  "pagination": { "totalItems": 3, "totalPages": 1, "currentPage": 1, "pageSize": 12 }
}
```

The same call as an admin, hidden products only (`filter` must be URL-encoded JSON, which `--data-urlencode` does for you):

```bash
curl -s -G "https://shop.example.com/api/v1/ecommerce-svc/admin-app/products" \
  -H "Authorization: Bearer $TOKEN" \
  --data-urlencode 'filter={"isActive":false}'
```

### Create an order (guest checkout)

Use real ids from `GET /user-app/products` (`id` of the product and `id` of the variant).

```bash
curl -s -X POST https://shop.example.com/api/v1/ecommerce-svc/public/orders \
  -H "Content-Type: application/json" \
  -d '{
    "orderName": "Nusrat Jahan",
    "orderPhone": "01712345678",
    "orderAddress": "House 12, Road 5, Dhanmondi, Dhaka\nNote: Please call before delivery",
    "orderArea": "INSIDE",
    "paymentMethod": "CASH",
    "products": [
      { "productId": "5c0f3b9e-2d41-4a7e-9d63-0b1f6a8e7c24",
        "productVariantId": "a91e7d52-6b38-4c0a-8f15-3e2d9c4b7a60",
        "quantity": 2 }
    ]
  }'
```

```json
{
  "data": {
    "id": "…", "invoiceId": "SUT1042", "serialId": 1042,
    "orderStatus": "pending", "paymentStatus": "pending", "paymentMethod": "CASH",
    "subtotalAmount": 1700, "shippingCharge": 80, "totalAmount": 1780,
    "orderArea": "INSIDE", "orderProducts": [ "…" ]
  },
  "message": "Order placed."
}
```

If an item has sold out the answer is `409 { "message": "Sorry, some items just sold out: Merino Cloud 8ply." }`; an unknown, inactive or mismatched product or variant gives `400 { "message": "Some items in your cart are no longer available. Please review your cart." }`.

### Create a product and upload its image

```bash
# 1. upload (the part's type must be the real image type)
curl -s -X POST "https://shop.example.com/api/v1/ecommerce-svc/admin-app/media?folder_name=products" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@merino-ruby.webp;type=image/webp"
# -> { "data": { "path": "products/merino-ruby_9f3a1c2b.webp", "url": "/media/products/merino-ruby_9f3a1c2b.webp" }, "message": "Image uploaded." }

# 2. create the product with that path
curl -s -X POST https://shop.example.com/api/v1/ecommerce-svc/admin-app/products \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "name": "Merino Cloud 8ply",
    "slug": "merino-cloud-8ply",
    "categoryId": 1,
    "description": "<p>Soft, springy 100% merino.</p>",
    "isAttributes": false,
    "galleryImages": ["products/merino-ruby_9f3a1c2b.webp"],
    "variants": [
      { "sku": "MC8", "price": 950, "discountType": "fixed", "discountValue": 100, "quantity": 40, "image": "products/merino-ruby_9f3a1c2b.webp" }
    ]
  }'
```

The response is `201` with the new product, whose single variant has `salePrice: 850`.
