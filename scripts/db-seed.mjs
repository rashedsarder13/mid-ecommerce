// Fills a fresh database with the Sutora demo store: settings, categories (two levels), attributes, products with
// colour variants, product and category photos (scripts/seed-images, see scripts/fetch-seed-images.mjs; generated
// SVG artwork stands in for any photo that is missing), stored in the `media` table, and the first admin account.
//
// Usage: npm run db:seed [-- <flags>]
//   (no flags)       seed the catalogue, settings and first admin (skips the catalogue when one exists)
//   --reset          wipe all store data first (orders, customers, catalogue, settings, pages, media, chat);
//                    admins are kept, order numbers restart at 1001
//   --reset-admins   also delete every admin account (needs ADMIN_EMAIL + ADMIN_PASSWORD to create a new one)
//   --demo-orders    also create 8 demo customers and 16 demo orders spread over the last 30 days
//   --refresh-images swap the generated SVG artwork of an already seeded store for the photos in
//                    scripts/seed-images (in place: ids, stock, orders and edits are kept; nothing else changes)
//   --help           show this text
//
// The first admin is created from ADMIN_EMAIL + ADMIN_PASSWORD (min. 8 characters) when no admin exists yet.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, describeError, hashPassword } from "./lib/db.mjs";
import {
  CATEGORIES,
  CATEGORY_AGE_DAYS,
  COLOURS,
  DEMO_CUSTOMERS,
  DEMO_ORDERS,
  PRODUCTS,
  SETTINGS,
  SLIDES,
  STATUS_AGE_HOURS,
  WEIGHTS,
  buildDescription,
  salePriceOf,
} from "./lib/seed-data.mjs";
import { categoryImage, heroImage, heroOverlay, productImage } from "./lib/seed-art.mjs";

const HELP = `Usage: npm run db:seed [-- <flags>]

  (no flags)       seed the demo catalogue, settings and the first admin
  --reset          wipe all store data first (admins are kept; order numbers restart at 1001)
  --reset-admins   also delete every admin account
  --demo-orders    also create demo customers and orders
  --refresh-images replace the generated artwork of an existing store with the downloaded photos (in place)
  --help           show this help

Environment: DATABASE_URL (required), ADMIN_EMAIL + ADMIN_PASSWORD (first admin, password >= 8 characters).`;

const KNOWN_FLAGS = new Set(["--reset", "--reset-admins", "--demo-orders", "--refresh-images", "--help"]);

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DHAKA_OFFSET_MS = 6 * HOUR_MS;
const SHIPPING = { INSIDE: 80, OUTSIDE: 120 };
const DEMO_SKUS = [...new Set(DEMO_ORDERS.flatMap((o) => o.items.map(([sku]) => sku)))];
const SEED_IMAGES = join(dirname(fileURLToPath(import.meta.url)), "seed-images");
const ADMIN_HINT = 'Run  npm run admin:create -- you@example.com "a-strong-password"  to create the first admin.';

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const slugify = (value) =>
  String(value).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Folder-relative media path with a content hash, so a re-seed with changed art never hits a stale cache. */
function mediaPath(folder, base, data, ext) {
  const hash = createHash("sha1").update(data).digest("hex").slice(0, 8);
  return `${folder}/${base}_${hash}.${ext}`;
}

/** The downloaded photo for a seed image, if there is one (scripts/seed-images/<folder>/<base>.webp). */
function seedPhoto(folder, base) {
  const file = join(SEED_IMAGES, folder, `${base}.webp`);
  return existsSync(file) ? readFileSync(file) : null;
}

/**
 * Hero banners from photos: each slide's photo (scripts/seed-images/slides/<file>.webp) with its headline laid
 * over it. Returns file -> webp; a slide without a photo (or without the sharp library) keeps its generated art.
 */
async function composeSlides() {
  const out = new Map();
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return out;
  }
  for (const s of SLIDES) {
    const photo = seedPhoto("slides", s.file);
    if (!photo) continue;
    const banner = await sharp(photo)
      .resize(1600, 800, { fit: "cover" })
      .composite([{ input: Buffer.from(heroOverlay(s.art), "utf8"), top: 0, left: 0 }])
      .webp({ quality: 78, effort: 5 })
      .toBuffer();
    out.set(s.file, banner);
  }
  return out;
}

