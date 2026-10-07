# API reference

The Sutora shop runs on one API. The storefront and admin pages call it in-process (a plain function call, `dispatch()` in `src/server/router.ts`), and the very same routes are exposed over HTTP for mobile apps, scripts and integrations. This page documents the HTTP face. Every table below is generated from the `routes` arrays in `src/server/modules/*.ts` (53 routes).

- [Base URL and conventions](#base-url-and-conventions)
- [Authentication](#authentication)
- [Errors](#errors)
- [Endpoints](#endpoints)
  - [Auth](#auth) · [Categories](#categories) · [Products](#products) · [Variant options](#variant-options) · [Settings](#settings) · [Pages](#pages) · [Orders](#orders) · [Customers](#customers) · [Dashboard report](#dashboard-report) · [Media](#media) · [Chat (admin)](#chat-admin)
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
| `429` | Too many failed logins (10 per 15 minutes per IP + email, 50 per IP) or phone lookups (20 per 10 minutes per IP); visitor chat rate limit (20 messages a minute, 5 new conversations an hour per connection) |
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

`{ logo, sliders, phone, email, address }`: `sliders` is the hero slider, `[{ image, url? }]`. The row is created the first time it is saved, so `data` is `null` until then.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| GET | `/user-app/settings` | public | none | Settings or `null` |
| GET | `/admin-app/settings` | admin | none | Settings or `null` |
| PATCH | `/admin-app/settings` | admin | Partial. Only the fields you send change: `logo` (max 500), `phone` (max 50), `email` (valid address, max 254), `address` (max 500), `sliders` (max 20 slides, each `{ image (required), url? }`; `null` clears). `""` or `null` clears a text field. | Settings |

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
  ]
}
```

Order lines are a **snapshot**: names, SKUs and prices stay as they were when the order was placed, even if the product changes or is deleted (`productVariant` can then be `null`). Statuses: `pending`, `on_hold`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`, `completed`. Payment statuses: `pending`, `paid`, `failed`, `refunded`, `partially_refunded`.

| Method | Path | Auth | Request | Response `data` |
| --- | --- | --- | --- | --- |
| POST | `/public/orders` | public | Checkout body (below) | 201 Order. 400 for a bad body or unavailable items. 409 if something sold out. |
| GET | `/admin-app/orders` | admin | `page`, `limit`, `sort` = `-createdAt` (default), `createdAt`, `-totalAmount`, `totalAmount`; `search` (invoice id, phone or name); `startDate`, `endDate` (`YYYY-MM-DD`, inclusive Dhaka days); `filter` `{ status?, paymentStatus? }` | Order list + pagination |
| GET | `/admin-app/orders/summary` | admin | `startDate`, `endDate` | `{ total, statuses: { pending: n, on_hold: n, ... } }` with all 9 status keys |
| GET | `/admin-app/orders/:id` | admin | none | Order |
| PATCH | `/admin-app/orders/:id/status` | admin | Body `{ status }`. Moving into `cancelled` or `returned` puts the stock back and lowers sold counts; moving out of them takes it again. | Order |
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
