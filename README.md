# Sutora — Yarn & Craft Studio

Sutora is an online shop for yarns, hooks and needles, built for sellers in Bangladesh. It is one Next.js app that contains the public storefront, the admin panel and a built-in live chat. Customers check out as guests and pay cash on delivery; every price is in BDT. All data lives in one Postgres database (Neon), and the same API that runs the app is also available over HTTP for mobile apps and integrations.

- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Scripts](#scripts)
- [Architecture](#architecture)
- [Business rules that matter](#business-rules-that-matter)
- [More documentation](#more-documentation)
- [Known limitations](#known-limitations)

## Features

**Storefront**

- Home page with an admin-managed hero slider, a category menu in the header and up to 6 "home sections" (a category with its newest products and a custom label).
- Product list with search, category filter and sorting; product pages with a gallery, variant picker (for example colour or weight), live stock status and similar products.
- Cart drawer and wishlist, kept in the shopper's browser (no account needed).
- Guest checkout with cash on delivery, delivery area (Inside / Outside Dhaka) and a returning-customer prefill by phone number.
- Policy pages (shipping, returns, privacy, terms) that you edit in the admin panel.
- `sitemap.xml`, `robots.txt`, canonical links and a social share image.
- A live chat button on every shop page (hidden on checkout).

**Admin panel (`/admin`)**

- Dashboard: sales for today, yesterday, 7 and 30 days, orders by status, top products, recent orders.
- Products (variants, SKUs, stock, active on/off, rich-text description, image upload), categories, variant options (Colour, Weight, ...), home sections, hero slides, CMS pages and store settings (logo, phone, email, address).
- Orders: search, filters, status and payment status changes, printable packing invoices. Customers list with order totals.
- Live Chat inbox with unread badge and optional desktop alerts.
- Change password; sessions refresh automatically while a page is open.

**Live chat**

Built in, no third-party account. See [docs/CHAT.md](docs/CHAT.md).

**API**

The in-process API is also exposed at `/api/v1/ecommerce-svc/...` (Bearer-token auth for admin routes). See [docs/API.md](docs/API.md).

## Tech stack

- **Next.js 16** (App Router, Server Components and Server Actions), **React 19**, TypeScript
- **Tailwind CSS v4**; fonts Fraunces and Plus Jakarta Sans via `next/font/google`
- **Postgres on Neon**, through `@neondatabase/serverless` (WebSocket pool); plain `pg` is used automatically for a non-Neon database such as a local Postgres
- **jose** for admin JWTs, `node:crypto` scrypt for password hashes
- Zustand (cart, wishlist), TanStack Query, Tiptap (rich-text editor), `sanitize-html`, lucide-react icons

> This project targets a Next.js version with breaking changes compared to older releases (for example `src/proxy.ts` replaces `middleware.ts`). Before changing framework-level code, read the matching guide in `node_modules/next/dist/docs/`. See [AGENTS.md](AGENTS.md).

## Quick start

Needs Node.js **22.9 or newer**, npm, and a free [Neon](https://neon.tech) account. The longer step-by-step version, including Neon, Vercel and troubleshooting, is in [docs/SETUP.md](docs/SETUP.md).

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Neon project** and copy its **pooled** connection string (the host contains `-pooler`). Singapore is the closest region to Bangladesh.

3. **Create `.env.local`** from the template and fill it in:

   ```bash
   cp .env.example .env.local        # PowerShell: Copy-Item .env.example .env.local
   ```

   | Variable | What to put |
   | --- | --- |
   | `DATABASE_URL` | The pooled Neon connection string |
   | `JWT_SECRET` | At least 32 random characters. Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Your first admin login (password at least 8 characters). Only used by `npm run db:seed` |
   | `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally, your real `https://...` domain in production |

4. **Create the tables**

   ```bash
   npm run db:migrate
   ```

5. **Load the demo store and your admin account**

   ```bash
   npm run db:seed
   ```

   Add `-- --demo-orders` for a guided tour with 8 demo customers and 16 demo orders:
   `npm run db:seed -- --demo-orders`.
   **Warning:** `npm run db:seed -- --reset` deletes all store data (orders, customers, products, categories, settings, pages, images and chat conversations) before seeding. Admin accounts are kept. Never run it against a live shop.

6. **Start the app**

   ```bash
   npm run dev
   ```

7. Open <http://localhost:3000> for the shop and <http://localhost:3000/admin> for the admin panel. Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` then `tsc --noEmit` |
| `npm run db:migrate` | Apply new SQL files from `db/migrations/` (safe to repeat; applied files are skipped) |
| `npm run db:seed` | Demo catalogue, settings and first admin. Flags after `--`: `--demo-orders`, `--reset`, `--reset-admins`, `--help` |
| `npm run admin:create -- <email> <password> [name]` | Create an admin, or reset the password of an existing one (also revokes that admin's refresh tokens) |

The three `db:*` / `admin:*` scripts read `.env` and then `.env.local`. A value passed on the command line wins over both files, for example `DATABASE_URL=... npm run db:migrate`.

## Architecture

```
 Browser
   │
   ├─ Storefront and admin pages (React Server Components, Server Actions)
   │     reads:  src/lib/repository.ts        writes: src/lib/actions/*
   │            │
   │            ▼
   │     src/lib/server/api.ts     publicApi() / adminApi()      (a function call, no HTTP hop)
   │            │
   │            ▼
   │     dispatch()                src/server/router.ts          (route table, admin JWT check)
   │            │
   │            ▼
   │     modules                   src/server/modules/*.ts  (+ catalog/, sales/, chat/, auth/)
   │            │
   │            ▼
   │     src/server/db.ts  ───────►  Postgres (Neon)
   │
   ├─ /api/v1/ecommerce-svc/...    REST adapter: the same dispatch() over HTTP, for external clients
   ├─ /media/<folder>/<file>       images, read from the `media` table
   └─ /api/chat, /api/chat/messages  visitor chat (cookie identity), shares src/server/chat/service.ts
```

**One API, two doors.** Every endpoint is a `Route` (method, pattern, auth, handler) in `src/server/modules/*.ts`. `dispatch()` in `src/server/router.ts` matches a request to a route, checks the admin token when the route is `admin`, runs the handler and returns the standard `{ data, pagination?, message? }` JSON. The pages call `dispatch()` directly through `src/lib/server/api.ts`. The REST adapter at `src/app/api/v1/ecommerce-svc/[...path]/route.ts` calls the very same function, so the HTTP API can never drift from what the app uses. Details: [docs/API.md](docs/API.md).

**Media.** Uploaded images are stored in Postgres (`media` table, `bytea`) and served by `src/app/media/[...path]/route.ts` at `/media/<folder>/<file>` with a one-year immutable cache header. Records store the folder-relative path such as `products/merino-ruby_9f3a1c2b.webp`. Only PNG, JPEG, WebP, GIF and AVIF up to 4 MB are accepted (checked by MIME type and file signature); SVG uploads are refused.

**Admin authentication.**

- Sign-in creates a short-lived **access token** (HS256 JWT signed with `JWT_SECRET`, 15 minutes by default) and a **refresh token** (random, stored only as a SHA-256 hash, 30 days by default). Both are kept in httpOnly cookies (`sutora_admin_access`, `sutora_admin_refresh`).
- Refresh tokens **rotate**: each one works once. Presenting a token that was already used (more than 60 seconds ago) is treated as theft and signs that admin out everywhere. The 60-second grace absorbs parallel refreshes from several tabs.
- `src/proxy.ts` guards `/admin/*`. It redirects to `/admin/login` when there is no session and refreshes an expired access token when a page is opened. It only looks at the cookies; the API verifies the token signature on every admin call.
- `SessionKeeper` (a client component in the admin shell) refreshes the session shortly before it expires while an admin page is open, one tab at a time (Web Lock `sutora-admin-session`), through `POST /admin/session`.
- Changing a password revokes every refresh token of that admin.

**Caching.** Storefront reads (`publicApi` GETs) are cached for 60 seconds with the tag `storefront`, keyed by path and query. Admin writes (Server Actions) call `revalidateStorefront()`, and the REST adapter revalidates the same tag after any successful write, so edits show up immediately. Admin reads are never cached.

**Folder map**

```
db/migrations/           SQL migrations (0001_init.sql, 0002_chat.sql)
scripts/                 db-migrate.mjs, db-seed.mjs, create-admin.mjs (+ lib/: driver, demo data, demo artwork)
docs/                    SETUP.md, API.md, CHAT.md, brand/ (logo files and brand guide)
src/app/(storefront)/    shop pages
src/app/admin/           admin login, dashboard pages, invoices, /admin/session refresh route
src/app/api/             REST adapter (v1/ecommerce-svc) and visitor chat routes
src/app/media/           image serving route
src/proxy.ts             admin route guard and session refresh
src/lib/                 repository.ts (reads), actions/ (writes), server/ (api, session, mappers), brand.ts, delivery.ts, seo.ts, media.ts
src/server/              router.ts, http.ts, db.ts, modules/ (endpoints), catalog/, sales/, chat/, auth/
src/components/          storefront, admin, chat, product, layout and shared UI components
```

## Business rules that matter

- **Delivery charge** is fixed per area in `src/lib/delivery.ts`: **Inside Dhaka 80 BDT, Outside Dhaka 120 BDT.** The server uses this file to price every order and rejects a different amount. If you change a charge, also update the text in the default shipping policy (`src/lib/pages.ts`), any shipping page you edited in the admin panel, and the chat quick reply in `src/components/chat/AdminChatThread.tsx`.
- **Prices.** Each variant has a **selling price** (what the customer pays) and an optional **regular price** (shown struck through when higher). Over the API the regular price is `price`, the discount is `discountType` + `discountValue`, and `salePrice` is the derived selling price. A discount of 0 is allowed.
- **SKUs** are unique across the whole shop, ignoring upper/lower case. The admin form accepts new SKUs of 1 to 4 letters or digits and upper-cases them. The API itself accepts up to 32 characters of letters, digits, hyphens and underscores. SKUs are searchable in the shop and admin product search.
- **Orders are priced by the server.** Prices and totals sent by a client are ignored; the server re-reads prices from the database, checks stock and decrements it in one transaction, and increases each product's sold count.
- **Order statuses:** `pending`, `on_hold`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`, `completed`. New orders start as `pending` with payment `pending` and method `CASH`. Payment statuses: `pending`, `paid`, `failed`, `refunded`, `partially_refunded`.
- **Cancelled and returned orders** are "void": they do not count as revenue, and moving an order into one of these statuses puts its stock back and lowers the sold count. Moving it out again takes the stock again (never below zero).
- **Customers are identified by phone number** (Bangladeshi mobile, 11 digits starting `01`, for example `01712345678`). A new order updates that customer's saved name and address.
- **Invoice numbers** look like `SUT1001`: the prefix `SUT` (from `src/lib/brand.ts`) plus a counter that starts at 1001.
- **Time zone.** Date filters and dashboard periods use Asia/Dhaka calendar days.

## More documentation

- [docs/SETUP.md](docs/SETUP.md) — Neon, local setup, environment variables, deploying to Vercel, backups, troubleshooting
- [docs/API.md](docs/API.md) — every endpoint, authentication, errors and examples
- [docs/CHAT.md](docs/CHAT.md) — how the live chat works, limits, privacy
- [docs/brand/README.md](docs/brand/README.md) — logo files, colours, fonts and usage rules (brand copy lives in `src/lib/brand.ts`)

## Known limitations

- **One option group per product page.** The product page shows one button per variant under each option name. Mixing two options on a single product (for example Colour and Weight together) produces duplicate-looking buttons and no combination picker. Keep each product to a single option, or create one product per second option.
- **Customer lookup by phone is public.** `GET /public/users/phone/:phone` powers the checkout prefill and returns the saved name and address for any valid phone number. Anyone who guesses a number can read that customer's details. It is rate limited to 20 lookups per 10 minutes per IP (429), which slows enumeration but does not remove the exposure; consider removing the prefill before you grow.
- **No rate limiting on admin login.** Use a long, unique admin password. (Live chat has its own limits.)
- **Images live in Postgres.** This is simple and fine for a small catalogue. Images of deleted products or categories are not cleaned up automatically (only images replaced through the admin forms are). If the catalogue grows large, move images to object storage.