/**
 * Multi-row INSERT with parameters. Table/column names come from this file only, never from user input.
 * `casts` maps a column to a SQL cast suffix (e.g. "::jsonb").
 */
async function bulkInsert(client, table, columns, rows, { casts = {}, suffix = "" } = {}) {
  if (rows.length === 0) return { rows: [], rowCount: 0 };
  const perChunk = Math.max(1, Math.floor(60000 / columns.length));
  let last = null;
  const all = [];
  for (let i = 0; i < rows.length; i += perChunk) {
    const chunk = rows.slice(i, i + perChunk);
    const params = [];
    const tuples = chunk.map((row) => {
      const slots = columns.map((col, c) => {
        params.push(row[c]);
        return `$${params.length}${casts[col] ?? ""}`;
      });
      return `(${slots.join(", ")})`;
    });
    last = await client.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES ${tuples.join(", ")} ${suffix}`, params);
    all.push(...last.rows);
  }
  return { rows: all, rowCount: rows.length };
}

const iso = (ms) => new Date(ms).toISOString();

/** UTC milliseconds of today's 00:00 in Asia/Dhaka. */
function dhakaMidnightMs(now) {
  const d = new Date(now + DHAKA_OFFSET_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - DHAKA_OFFSET_MS;
}

/* ------------------------------------------------------------------ */
/* Catalogue (pure: builds rows + images, no database access)           */
/* ------------------------------------------------------------------ */

function buildCatalog(now, slidePhotos = new Map()) {
  const media = [];
  let photos = 0;
  /** Stores the downloaded photo for folder/base when there is one, else the generated SVG (built lazily). */
  const addMedia = (folder, base, makeSvg) => {
    const photo = folder === "slides" ? slidePhotos.get(base) ?? null : seedPhoto(folder, base);
    const data = photo ?? Buffer.from(makeSvg(), "utf8");
    const ext = photo ? "webp" : "svg";
    const path = mediaPath(folder, base, data, ext);
    if (!media.some((m) => m.path === path)) {
      if (photo) photos++;
      media.push({ path, folder, originalName: `${base}.${ext}`, data, contentType: photo ? "image/webp" : "image/svg+xml" });
    }
    return path;
  };

  const slides = SLIDES.map((s) => ({ image: addMedia("slides", s.file, () => heroImage(s.art)), url: s.url }));

  const categories = CATEGORIES.map((c) => ({
    ...c,
    image: addMedia("categories", c.slug, () => categoryImage({ bg: c.bg, art: c.art, tint: c.tint, scale: c.scale, id: `c${c.slug.replace(/-/g, "")}` })),
    createdAt: now - CATEGORY_AGE_DAYS * DAY_MS,
  }));
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const colourOrder = [];
  const products = PRODUCTS.map((p, index) => {
    const category = categoryBySlug.get(p.category);
    if (!category) throw new Error(`Product "${p.name}" uses unknown category "${p.category}".`);
    const createdAt = now - p.ageDays * DAY_MS - ((index * 7) % 20) * HOUR_MS;
    const description = buildDescription(p.intro, p.specs);
    const defs = p.variants ?? [{ sku: p.sku, stock: p.stock }];
    const hasOptions = !!p.variants;
    const colourVariants = defs.some((v) => v.colour);

    let sharedImage = null;
    const variants = defs.map((v, position) => {
      const price = v.price ?? p.price;
      const discount = v.discount ?? p.discount ?? null;
      const salePrice = salePriceOf(price, discount);
      if (salePrice > price || salePrice < 0) throw new Error(`Bad price for ${v.sku}.`);
      if (!/^[A-Za-z0-9]{1,4}$/.test(v.sku)) throw new Error(`SKU "${v.sku}" must be 1-4 letters or digits.`);

      let image;
      if (colourVariants) {
        const hex = COLOURS[v.colour];
        if (!hex) throw new Error(`Unknown colour "${v.colour}".`);
        if (!colourOrder.includes(v.colour)) colourOrder.push(v.colour);
        image = addMedia("products", `${p.slug}-${slugify(v.colour)}`, () =>
          productImage({ art: p.art, tint: hex, name: p.name, sub: v.colour, id: `p${v.sku.toLowerCase()}` })
        );
      } else {
        // simple products and weight variants share one image
        sharedImage ??= addMedia("products", p.slug, () =>
          productImage({ art: p.art, tint: p.tint, name: p.name, sub: p.imageSub ?? "", id: `p${v.sku.toLowerCase()}` })
        );
        image = sharedImage;
      }

      return {
        id: randomUUID(),
        sku: v.sku,
        price,
        discountType: discount?.type ?? "fixed",
        discountValue: discount?.value ?? 0,
        salePrice,
        isInventory: p.inventory !== false,
        quantity: p.inventory === false ? 0 : v.stock,
        image,
        position,
        colour: v.colour ?? null,
        weight: v.weight ?? null,
        createdAt,
      };
    });

    const gallery = [...new Set(variants.map((v) => v.image))];
    return {
      id: randomUUID(),
      name: p.name,
      slug: p.slug,
      categorySlug: p.category,
      thumbnail: variants[0].image,
      gallery,
      shortDescription: p.short,
      description,
      isAttributes: hasOptions,
      soldCount: p.sold,
      createdAt,
      variants,
    };
  });

  return { media, photos, slides, categories, products, colourOrder };
}

/* ------------------------------------------------------------------ */
/* Steps                                                                */
/* ------------------------------------------------------------------ */

async function resetStore(client, { resetAdmins }) {
  const names = ["orders", "order_products", "customers", "product_variant_attributes", "product_variants", "products", "attribute_values", "attributes", "categories", "settings", "pages", "media"];
  for (const extra of ["shipment_events", "shipments", "stock_movements", "courier_tokens"]) if (await hasTable(client, extra)) names.unshift(extra);
  const optional = await client.query("SELECT to_regclass('chat_messages') AS msgs, to_regclass('chat_conversations') AS convs");
  if (optional.rows[0].msgs) names.unshift("chat_messages");
  if (optional.rows[0].convs) names.unshift("chat_conversations");
  await client.query(`TRUNCATE ${names.join(", ")} RESTART IDENTITY`);
  await client.query("ALTER SEQUENCE order_serial_seq RESTART WITH 1001");
  if (resetAdmins) await client.query("DELETE FROM admins");
}

async function seedCatalog(client, now) {
  const catalog = buildCatalog(now, await composeSlides());

  // images first: everything below references them by path
  await bulkInsert(
    client,
    "media",
    ["path", "folder", "original_name", "content_type", "size", "data"],
    catalog.media.map((m) => [m.path, m.folder, m.originalName, m.contentType, m.data.length, m.data]),
    { suffix: "ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data, size = EXCLUDED.size, content_type = EXCLUDED.content_type" }
  );

  await client.query(
    `INSERT INTO settings (id, logo, sliders, phone, email, address, updated_at)
     VALUES (1, NULL, $1::jsonb, $2, $3, $4, now())
     ON CONFLICT (id) DO UPDATE SET logo = NULL, sliders = EXCLUDED.sliders, phone = EXCLUDED.phone,
       email = EXCLUDED.email, address = EXCLUDED.address, updated_at = now()`,
    [JSON.stringify(catalog.slides), SETTINGS.phone, SETTINGS.email, SETTINGS.address]
  );

  const categoryRows = await bulkInsert(
    client,
    "categories",
    ["name", "slug", "image", "parent_id", "header_category", "header_serial", "feature_category", "feature_serial", "campaigns", "created_at", "updated_at"],
    catalog.categories.map((c) => [
      c.name, c.slug, c.image, null, !!c.header, c.header ?? null, !!c.feature, c.feature?.serial ?? null, c.feature?.label ?? null,
      iso(c.createdAt), iso(c.createdAt),
    ]),
    { suffix: "RETURNING id, slug" }
  );
  const categoryId = new Map(categoryRows.rows.map((r) => [r.slug, r.id]));
  const children = catalog.categories.filter((c) => c.parent);
  for (const c of children) if (!categoryId.has(c.parent)) throw new Error(`Category "${c.slug}" has unknown parent "${c.parent}".`);
  if (children.length > 0) {
    await client.query(
      "UPDATE categories c SET parent_id = v.parent FROM unnest($1::int[], $2::int[]) AS v(id, parent) WHERE c.id = v.id",
      [children.map((c) => categoryId.get(c.slug)), children.map((c) => categoryId.get(c.parent))]
    );
  }

  // attributes: Colour (values used by the products) and Weight
  const colourAttr = { id: randomUUID(), name: "Colour", slug: "colour" };
  const weightAttr = { id: randomUUID(), name: "Weight", slug: "weight" };
  await bulkInsert(client, "attributes", ["id", "name", "slug", "created_at"], [colourAttr, weightAttr].map((a) => [a.id, a.name, a.slug, iso(Date.now())]));
  const values = [
    ...catalog.colourOrder.map((v) => ({ attr: colourAttr, value: v })),
    ...WEIGHTS.map((v) => ({ attr: weightAttr, value: v })),
  ].map((v) => ({ ...v, id: randomUUID() }));
  await bulkInsert(client, "attribute_values", ["id", "attribute_id", "value", "slug", "created_at"], values.map((v) => [v.id, v.attr.id, v.value, slugify(v.value), iso(Date.now())]));
  const valueId = new Map(values.map((v) => [`${v.attr.name}:${v.value}`, v.id]));

  await bulkInsert(
    client,
    "products",
    ["id", "name", "slug", "category_id", "thumbnail_image", "gallery_images", "short_description", "description", "is_attributes", "is_active", "sold_count", "created_at", "updated_at"],
    catalog.products.map((p) => [
      p.id, p.name, p.slug, categoryId.get(p.categorySlug), p.thumbnail, p.gallery, p.shortDescription, p.description,
      p.isAttributes, true, p.soldCount, iso(p.createdAt), iso(p.createdAt),
    ]),
    { casts: { gallery_images: "::text[]" } }
  );

  const variantRows = [];
  const pvaRows = [];
  for (const p of catalog.products) {
    for (const v of p.variants) {
      variantRows.push([
        v.id, p.id, v.sku, v.price, v.discountType, v.discountValue, v.salePrice, v.isInventory, v.quantity, v.image, v.position,
        iso(v.createdAt), iso(v.createdAt),
      ]);
      if (v.colour) pvaRows.push([v.id, colourAttr.id, valueId.get(`Colour:${v.colour}`)]);
      if (v.weight) pvaRows.push([v.id, weightAttr.id, valueId.get(`Weight:${v.weight}`)]);
    }
  }
  await bulkInsert(
    client,
    "product_variants",
    ["id", "product_id", "sku", "price", "discount_type", "discount_value", "sale_price", "is_inventory", "quantity", "image", "position", "created_at", "updated_at"],
    variantRows
  );
  await bulkInsert(client, "product_variant_attributes", ["variant_id", "attribute_id", "attribute_value_id"], pvaRows);
  await seedStockHistory(client);
  return { photos: catalog.photos };
}

/**
 * Swaps generated seed artwork for photos in an existing store, in place. Every referenced image path that is a
 * seed SVG ("<folder>/<base>_<hash>.svg") and has a photo for <base> is pointed at the photo; ids, stock, orders
 * and admin edits are untouched, and images an admin uploaded are never matched. The replaced SVGs are deleted.
 */
async function refreshImages(client) {
  const slidePhotos = await composeSlides();
  const photoFor = (folder, base) => (folder === "slides" ? slidePhotos.get(base) ?? null : seedPhoto(folder, base));
  const { rows } = await client.query(`
    SELECT thumbnail_image AS p FROM products
    UNION SELECT unnest(gallery_images) FROM products
    UNION SELECT image FROM product_variants
    UNION SELECT image FROM categories
    UNION SELECT s->>'image' FROM settings, jsonb_array_elements(CASE WHEN jsonb_typeof(sliders) = 'array' THEN sliders ELSE '[]'::jsonb END) s
    UNION SELECT product_image FROM order_products
    UNION SELECT variant_image FROM order_products`);

  const pairs = [];
  const media = new Map();
  for (const { p } of rows) {
    const m = typeof p === "string" ? p.match(/^(products|categories|slides)\/(.+)_[0-9a-f]{8}\.svg$/) : null;
    if (!m) continue;
    const data = photoFor(m[1], m[2]);
    if (!data) continue;
    const path = mediaPath(m[1], m[2], data, "webp");
    pairs.push([p, path]);
    media.set(path, [path, m[1], `${m[2]}.webp`, "image/webp", data.length, data]);
  }
  if (pairs.length === 0) return { swapped: 0, added: 0, removed: 0 };

  await bulkInsert(client, "media", ["path", "folder", "original_name", "content_type", "size", "data"], [...media.values()], {
    suffix: "ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data, size = EXCLUDED.size, content_type = EXCLUDED.content_type",
  });
  await client.query("CREATE TEMP TABLE img_map (old text PRIMARY KEY, new text NOT NULL) ON COMMIT DROP");
  await client.query("INSERT INTO img_map (old, new) SELECT * FROM unnest($1::text[], $2::text[])", [pairs.map((x) => x[0]), pairs.map((x) => x[1])]);

  await client.query("UPDATE products p SET thumbnail_image = m.new FROM img_map m WHERE p.thumbnail_image = m.old");
  await client.query(`
    UPDATE products SET gallery_images = ARRAY(
      SELECT COALESCE(m.new, g.path) FROM unnest(gallery_images) WITH ORDINALITY AS g(path, i) LEFT JOIN img_map m ON m.old = g.path ORDER BY g.i)
     WHERE gallery_images && (SELECT array_agg(old) FROM img_map)`);
  await client.query("UPDATE product_variants v SET image = m.new FROM img_map m WHERE v.image = m.old");
  await client.query("UPDATE categories c SET image = m.new FROM img_map m WHERE c.image = m.old");
  await client.query(`
    UPDATE settings SET sliders = (
      SELECT jsonb_agg(CASE WHEN m.new IS NULL THEN s.slide ELSE jsonb_set(s.slide, '{image}', to_jsonb(m.new)) END ORDER BY s.i)
        FROM jsonb_array_elements(sliders) WITH ORDINALITY AS s(slide, i) LEFT JOIN img_map m ON m.old = s.slide->>'image')
     WHERE jsonb_typeof(sliders) = 'array' AND jsonb_array_length(sliders) > 0`);
  await client.query("UPDATE order_products o SET product_image = m.new FROM img_map m WHERE o.product_image = m.old");
  await client.query("UPDATE order_products o SET variant_image = m.new FROM img_map m WHERE o.variant_image = m.old");

  // The old artwork is now unused (unless a content page embeds it).
  const removed = await client.query(
    "DELETE FROM media WHERE path IN (SELECT old FROM img_map) AND NOT EXISTS (SELECT 1 FROM pages WHERE pages.details LIKE '%' || media.path || '%')"
  );
  return { swapped: pairs.length, added: media.size, removed: removed.rowCount };
}

/** True when a table exists (newer features are skipped on an older schema). */
async function hasTable(client, name) {
  return !!(await client.query("SELECT to_regclass($1) AS t", [name])).rows[0].t;
}

/**
 * A little stock history on top of the opening balances the database trigger records for every new variant:
 * a supplier delivery, a stock count and a damaged unit.
 */
async function seedStockHistory(client) {
  if (!(await hasTable(client, "stock_movements"))) return;
  const context = (reason, reference, note) =>
    client.query(
      "SELECT set_config('sutora.stock_reason', $1, true), set_config('sutora.stock_reference', $2, true), set_config('sutora.stock_note', $3, true)",
      [reason, reference ?? "", note ?? ""]
    );
  const adjust = async (reason, reference, note, changes) => {
    await context(reason, reference, note);
    for (const [sku, delta] of changes) {
      await client.query("UPDATE product_variants SET quantity = GREATEST(quantity + $2, 0), updated_at = now() WHERE lower(sku) = lower($1)", [sku, delta]);
    }
  };
  await adjust("restock", "PO-2026-014", "Monthly delivery from the mill", [["HC01", 24], ["EA01", 12], ["PB04", 10]]);
  await adjust("stock_count", "COUNT-NOV", "Shelf count", [["SM01", -2]]);
  await adjust("damaged", null, "Water damage in the store room", [["RC03", -1]]);
  await context("", "", "");
}

/** Customers + orders built from the products currently in the database (snapshot like the live order flow). */
async function seedDemoOrders(client, now) {
  const existing = await client.query("SELECT count(*)::int AS n FROM orders");
  if (existing.rows[0].n > 0) return { skipped: "orders already exist (use --reset to start over)" };

  const found = await client.query(
    `SELECT v.id AS variant_id, v.sku, v.price::float8 AS price, v.sale_price::float8 AS sale_price, v.image AS variant_image,
            p.id AS product_id, p.name, p.slug, p.thumbnail_image, p.created_at,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('name', a.name, 'value', av.value) ORDER BY a.name)
                      FROM product_variant_attributes pva
                      JOIN attributes a ON a.id = pva.attribute_id
                      JOIN attribute_values av ON av.id = pva.attribute_value_id
                      WHERE pva.variant_id = v.id), '[]'::jsonb) AS attrs
       FROM product_variants v JOIN products p ON p.id = v.product_id
      WHERE lower(v.sku) = ANY($1::text[])`,
    [DEMO_SKUS.map((s) => s.toLowerCase())]
  );
  const bySku = new Map(found.rows.map((r) => [r.sku.toLowerCase(), r]));
  const missing = DEMO_SKUS.filter((s) => !bySku.has(s.toLowerCase()));
  if (missing.length > 0) return { skipped: `the demo products are not in the catalogue (missing SKUs: ${missing.join(", ")})` };

  const midnight = dhakaMidnightMs(now);
  const orders = DEMO_ORDERS.map((o, i) => {
    const lines = o.items.map(([sku, quantity]) => ({ ...bySku.get(sku.toLowerCase()), quantity }));
    let createdAt = midnight - o.daysAgo * DAY_MS + (o.at[0] * 60 + o.at[1]) * 60_000;
    if (createdAt > now - 20 * 60_000) createdAt = now - (20 + i) * 60_000;
    // an order can never predate the products it contains
    const newest = Math.max(...lines.map((l) => new Date(l.created_at).getTime()));
    if (createdAt <= newest) createdAt = Math.min(now - 20 * 60_000, newest + HOUR_MS);
    const subtotal = lines.reduce((sum, l) => sum + l.sale_price * l.quantity, 0);
    const shipping = SHIPPING[o.area];
    return {
      ...o,
      id: randomUUID(),
      lines,
      createdAt,
      updatedAt: Math.min(now, createdAt + (STATUS_AGE_HOURS[o.status] ?? 0) * HOUR_MS),
      subtotal,
      shipping,
      total: subtotal + shipping,
    };
  }).sort((a, b) => a.createdAt - b.createdAt);

  // order numbers: oldest order gets the lowest serial
  const serials = (await client.query("SELECT nextval('order_serial_seq')::int AS n FROM generate_series(1, $1::int)", [orders.length])).rows
    .map((r) => r.n)
    .sort((a, b) => a - b);
  orders.forEach((o, i) => {
    o.serial = serials[i];
  });

  // customers are upserted by phone: the latest order decides the name and address
  const customers = new Map();
  for (const o of orders) {
    const c = DEMO_CUSTOMERS[o.c];
    const entry = customers.get(c.phone);
    customers.set(c.phone, { phone: c.phone, name: c.name, address: o.address, createdAt: entry?.createdAt ?? o.createdAt, updatedAt: o.createdAt });
  }
  const customerRows = await bulkInsert(
    client,
    "customers",
    ["id", "phone", "name", "address", "created_at", "updated_at"],
    [...customers.values()].map((c) => [randomUUID(), c.phone, c.name, c.address, iso(c.createdAt), iso(c.updatedAt)]),
    { suffix: "ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, updated_at = EXCLUDED.updated_at RETURNING id, phone" }
  );
  const customerId = new Map(customerRows.rows.map((r) => [r.phone, r.id]));

  await bulkInsert(
    client,
    "orders",
    [
      "id", "serial_id", "invoice_id", "customer_id", "order_name", "order_phone", "order_address", "order_area", "payment_method",
      "payment_status", "order_status", "subtotal_amount", "shipping_charge", "total_amount", "created_at", "updated_at",
    ],
    orders.map((o) => {
      const c = DEMO_CUSTOMERS[o.c];
      return [
        o.id, o.serial, `SUT${o.serial}`, customerId.get(c.phone), c.name, c.phone, o.note ? `${o.address}\nNote: ${o.note}` : o.address,
        o.area, "CASH", o.payment, o.status, o.subtotal, o.shipping, o.total, iso(o.createdAt), iso(o.updatedAt),
      ];
    })
  );

  await bulkInsert(
    client,
    "order_products",
    [
      "order_id", "product_id", "product_variant_id", "product_name", "product_slug", "product_image", "variant_sku", "variant_image",
      "variant_attributes", "quantity", "price", "sale_price", "created_at",
    ],
    orders.flatMap((o) =>
      o.lines.map((l) => [
        o.id, l.product_id, l.variant_id, l.name, l.slug, l.thumbnail_image, l.sku, l.variant_image, JSON.stringify(l.attrs ?? []),
        l.quantity, l.price, l.sale_price, iso(o.createdAt),
      ])
    ),
    { casts: { variant_attributes: "::jsonb" } }
  );

  await seedDemoShipments(client, orders);
  return { orders: orders.length, first: orders[0].serial, last: orders[orders.length - 1].serial };
}

/**
 * Courier shipments for the demo orders that left the shop. They are stored as a manual courier named after the
 * real one, so "Refresh status" never sends made-up consignment ids to a real courier API.
 */
async function seedDemoShipments(client, orders) {
  if (!(await hasTable(client, "shipments"))) return;
  const STATUS = { shipped: "in_transit", delivered: "delivered", completed: "delivered", returned: "returned" };
  const shipped = orders.filter((o) => STATUS[o.status]);
  for (const [i, o] of shipped.entries()) {
    const courier = i % 2 === 0 ? "Steadfast" : "Pathao";
    const tracking = courier === "Steadfast" ? `SF${(o.serial * 7919).toString(36).toUpperCase()}` : `DL${o.serial}${100 + i}`;
    const status = STATUS[o.status];
    const bookedAt = o.createdAt + 6 * HOUR_MS;
    const { rows } = await client.query(
      `INSERT INTO shipments (order_id, courier, courier_name, consignment_id, tracking_code, merchant_ref, status, courier_status,
                              cod_amount, delivery_fee, weight_kg, note, last_synced_at, created_at, updated_at)
       VALUES ($1, 'manual', $2, $3, $3, $4, $5, $5, $6, $7, 0.5, $8, $9, $10, $9) RETURNING id`,
      [o.id, `${courier} (demo)`, tracking, `SUT${o.serial}`, status, o.total, o.area === "INSIDE" ? 60 : 110, o.note ?? null, iso(o.updatedAt), iso(bookedAt)]
    );
    const events = [["pending", "Booked with the courier.", bookedAt], ["in_transit", "Picked up by the rider.", bookedAt + 14 * HOUR_MS]];
    if (status === "delivered") events.push(["delivered", "Delivered to the customer.", o.updatedAt]);
    if (status === "returned") events.push(["returned", "Customer refused the parcel; it came back to the shop.", o.updatedAt]);
    for (const [st, message, at] of events) {
      await client.query("INSERT INTO shipment_events (shipment_id, status, message, source, created_at) VALUES ($1, $2, $3, 'admin', $4)", [
        rows[0].id,
        st,
        message,
        iso(Math.min(at, o.updatedAt)),
      ]);
    }
  }
}

async function ensureAdmin(client) {
  const count = (await client.query("SELECT count(*)::int AS n FROM admins")).rows[0].n;
  if (count > 0) return { status: "exists", detail: `${count} admin account${count === 1 ? "" : "s"} already exist${count === 1 ? "s" : ""}` };

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return { status: "missing", detail: "none yet (ADMIN_EMAIL / ADMIN_PASSWORD are not set)" };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "invalid", detail: `not created: ADMIN_EMAIL "${email}" is not a valid email address` };
  if (password.length < 8) return { status: "invalid", detail: "not created: ADMIN_PASSWORD must be at least 8 characters" };

  await client.query("INSERT INTO admins (email, name, password_hash) VALUES ($1, '', $2)", [email, await hashPassword(password)]);
  return { status: "created", detail: `created ${email}` };
}

async function collectCounts(client) {
  const { rows } = await client.query(`
    SELECT (SELECT count(*) FROM categories)::int AS categories,
           (SELECT count(*) FROM categories WHERE header_category)::int AS header,
           (SELECT count(*) FROM categories WHERE feature_category)::int AS home_sections,
           (SELECT count(*) FROM attributes)::int AS attributes,
           (SELECT count(*) FROM attribute_values)::int AS attribute_values,
           (SELECT count(*) FROM products)::int AS products,
           (SELECT count(*) FROM products WHERE is_attributes)::int AS variant_products,
           (SELECT count(*) FROM product_variants)::int AS variants,
           (SELECT count(*) FROM media)::int AS media,
           (SELECT COALESCE(sum(size), 0) FROM media)::int AS media_bytes,
           (SELECT count(*) FROM customers)::int AS customers,
           (SELECT count(*) FROM orders)::int AS orders,
           (SELECT count(*) FROM admins)::int AS admins`);
  const shipments = await hasTable(client, "shipments");
  rows[0].shipments = shipments ? (await client.query("SELECT count(*)::int AS n FROM shipments")).rows[0].n : null;
  return rows[0];
}

/* ------------------------------------------------------------------ */
/* Main                                                                 */
/* ------------------------------------------------------------------ */

async function main() {
  const flags = process.argv.slice(2);
  if (flags.includes("--help") || flags.includes("-h")) {
    console.log(HELP);
    return;
  }
  const unknown = flags.filter((f) => !KNOWN_FLAGS.has(f));
  if (unknown.length > 0) throw Object.assign(new Error(`Unknown flag${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}\n\n${HELP}`), { usage: true });
  const reset = flags.includes("--reset");
  const resetAdmins = flags.includes("--reset-admins");
  const demoOrders = flags.includes("--demo-orders");
  const refresh = flags.includes("--refresh-images");
  if (refresh && (reset || resetAdmins || demoOrders)) {
    throw Object.assign(new Error("--refresh-images runs on its own (a --reset seed already uses the photos)."), { usage: true });
  }

  const pool = createPool();
  const client = await pool.connect();
  try {
    const schema = await client.query("SELECT to_regclass('categories') AS t");
    if (!schema.rows[0].t) throw Object.assign(new Error("The database has no tables yet. Run  npm run db:migrate  first, then seed again."), { usage: true });

    if (refresh) {
      await client.query("BEGIN");
      let result;
      try {
        result = await refreshImages(client);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      }
      console.log(
        result.swapped === 0
          ? "No generated artwork with a matching photo was found; nothing changed."
          : `Images refreshed: ${result.swapped} artwork reference${result.swapped === 1 ? "" : "s"} now use ${result.added} photo${result.added === 1 ? "" : "s"}; ${result.removed} old image${result.removed === 1 ? "" : "s"} removed.`
      );
      return;
    }

    const now = Date.now();
    const notes = [];
    let admin;
    let orderResult = null;
    let catalogSeeded = false;
    let catalogResult = null;
    let counts;

    await client.query("BEGIN");
    try {
      if (reset || resetAdmins) {
        if (reset) await resetStore(client, { resetAdmins });
        else await client.query("DELETE FROM admins");
        console.log(reset ? `Reset: store data wiped${resetAdmins ? ", admins removed" : " (admins kept)"}.` : "Reset: admins removed.");
      }

      const existing = (await client.query("SELECT count(*)::int AS n FROM categories")).rows[0].n;
      if (existing > 0) {
        console.log("Catalog already present — skipping (use --reset to start over)");
        await client.query("INSERT INTO settings (id, phone, email, address) VALUES (1, $1, $2, $3) ON CONFLICT (id) DO NOTHING", [SETTINGS.phone, SETTINGS.email, SETTINGS.address]);
      } else {
        catalogResult = await seedCatalog(client, now);
        catalogSeeded = true;
      }

      admin = await ensureAdmin(client);
      if (demoOrders) {
        orderResult = await seedDemoOrders(client, now);
        if (orderResult.skipped) notes.push(`Demo orders skipped: ${orderResult.skipped}.`);
      }
      counts = await collectCounts(client);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    }

    console.log("");
    console.log(catalogSeeded ? "Sutora demo store seeded." : "Nothing new was added to the catalogue.");
    const line = (label, text) => console.log(`  ${label.padEnd(11)} ${text}`);
    line("Categories", `${counts.categories} (${counts.header} in the header menu, ${counts.home_sections} home sections)`);
    line("Attributes", `${counts.attributes} (${counts.attribute_values} values)`);
    line("Products", `${counts.products} (${counts.variant_products} with variants, ${counts.products - counts.variant_products} simple), ${counts.variants} variants`);
    line("Images", `${counts.media} in the media table (${(counts.media_bytes / 1024).toFixed(0)} KB${catalogResult ? `; ${catalogResult.photos} photos, the rest generated art` : ""})`);
    line("Customers", String(counts.customers));
    line("Orders", orderResult?.orders ? `${counts.orders} (SUT${orderResult.first} to SUT${orderResult.last})` : String(counts.orders));
    if (counts.shipments !== null) line("Shipments", String(counts.shipments));
    line("Admin", admin.detail);
    for (const note of notes) console.log(`\n${note}`);
    if (admin.status === "missing" || admin.status === "invalid") console.log(`\n${ADMIN_HINT}`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err?.usage ? err.message : `Seeding failed, nothing was changed: ${describeError(err)}`);
  if (!err?.usage && err?.detail) console.error(`Detail: ${err.detail}`);
  process.exitCode = 1;
});
