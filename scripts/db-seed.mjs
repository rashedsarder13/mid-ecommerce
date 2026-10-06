// Fills a fresh database with the Sutora demo store: settings, categories, attributes, products with
// colour variants, generated SVG artwork (stored in the `media` table) and the first admin account.
//
// Usage: npm run db:seed [-- <flags>]
//   (no flags)       seed the catalogue, settings and first admin (skips the catalogue when one exists)
//   --reset          wipe all store data first (orders, customers, catalogue, settings, pages, media, chat);
//                    admins are kept, order numbers restart at 1001
//   --reset-admins   also delete every admin account (needs ADMIN_EMAIL + ADMIN_PASSWORD to create a new one)
//   --demo-orders    also create 8 demo customers and 16 demo orders spread over the last 30 days
//   --help           show this text
//
// The first admin is created from ADMIN_EMAIL + ADMIN_PASSWORD (min. 8 characters) when no admin exists yet.
import { createHash, randomUUID } from "node:crypto";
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
import { categoryImage, heroImage, productImage } from "./lib/seed-art.mjs";

const HELP = `Usage: npm run db:seed [-- <flags>]

  (no flags)       seed the demo catalogue, settings and the first admin
  --reset          wipe all store data first (admins are kept; order numbers restart at 1001)
  --reset-admins   also delete every admin account
  --demo-orders    also create demo customers and orders
  --help           show this help

Environment: DATABASE_URL (required), ADMIN_EMAIL + ADMIN_PASSWORD (first admin, password >= 8 characters).`;

const KNOWN_FLAGS = new Set(["--reset", "--reset-admins", "--demo-orders", "--help"]);

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DHAKA_OFFSET_MS = 6 * HOUR_MS;
const SHIPPING = { INSIDE: 80, OUTSIDE: 120 };
const DEMO_SKUS = [...new Set(DEMO_ORDERS.flatMap((o) => o.items.map(([sku]) => sku)))];
const ADMIN_HINT = 'Run  npm run admin:create -- you@example.com "a-strong-password"  to create the first admin.';

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const slugify = (value) =>
  String(value).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Folder-relative media path with a content hash, so a re-seed with changed art never hits a stale cache. */
function mediaPath(folder, base, svg) {
  const hash = createHash("sha1").update(svg).digest("hex").slice(0, 8);
  return `${folder}/${base}_${hash}.svg`;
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

function buildCatalog(now) {
  const media = [];
  const addMedia = (folder, base, svg) => {
    const path = mediaPath(folder, base, svg);
    media.push({ path, folder, originalName: `${base}.svg`, svg });
    return path;
  };

  const slides = SLIDES.map((s) => ({ image: addMedia("slides", s.file, heroImage(s.art)), url: s.url }));

  const categories = CATEGORIES.map((c) => ({
    ...c,
    image: addMedia("categories", c.slug, categoryImage({ bg: c.bg, art: c.art, tint: c.tint, scale: c.scale, id: `c${c.slug.replace(/-/g, "")}` })),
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
        const svg = productImage({ art: p.art, tint: hex, name: p.name, sub: v.colour, id: `p${v.sku.toLowerCase()}` });
        image = addMedia("products", `${p.slug}-${slugify(v.colour)}`, svg);
      } else {
        // simple products and weight variants share one image
        sharedImage ??= addMedia(
          "products",
          p.slug,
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

  return { media, slides, categories, products, colourOrder };
}

/* ------------------------------------------------------------------ */
/* Steps                                                                */
/* ------------------------------------------------------------------ */

async function resetStore(client, { resetAdmins }) {
  const names = ["orders", "order_products", "customers", "product_variant_attributes", "product_variants", "products", "attribute_values", "attributes", "categories", "settings", "pages", "media"];
  const optional = await client.query("SELECT to_regclass('chat_messages') AS msgs, to_regclass('chat_conversations') AS convs");
  if (optional.rows[0].msgs) names.unshift("chat_messages");
  if (optional.rows[0].convs) names.unshift("chat_conversations");
  await client.query(`TRUNCATE ${names.join(", ")} RESTART IDENTITY`);
  await client.query("ALTER SEQUENCE order_serial_seq RESTART WITH 1001");
  if (resetAdmins) await client.query("DELETE FROM admins");
}

async function seedCatalog(client, now) {
  const catalog = buildCatalog(now);

  // images first: everything below references them by path
  await bulkInsert(
    client,
    "media",
    ["path", "folder", "original_name", "content_type", "size", "data"],
    catalog.media.map((m) => {
      const data = Buffer.from(m.svg, "utf8");
      return [m.path, m.folder, m.originalName, "image/svg+xml", data.length, data];
    }),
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

  return { orders: orders.length, first: orders[0].serial, last: orders[orders.length - 1].serial };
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

  const pool = createPool();
  const client = await pool.connect();
  try {
    const schema = await client.query("SELECT to_regclass('categories') AS t");
    if (!schema.rows[0].t) throw Object.assign(new Error("The database has no tables yet. Run  npm run db:migrate  first, then seed again."), { usage: true });

    const now = Date.now();
    const notes = [];
    let admin;
    let orderResult = null;
    let catalogSeeded = false;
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
        await seedCatalog(client, now);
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
    line("Images", `${counts.media} SVGs in the media table (${(counts.media_bytes / 1024).toFixed(0)} KB)`);
    line("Customers", String(counts.customers));
    line("Orders", orderResult?.orders ? `${counts.orders} (SUT${orderResult.first} to SUT${orderResult.last})` : String(counts.orders));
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
