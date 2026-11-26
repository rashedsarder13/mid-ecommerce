# Setup and deployment guide

This guide takes you from nothing to a live Sutora shop: a Neon database, a working local copy, and a deployment on Vercel. It assumes you are comfortable with npm and the command line but have not seen this codebase before.

Contents

1. [What you need](#1-what-you-need)
2. [Create the Neon database](#2-create-the-neon-database)
3. [Run it locally](#3-run-it-locally)
4. [Environment variables](#4-environment-variables)
5. [Admin accounts](#5-admin-accounts)
6. [Deploy to Vercel](#6-deploy-to-vercel)
7. [Post-deploy checklist](#7-post-deploy-checklist)
8. [Backups](#8-backups)
9. [Troubleshooting](#9-troubleshooting)
10. [Couriers (Steadfast, Pathao, RedX)](#10-couriers-steadfast-pathao-redx)

---

## 1. What you need

- **Node.js 22.9 or newer** (`node -v`). The project requires it (`engines` in `package.json`): the database scripts use `--env-file-if-exists`, and the Neon driver needs the `WebSocket` that ships with Node 22.
- **npm** (comes with Node).
- A **[Neon](https://neon.tech)** account. The free plan is enough to start.
- For deployment: a **[Vercel](https://vercel.com)** account and the code in a Git repository (GitHub, GitLab or Bitbucket).
- Optional: your own domain name.

---

## 2. Create the Neon database

1. Sign up at neon.tech and **create a project** (for example `sutora`).
2. **Region:** choose **AWS Asia Pacific (Singapore)**. It is the closest Neon region to Bangladesh and keeps every page and chat poll fast. If you deploy to Vercel, you will later set the Vercel function region to Singapore as well (section 6).
3. Open the project dashboard and click **Connect**. Pick the branch (`main`), the database (`neondb` by default) and the role, then switch **Connection pooling** on. Copy the connection string. It looks like this (the Neon dashboard changes from time to time, but the string always has this shape):

   ```
   postgresql://USER:PASSWORD@ep-something-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

4. **Pooled or direct?**

   | | Pooled | Direct |
   | --- | --- | --- |
   | How to tell | The host contains `-pooler` | Same host without `-pooler` |
   | Use it for | **The app** (`DATABASE_URL` locally and on Vercel). It copes with many short-lived serverless connections. | Tools that need a plain Postgres session, such as `pg_dump` (section 8). |
   | Migrations and seeding | Work with either string. | Work with either string. |

   Use the **pooled** string for `DATABASE_URL`.

5. The string contains your database password. Keep it private and never commit it. `.env.local` is already git-ignored.
6. **Recommended: give development its own branch.** In the Neon console open **Branches** and create a branch from `main` (for example `dev`). Use the `dev` branch's connection string in your local `.env.local`, and the `main` string only on Vercel. Then nothing you try on your computer (including `npm run db:seed -- --reset`) can touch live data.

A Neon free database suspends itself after a few minutes without traffic and wakes on the next request in about a second. That is normal. (While someone keeps a chat window or the admin chat tab visible, the chat checks the database every few seconds, which keeps it awake; see [CHAT.md](CHAT.md), section 4.)

---

## 3. Run it locally

```bash
npm install
cp .env.example .env.local        # PowerShell: Copy-Item .env.example .env.local
```

Edit `.env.local`:

- `DATABASE_URL`: the pooled Neon string from section 2.
- `JWT_SECRET`: at least 32 random characters. Generate one:

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: the first admin account (password at least 8 characters). Only `npm run db:seed` reads them.
- `NEXT_PUBLIC_SITE_URL`: `http://localhost:3000`.

Then create the tables, load the demo store and start the app:

```bash
npm run db:migrate
npm run db:seed
npm run dev
```

- `db:migrate` applies every SQL file in `db/migrations/` that has not been applied yet and records it in a `schema_migrations` table. Running it again does nothing. It prints `applied ...` or `skip ... (already applied)` for each file.
- `db:seed` fills an empty database with the demo store: 12 categories (Yarn and Tools & Notions group the others), 32 products (14 of them with colour or weight options) with openly licensed photos from `scripts/seed-images/` (credits in `CREDITS.md` there), 3 hero slides, a starting stock history, all stored in the database, and your first admin. With `--demo-orders` it also adds demo customers, orders and their courier shipments. If a catalogue already exists it skips the catalogue and only makes sure settings and an admin exist.
- Seed flags (put them after `--`):

  | Flag | Effect |
  | --- | --- |
  | `--demo-orders` | Also creates 8 demo customers and 16 demo orders over the last 30 days, handy for exploring the dashboard. Skipped if orders already exist. |
  | `--reset` | **Deletes all store data first**: orders, customers, products, categories, options, settings, pages, images and chat conversations. Admin accounts are kept, order numbers restart at 1001, then the demo store is created again. |
  | `--reset-admins` | **Deletes every admin account.** A new first admin is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. |
  | `--refresh-images` | For a store seeded before the photos existed: replaces the generated illustrations (products, categories, hero slides) with the photos from `scripts/seed-images/`, in place. Nothing else changes: ids, stock, orders, edits and images you uploaded are kept. Runs on its own. |
  | `--help` | Prints the usage text. |

Open <http://localhost:3000> (shop) and <http://localhost:3000/admin> (admin panel; sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`).

The demo store's contact details are placeholders (phone `01700-000000`, email `hello@sutora.shop`). Replace them in **Admin, Store Settings** before you go live.

**How the scripts find their settings.** `db:migrate`, `db:seed` and `admin:create` read `.env` and then `.env.local`. A variable set in your shell wins over both files, which is how you point a script at another database for one command (section 6):

```bash
DATABASE_URL="postgresql://..." npm run db:migrate          # bash
```

```powershell
$env:DATABASE_URL = "postgresql://..."; npm run db:migrate   # PowerShell
Remove-Item Env:DATABASE_URL                                 # clear it afterwards
```

---

## 4. Environment variables

Every variable in `.env.example`. Variables starting with `NEXT_PUBLIC_` (and `IMAGE_UNOPTIMIZED`) are fixed when the site is **built**, so after changing them you must redeploy. Change any variable on Vercel and the new value only applies to the next deployment.

| Variable | Required? | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Yes** | none | Postgres connection string. Use the pooled Neon string. Read by the app and by all three scripts. |
| `DATABASE_DRIVER` | No | `neon` when the host ends in `.neon.tech`, otherwise `pg` | Forces the database driver: `neon` (`@neondatabase/serverless`, WebSocket) or `pg` (node-postgres). Any other value is an error. You normally leave it unset; a local Postgres is detected automatically. |
| `JWT_SECRET` | **Yes** | none | At least 32 characters. Signs admin access tokens, and is mixed into the hashed visitor IP used for chat rate limits. Without a long enough secret, admin sign-in and every admin API call fail with a 500 "Server configuration error". |
| `JWT_ACCESS_TTL_SECONDS` | No | `900` (15 minutes) | Lifetime of an admin access token. A positive whole number. |
| `JWT_REFRESH_TTL_DAYS` | No | `30` | Lifetime of an admin refresh token (and of the session cookie). A positive whole number. |
| `ADMIN_EMAIL` | Only to seed | none | Email of the first admin created by `npm run db:seed` (only when no admin exists). The running app never reads it. |
| `ADMIN_PASSWORD` | Only to seed | none | Password for that first admin, at least 8 characters. Do not set it on Vercel. |
| `NEXT_PUBLIC_SITE_URL` | Recommended in production | `http://localhost:3000` | The public address of the shop, for example `https://sutora.shop`. Used for canonical links, `sitemap.xml`, `robots.txt` and social share previews. A trailing slash is ignored. |
| `IMAGE_UNOPTIMIZED` | No | off | Set to `1` to serve images as stored, without Next.js image optimization. A fallback if optimized images misbehave. |
| `NEXT_PUBLIC_CHAT_PROVIDER` | No | `native` | `native` (built-in chat) or `none` (no chat). |
| `API_DOCS` | No | on | `off` hides the Swagger UI (`/api/docs`) and the OpenAPI document. The API itself keeps working. |
| `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` | For Steadfast | none | Steadfast merchant API keys. See [section 10](#10-couriers-steadfast-pathao-redx). |
| `STEADFAST_WEBHOOK_TOKEN` | For Steadfast webhooks | none | The bearer token you enter in Steadfast's webhook settings. |
| `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `PATHAO_USERNAME`, `PATHAO_PASSWORD`, `PATHAO_STORE_ID` | For Pathao | none | Pathao merchant API credentials and the pickup store id. |
| `PATHAO_WEBHOOK_SECRET` | For Pathao webhooks | none | The secret you enter in Pathao's webhook settings. |
| `REDX_API_TOKEN` | For RedX | none | RedX open API token. |
| `REDX_WEBHOOK_TOKEN` | For RedX webhooks | none | Any long random string; part of the webhook URL you give RedX. |
| `STEADFAST_BASE_URL`, `PATHAO_BASE_URL`, `REDX_BASE_URL` | No | production URLs | Point a courier at its sandbox while testing. |
| `CRON_SECRET` | For the scheduled status sync | none | Protects `GET /api/cron/shipments`. |

About `JWT_SECRET`: changing it invalidates every access token that was already issued. Open admin pages renew themselves through their refresh token, so admins are usually not even asked to sign in again. If the secret leaked, change it **and** reset every admin password with `npm run admin:create` (section 5), which revokes their refresh tokens.

---

## 5. Admin accounts

There is no "create admin" screen. Admins are created from the command line, and passwords are stored as scrypt hashes.

- **First admin:** `npm run db:seed` creates it from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when the `admins` table is empty. If those variables are missing or invalid, the seed still finishes and tells you to run `admin:create`.
- **Add another admin, or reset a forgotten password:**

  ```bash
  npm run admin:create -- jane@example.com "a-strong-password" "Jane"
  ```

  The name is optional. If that email already exists (matching ignores upper/lower case), its password is replaced, the name is updated only if you gave one, and all of that admin's refresh tokens are revoked. The password must be at least 8 characters; quote it in the shell.
- **On the live database**, run it with `DATABASE_URL` set to the production string (section 3 shows bash and PowerShell).
- **Change your own password:** in the admin panel open **Change password** (`/admin/change-password`). All your refresh tokens are revoked, so you are taken back to the sign-in page.
- **Remove all admins:** `npm run db:seed -- --reset-admins`. Use with care, and make sure `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set so a new first admin is created.
- There is **no rate limit on sign-in attempts**, so use long, unique passwords.

---

## 6. Deploy to Vercel

### 6.1 Prepare the production database

Do this from your own computer, once, **before the first deploy**. Use the Neon `main` branch's pooled string (the one you will give Vercel).

```bash
# bash
export DATABASE_URL="postgresql://...main-branch-pooled-string..."
npm run db:migrate
```

```powershell
# PowerShell
$env:DATABASE_URL = "postgresql://...main-branch-pooled-string..."
npm run db:migrate
```

Then choose how the shop starts:

- **Ready-made store to edit:** `ADMIN_EMAIL=you@example.com ADMIN_PASSWORD="a-strong-password" npm run db:seed` (PowerShell: set both with `$env:` first). Do **not** add `--demo-orders` on a live shop; demo orders would show up in your dashboard and customer list.
- **Empty store:** skip the seed and run `npm run admin:create -- you@example.com "a-strong-password"`, then add your categories, products, hero slides and Store Settings in the admin panel.

Clear the variable when you are done (`unset DATABASE_URL` or `Remove-Item Env:DATABASE_URL`) so the production string does not linger in your shell.

### 6.2 Import the project

1. Push the code to your Git host.
2. In Vercel choose **Add New, Project**, pick the repository and import it. Vercel detects Next.js; leave the install, build and output settings at their defaults.
3. In the project settings make sure the **Node.js version is 22.x or newer**.
4. In **Settings, Environment Variables** add the variables below, ticking **Production** and **Preview** for each:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | the pooled Neon connection string |
   | `JWT_SECRET` | a long random string (generate it as in section 3; use a different one from your local one) |
   | `NEXT_PUBLIC_SITE_URL` | your final address, for example `https://sutora.shop` (or the `*.vercel.app` address for now) |
   | `NEXT_PUBLIC_CHAT_PROVIDER` | optional; `native` is the default |

   Do not add `ADMIN_EMAIL` or `ADMIN_PASSWORD` on Vercel; the running app does not use them.

   **Preview deployments** use the same variables unless you give them their own values. If a Preview deployment points at your production database, whatever you do on a preview (orders, edits, chat) happens on live data. Give Preview a Neon branch of its own if you use previews.
5. In **Settings, Functions** set the **Function Region** to the one closest to your database (Singapore for the Singapore Neon region). A function far from the database makes every page slower.
6. Click **Deploy**.

### 6.3 Domain and site URL

1. In **Settings, Domains** add your domain and follow Vercel's DNS instructions.
2. Set `NEXT_PUBLIC_SITE_URL` to the real `https://` address and **redeploy**, because the value is fixed at build time.
3. Check `https://your-domain/sitemap.xml` and `/robots.txt` show your domain. The sitemap is regenerated at most once an hour, so new products can take up to an hour to appear in it.

### 6.4 Updating later

When you pull or merge a change that adds a file to `db/migrations/`:

1. Run `npm run db:migrate` against the production database (as in 6.1) **before** the new code goes live.
2. Deploy.

Never edit a migration file that has already been applied. The runner identifies files by name and skips them, so an edit would never run. Add a new numbered file instead (`0003_...sql`). Each file runs in its own transaction, and there is no automatic rollback.

---

## 7. Post-deploy checklist

- [ ] The shop loads at your domain and product images show.
- [ ] Sign in at `/admin` with the admin you created.
- [ ] Change the admin password if you started with a temporary one (**Change password**), and remove `ADMIN_PASSWORD` from your local `.env.local`.
- [ ] **Admin, Store Settings:** replace the demo phone, email and address with your real ones. The phone appears in the chat window and in its automatic first reply.
- [ ] Replace the demo content with your own: products, categories, **Hero Slides** and **Home Sections**. Delete a category only after its products are deleted or moved (the admin panel refuses otherwise).
- [ ] **Admin, Pages:** read and edit the Shipping, Returns, Privacy and Terms pages. The default shipping text mentions 80 and 120 BDT; keep it in step with `src/lib/delivery.ts`.
- [ ] **Test an order end to end:** add a product to the cart, check out as a guest (Inside Dhaka), look at the confirmation page, find the order (`SUT1001` or the next number) in **Admin, Orders**, move it through `confirmed` and `delivered`. Place a second one and cancel it to see its stock come back. Cancelled orders do not count as revenue.
- [ ] **Test the chat:** open the shop in a private window, send a message from the chat button, then open **Admin, Live Chat** (`/admin/chat`), see the unread badge and reply. If the page says chat "isn't ready yet", the migrations have not been run on this database.
- [ ] `sitemap.xml` and `robots.txt` show your domain (section 6.3).
- [ ] Know how to restore the database (section 8).

---

## 8. Backups

Everything lives in Postgres: products, orders, customers, admin accounts, chat messages and the uploaded images. One database backup is a complete backup.

- **Neon history and restore.** Neon keeps a history of your database for a number of days that depends on your plan (check the current figure on neon.tech). Within that window you can restore a branch to an earlier moment, or create a new branch from a past point in time to look at old data without touching production. Look for the **Restore** / **Backup & Restore** option on the branch in the Neon console.
- **Snapshot before anything risky.** Create a Neon branch before running `db:seed -- --reset`, a large import, or a risky migration. A branch is an instant copy; delete it when you no longer need it.
- **Your own copy.** Now and then, download a dump with the **direct** connection string (the pooled one can be unreliable for dumps). You need the PostgreSQL client tools installed:

  ```bash
  pg_dump "postgresql://USER:PASSWORD@ep-something.ap-southeast-1.aws.neon.tech/neondb?sslmode=require" --no-owner -f sutora-backup.sql
  ```

  Restore into an empty database with `psql "<connection string>" -f sutora-backup.sql`. The dump includes the images, so it grows with your catalogue.

---

## 9. Troubleshooting

**Admin sign-in or admin pages show "Server configuration error: JWT_SECRET is missing or shorter than 32 characters"**
`JWT_SECRET` is not set for this environment, or it is too short. Set it (at least 32 characters) in `.env.local` and restart `npm run dev`, or in Vercel's environment variables and redeploy.

**"DATABASE_URL is not set"**
In a script: put it in `.env.local` or pass it inline (section 3). On Vercel: add `DATABASE_URL` for the right environment (Production or Preview) and redeploy.

**Admin sign-in says "Sign-in is unavailable right now. Please try again shortly."**
The app could not reach the database or the tables are missing. Check Vercel's function logs for a line starting `[auth] login failed:`, verify `DATABASE_URL`, run `npm run db:migrate`, and check the Neon project is not paused or over its limits.

**Pages or the API answer "Something went wrong."**
That is the safe message for an unexpected server error. The real error is in the server log (`[api] GET /path -> 500 ...` in Vercel's function logs or in the `npm run dev` terminal). The usual causes are a wrong `DATABASE_URL` and migrations that were never run.

**"The database has no tables yet. Run npm run db:migrate first" (from `db:seed`)**
Do what it says, then seed again.

**Chat: "Live chat isn't ready yet" in the admin, or customers see an error when they start a chat**
The chat tables come from `0002_chat.sql`. Run `npm run db:migrate` against the database the site uses, then reload.

**`DATABASE_DRIVER must be "neon" or "pg"`**
Fix or remove the variable. With a Neon connection string you do not need it.

**"The Neon driver needs the global WebSocket (Node >= 22)"**
Upgrade Node to 22.9 or newer (or set `DATABASE_DRIVER=pg` for a non-Neon database).

**Images show as broken, or `/media/...` returns 404**
`/media/<folder>/<file>` is served from this database's `media` table, so a 404 means that exact path is not in it. Typical causes: the products came from a different database than the images, or `db:seed -- --reset` wiped the images. Re-upload the image in the admin form. Open the image URL in the browser to tell a missing file (404) from an image-optimizer problem; in the second case try `IMAGE_UNOPTIMIZED=1` and redeploy.

**Image upload fails for large pictures on Vercel**
The app accepts up to 4 MB (PNG, JPEG, WebP, GIF or AVIF; SVG is refused), which fits under the request body limit Vercel applies to a function (4.5 MB at the time of writing). Resize large photos before uploading (for example 1600 px wide as WebP). Check Vercel's current limits if this still fails.

**`next build` fails while fetching fonts**
The site uses Fraunces and Plus Jakarta Sans through `next/font/google`. They are downloaded when the app is built and then served from your own domain; visitors' browsers never contact Google. The build machine therefore needs internet access to Google Fonts. On Vercel this works out of the box; on a restricted CI or behind a proxy, allow the request or retry.

**Admin sign-in "does nothing" on a production build opened over plain `http`**
In production the admin cookies are marked `Secure`, so browsers drop them on `http://` addresses (other than `localhost`). Use `https`, or `http://localhost:3000`.

**An order fails with "Some items in your cart are no longer available" or "some items just sold out"**
A product in the cart was deactivated, deleted or changed, or someone else bought the last units. The shopper should review the cart (an old cart can be cleared by removing its lines).

**I changed something directly in the database and the shop still shows the old data**
Storefront reads are cached for 60 seconds, and only changes made through the admin panel (or the REST API) flush that cache at once. Wait a minute.

---

## 10. Couriers (Steadfast, Pathao, RedX)

The admin can book parcels with Steadfast, Pathao and RedX directly from an order (or many orders at once from the order list), and record any other courier's tracking by hand. Each courier is optional: set the environment variables of the ones you use (locally in `.env.local`, on Vercel under **Settings → Environment Variables**, then redeploy). **Admin → Shipments** shows which couriers are connected and whether their webhook is set up.

| Courier | Where to get the credentials | Variables | Sandbox for testing |
| --- | --- | --- | --- |
| Steadfast | Steadfast merchant panel (portal.packzy.com) → API settings | `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` | none; book one real test parcel and cancel it in the portal |
| Pathao | Pathao merchant panel → Developer API | `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `PATHAO_USERNAME` (your merchant login), `PATHAO_PASSWORD`, `PATHAO_STORE_ID` | `PATHAO_BASE_URL=https://courier-api-sandbox.pathao.com` with Pathao's sandbox credentials |
| RedX | RedX merchant panel → Developer API | `REDX_API_TOKEN` | `REDX_BASE_URL=https://sandbox.redx.com.bd/v1.0.0-beta` |

**Pathao store id.** Set the four Pathao sign-in variables first, then call `GET /admin-app/couriers/pathao/stores` (Swagger UI at `/api/docs` makes this easy) to see your stores, and set `PATHAO_STORE_ID` to the pickup store's id. The Pathao access token is fetched and renewed automatically and shared by all server instances (table `courier_tokens`).

### Status updates (webhooks)

Couriers tell the shop when a parcel moves. Register these URLs in each courier's merchant panel and set the matching secret:

| Courier | Webhook URL | Secret |
| --- | --- | --- |
| Steadfast | `https://<your-domain>/api/webhooks/couriers/steadfast` | Enter a long random token as the webhook's bearer token in Steadfast, and the same value as `STEADFAST_WEBHOOK_TOKEN` |
| Pathao | `https://<your-domain>/api/webhooks/couriers/pathao` | Enter a long random secret in Pathao, and the same value as `PATHAO_WEBHOOK_SECRET`. Pathao checks the integration header the shop sends back; if Pathao's docs give you a different value than the one built in, set it as `PATHAO_WEBHOOK_INTEGRATION_SECRET` |
| RedX | `https://<your-domain>/api/webhooks/couriers/redx?token=<REDX_WEBHOOK_TOKEN>` | Pick a long random string for `REDX_WEBHOOK_TOKEN` and put it in the URL |

Generate a random secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

What the shop does with an update: **delivered** (or partially delivered) marks the order Delivered and a pending payment Paid; **returned** marks it Returned, which puts its stock back; everything else (picked up, in transit, on hold) is shown on the order's timeline.

### Scheduled sync (safety net)

If a webhook is missed, **Admin → Shipments → Refresh all statuses** asks the couriers directly. To do it automatically, set `CRON_SECRET` and call `GET https://<your-domain>/api/cron/shipments` on a schedule with the header `Authorization: Bearer <CRON_SECRET>`. On Vercel, add a `vercel.json` like the one below; Vercel Cron sends the header itself when `CRON_SECRET` is set (Hobby plans allow one run a day, Pro plans more often):

```json
{ "crons": [{ "path": "/api/cron/shipments", "schedule": "0 */3 * * *" }] }
```

### Before you rely on it

The integrations follow each courier's published merchant API and were tested against a stand-in server, not against live accounts. Book one test parcel per courier (in the sandbox where there is one), check that it appears in the courier's panel with the right cash-to-collect amount, and watch the order's shipping timeline change when the courier updates it. Couriers do not offer a common cancel API: **Cancel** in the admin frees the order for a new booking, but you must also cancel the parcel in the courier's portal if it has not been picked up.
