# WEAVER'S — The Artist of Yarn (Frontend Prototype)

A mobile-first ecommerce storefront and admin panel prototype for a yarn & crafting brand, built with Next.js. The storefront and admin panel are integrated with the Weavers backend API (see "Backend integration" below).

## Stack

- **Next.js 16 (App Router, Turbopack)** + **TypeScript** — the project had no existing framework, so this was chosen as a modern, widely-used full-stack React framework that lets a single codebase serve both the storefront and the admin panel (including server-only credential checks) without a separate backend service.
- **Tailwind CSS v4** for styling/design tokens.
- **Zustand** (with `persist`) for client-side cart and wishlist state, backed by `localStorage`.
- **lucide-react** for icons.
- Server Actions for all admin/checkout mutations (no separate REST layer needed for a prototype; see "API integration" below for how this maps to real APIs).

## Getting started

```bash
npm install
cp .env.example .env.local   # then edit values
npm run dev
```

Visit `http://localhost:3000` for the storefront and `http://localhost:3000/admin` for the admin panel.

### Environment variables (`.env.local`)

See `.env.example`.

- `NEXT_PUBLIC_API_BASE_URL` (required) — the backend API including its `/api` prefix, e.g. `http://localhost:3060/api`. The backend (`taghyeer-weavers`) must be running with its database, and Data and admin calls are made server-side. Uploaded files are shown from `<origin of NEXT_PUBLIC_API_BASE_URL>/public/<path>` (admin uploads use `POST /admin-app/media`; folders: categories, brands, products, slides, settings), and records store the returned folder-relative path such as `products/shirt_ab12.webp`.
- `API_SERVICE_NAME` (optional) — the backend`s `SERVICE_NAME` (default `ecommerce`).

The admin panel signs in with an **admin account created in the backend** (`npm run admin:create -- <email> <password>` in the backend repo).


## Backend integration

All data goes through `src/lib/repository.ts` (reads) and the Server Actions in `src/lib/actions/*` (writes), which call the backend through `src/lib/server/api.ts`. Backend rows are converted to the UI types in `src/lib/server/mappers.ts`.

- **Auth** — `/admin/login` posts to `POST /public/auth/login`; the JWT access token and rotating refresh token are stored in httpOnly cookies. `src/proxy.ts` refreshes an expired access token (`POST /public/auth/refresh`) before admin pages load; a failed refresh sends the admin back to the login page.
- **Storefront (`user-app` / `public`)** — categories, header categories, products (list, by category, by slug), settings (logo/contact/hero sliders), CMS pages (`/privacy`, `/terms`, `/returns`, `/shipping` render the backend page with that slug when it exists) and order creation (`POST /public/orders`, cash on delivery).
- **Admin (`admin-app`)** — variant options (`/admin/variants`: attributes and their values, picked by the product form's searchable dropdowns), homepage sections (`/admin/home-sections`: up to 6 feature categories with serial and a custom label saved in the category's `campaigns` field, shown on the home page from `GET /user-app/products/feature-categories`), dashboard report, products (with attributes and variants), categories (+ header/"featured" selection), orders (list, detail, status), settings and hero slides (`sliders`), and image upload (`/admin-app/media`).
- **Not in the UI** — brands, coupons, pages management, attribute management screens and bulk order status have backend endpoints but no screens here yet.

### Things that differ from the old mock

- Every product needs a discount: the backend rejects a discount of 0, so the admin form requires a compare-at price above the selling price.
- Product specifications and the per-product "featured" flag have no backend fields. "Featured Picks" on the home page shows best sellers; "featured categories" are the backend header categories (max 3).
- Hero slides are an image plus a link (the backend stores only those).
- Only backend data (logo, phone, email, address) is shown dynamically. Brand name, tagline, footer text and trust badges are static in the code; delivery charges (`DELIVERY_AREAS` in `src/lib/delivery.ts`) must match the backend.
- The order-confirmation page shows the order this browser just placed (kept in sessionStorage) because order lookup is admin-only on the backend.
- The backend does not recalculate order totals/prices, so the storefront submits them as-is.


## Cart & wishlist

Cart and wishlist are guest-friendly and **only** stored in the browser (`localStorage` via Zustand `persist`), so no login is required to shop. They are not sent to the server until checkout is submitted.

## Checkout & orders

Checkout is guest-only. Submitting the form calls a Server Action (`createOrderAction`) which validates the customer fields, computes the delivery charge from the chosen delivery area (Inside / Outside Dhaka, `src/lib/delivery.ts`) and posts the order to `POST /public/orders` with `paymentMethod: CASH` and `orderArea: INSIDE | OUTSIDE` (the backend fixes the charge at 80 / 120 BDT and validates the totals). The backend has no remarks field, so the note is kept inside `orderAddress`. The customer is identified by mobile number, and `GET /public/users/phone/:phone` pre-fills the name and address for returning customers. The confirmation page shows the order summary held in this browser's sessionStorage.

## Admin panel

- `/admin/login` is a public login screen (email + password of a backend admin account); every other `/admin/*` route is guarded by `src/proxy.ts`, which checks the JWT session cookies and refreshes them when the access token expires.
- Login and token refresh are done against the backend (`src/lib/actions/auth.ts`, `src/lib/server/session.ts`); credentials never reach client-side JavaScript.
- Dashboard, Products, Categories (with featured-category picker, max 3), Hero Slides, Orders (with status updates) and Store Settings (logo/contact) read and write through the backend API.

## Known limitations / what's intentionally out of scope for this phase

- **No real product photography** — all product/category/hero images are generated, stable local SVG placeholders (`scripts/generate-placeholders.mjs`) rather than external stock photos, so the prototype never depends on network image hosts and never shows broken images. Replace the files in `public/products`, `public/categories`, and `public/hero` (or point `images` fields to real URLs via the admin panel) with real photography later. Background art SVGs intentionally carry **no baked-in text** — headings/labels are always rendered as real HTML on top (see Design Refresh below), so swapping an image never risks duplicated or misaligned captions.
- **No real payment processing** — Cash on Delivery is the only method, as specified, and no payment gateway integration exists.
- All prices are in BDT; there is no currency switcher.

## Design refresh (logo, theme, navigation, motion)

The storefront was restyled around the supplied brand logo:

- **Logo** — the provided ink-line logo (`public/logo.png`, plus an icon-only crop at `public/logo-mark.png` and a generated favicon at `public/icon.png`) is used throughout via a single `<Logo>` component (`src/components/ui/Logo.tsx`), which also handles the inverted (white) variant used on dark surfaces like the footer.
- **Theme colors** — the palette in `src/app/globals.css` was changed from the original oxblood (`#600C01`) to a warm terracotta/burnt-sienna system (`--color-brand: #B5502E`, with `--color-brand-dark`, `--color-ink`, `--color-cream`, `--color-sand`, `--color-gold`) chosen to sit naturally against the logo's black line art and read as warm/artisanal for a yarn brand. All existing `bg-brand` / `text-brand` / etc. Tailwind usages picked up the new palette automatically since only the CSS variables changed.
- **Header structure** — split into two independent pieces: the main nav bar which is `sticky` with a glassmorphism treatment (`.glass-nav` in `globals.css`: translucent background + `backdrop-filter: blur`) so page content blurs through it while scrolling. Both the top bar and the footer share one dark "charcoal" background color (`--color-charcoal`) so they bookend the page consistently.
- **Header search** — the always-visible desktop search field was replaced with a search icon (next to the wishlist/cart icons) that opens a small popover input on click (`src/components/layout/SearchPopover.tsx`). On mobile, tapping the search icon instead reveals a full-width search bar in its own row directly beneath the sticky nav (part of `SiteHeader`'s mobile markup), matching how a dedicated search section would look, but toggled rather than always-on.
- **Logo & nav placement** — on desktop, the logo now sits *inside* the centered nav cluster (Logo + Home + Products + Categories + all three featured-category links), which is centered as one group using a `flex justify-center` row with the wishlist/cart/search icons absolutely positioned at the right edge (so icon width never skews the centering). On mobile, the logo is centered in the top bar between the hamburger and the search icon.
- **Mobile navigation** — the hamburger is an animated 3-line-to-✕ button (`src/components/ui/AnimatedMenuButton.tsx`). The slide-in drawer (`src/components/layout/MobileSidebar.tsx`) shows: the logo, a plain top-bar-style phone/currency row (`TopBarContent`, shared with the desktop top bar, reused here in its light variant rather than as a separate boxed "card"), a search field, a nav list with **categories collapsed into an accordion** (each row showing a thumbnail), **featured categories listed as plain rows in that same nav list** (not a separate chip section), and wishlist/cart as two quick-access tiles with live counts at the bottom. A persistent mobile-only bottom tab bar (`src/components/layout/MobileBottomNav.tsx`: Home / Shop / Wishlist / Cart) gives wishlist and cart their own presentation outside the header; it's hidden on product-detail pages, which get their own sticky bottom purchase bar instead.
- **Product detail (mobile)** — the wishlist toggle sits as a floating icon over the gallery image (freeing the CTA row to just Add to Cart / Buy Now), and a sticky bottom bar with price + both CTAs uses a shared `.fixed-bar-padding` utility (comfortable padding plus `env(safe-area-inset-bottom)`) so it never feels cramped against the screen edge on notched phones.
- **Depth & interaction system** — a shared `.surface` / `.surface-interactive` utility (`src/app/globals.css`) gives cards, panels, and tables a consistent soft warm-toned border and shadow ("dim lighting"), with a gentle lift-on-hover for interactive cards; buttons and cards also got small press/scale micro-interactions.
- **Ambient background** — a fixed, very low-opacity layer of large, soft dark gradient glows (`.ambient-pattern` in `globals.css`: layered `radial-gradient`s, no images) drifts slowly via a single `transform` animation. It's deliberately out-of-focus and low-contrast so it reads as ambience rather than a pattern, and is disabled entirely under `prefers-reduced-motion`.
- **Loading & empty states** — `SafeImage` now shows a shimmering skeleton (`.skeleton`) until each image loads, and list/grid loading states across the storefront use the same shimmer instead of a flat pulse, so perceived performance stays smooth even before images arrive.

## Verification performed

The following flows were manually exercised end-to-end (via an automated headless-browser pass) both before and after the design refresh: browse → search/filter → variant selection → cart → guest checkout → mock confirmation; admin login/logout, protected-route redirect, product list rendering. All passed, including out-of-stock variant handling (disabled, cannot be added to cart) and the "select a variant first" prompt (which auto-scrolls the variant selector into view when triggered from the mobile sticky bar).
