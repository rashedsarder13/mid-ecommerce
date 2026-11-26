// Downloads openly licensed photos for the demo catalogue from Openverse (https://openverse.org, which indexes
// Flickr, Wikimedia Commons and other sources) and saves them, cropped to the storefront's ratios, in
// scripts/seed-images/. `npm run db:seed` stores them in the media table (hero slides get their headline laid over
// the photo); any missing photo falls back to the generated SVG artwork. Run it again only to refresh the photo set; the results are committed to the repo.
//
// Usage: npm run seed:images [-- <flags>]
//   (no flags)        fetch every image that is not on disk yet
//   --force           re-fetch every image
//   --only=k1,k2      re-fetch only these keys (e.g. products/cloudspun-merino-8-ply-ruby)
//   --review=<dir>    also write contact sheets of the chosen photos to <dir> for a visual check
//
// How a photo is chosen: candidates from all of an image's searches must mention the product in their title or
// tags (scripts/lib/seed-image-queries.mjs) and must not look like people, landscapes, food and the like. For a
// colour variant, each candidate's thumbnail is measured and the photo whose centre best matches the variant's
// colour wins. Review the result with --review and pin choices in PICKS when needed.
//
// Only CC0, Public Domain Mark, CC BY and CC BY-SA images are used; scripts/seed-images/CREDITS.md lists the
// title, author, licence and source of every photo as those licences require. Anonymous Openverse use is limited
// (about 20 searches a minute, 200 a day, 1000 thumbnails a day); searches and thumbnails are cached in your temp
// folder and paced to stay under the limits.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES, COLOURS, PRODUCTS, SLIDES } from "./lib/seed-data.mjs";
import { CATEGORY_QUERIES, COLOUR_WORDS, EXCLUDE_WORDS, GROUP_EXCLUDE_WORDS, KEYWORD_GROUPS, PICKS, PRODUCT_TYPES, SLIDE_QUERIES } from "./lib/seed-image-queries.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "seed-images");
const CACHE = join(tmpdir(), "sutora-seed-image-cache");
const API = "https://api.openverse.org/v1/images/";
const LICENSES = ["cc0", "pdm", "by", "by-sa"];
const USER_AGENT = "sutora-demo-seed/1.0 (open-source e-commerce demo data)";
const SIZES = { products: { width: 750, height: 1000 }, categories: { width: 600, height: 600 }, slides: { width: 1600, height: 800 } };
const API_GAP_MS = 3300;
/** Candidates measured per colour variant (each costs one thumbnail of the 1000-a-day allowance). */
const MAX_SCORED = 12;

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = new Set((args.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean));
const reviewDir = args.find((a) => a.startsWith("--review="))?.slice(9);

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("This script needs the `sharp` image library (installed with Next.js). Run `npm install` first.");
  process.exit(1);
}

const slugify = (value) => String(value).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const excludeRe = new RegExp(`\\b(${EXCLUDE_WORDS.map((w) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");

/* ------------------------------------------------------------------ */
/* What to fetch                                                        */
/* ------------------------------------------------------------------ */

function jobs() {
  const list = [];
  for (const s of SLIDES) {
    const q = SLIDE_QUERIES[s.file] ?? { queries: ["yarn skeins"], keywords: "yarn" };
    list.push({ key: `slides/${s.file}`, folder: "slides", label: s.file, queries: q.queries, keywords: KEYWORD_GROUPS[q.keywords], exclude: GROUP_EXCLUDE_WORDS[q.keywords] });
  }
  for (const c of CATEGORIES) {
    const q = CATEGORY_QUERIES[c.slug] ?? { queries: [c.name], keywords: "yarn" };
    list.push({ key: `categories/${c.slug}`, folder: "categories", label: c.name, queries: q.queries, keywords: KEYWORD_GROUPS[q.keywords], exclude: GROUP_EXCLUDE_WORDS[q.keywords] });
  }
  for (const p of PRODUCTS) {
    const def = PRODUCT_TYPES[p.slug] ?? { type: [p.name], keywords: "yarn" };
    const types = [def.type].flat();
    const keywords = KEYWORD_GROUPS[def.keywords];
    const exclude = GROUP_EXCLUDE_WORDS[def.keywords];
    const colours = (p.variants ?? []).filter((v) => v.colour).map((v) => v.colour);
    if (colours.length) {
      for (const colour of colours) {
        const words = COLOUR_WORDS[colour] ?? colour.toLowerCase();
        const generic = def.keywords === "yarn" ? "yarn" : def.keywords === "thread" ? "thread" : types[types.length - 1];
        list.push({
          key: `products/${p.slug}-${slugify(colour)}`,
          folder: "products",
          label: `${p.name} — ${colour}`,
          queries: [...new Set([`${words} ${types[0]}`, `${words} ${generic}`])],
          keywords,
          exclude,
          target: COLOURS[colour],
        });
      }
    } else {
      list.push({ key: `products/${p.slug}`, folder: "products", label: p.name, queries: types, keywords, exclude });
    }
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Colour matching                                                      */
/* ------------------------------------------------------------------ */

function lab([r, g, b]) {
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fn = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * fn(y) - 16, 500 * (fn(x) - fn(y)), 200 * (fn(y) - fn(z))];
}
const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Share (0..1) of the photo's central pixels that are close to `hex` (CIE76 distance in Lab). */
async function colourMatch(thumb, hex) {
  const target = lab(hexRgb(hex));
  const chroma = Math.hypot(target[1], target[2]);
  const limit = chroma < 12 ? 16 : 26; // greys, whites and blacks must match more closely
  const { data } = await sharp(thumb).resize(48, 48, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let close = 0;
  let total = 0;
  for (let y = 8; y < 40; y++) {
    for (let x = 8; x < 40; x++) {
      const i = (y * 48 + x) * 3;
      const p = lab([data[i], data[i + 1], data[i + 2]]);
      total++;
      if (Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]) < limit) close++;
    }
  }
  return close / total;
}

async function thumbnail(r) {
  const dir = join(CACHE, "thumbs");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${r.id}.jpg`);
  if (existsSync(file)) return readFileSync(file);
  const res = await fetch(r.thumbnail ?? `${API}${r.id}/thumb/`, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`thumbnail HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(file, buf);
  return buf;
}

/** How clearly the photo is about the product: 2 = in the title, 1 = in the tags, 0 = not at all (or ruled out). */
function relevance(r, keywords, exclude = []) {
  const title = (r.title ?? "").toLowerCase();
  const tags = (r.tags ?? []).map((t) => t.name.toLowerCase()).join(" | ");
  if (exclude.some((w) => new RegExp(`\\b${w}\\b`).test(`${title} ${tags}`))) return 0;
  if (keywords.some((k) => title.includes(k))) return 2;
  if (keywords.some((k) => tags.includes(k))) return 1;
  return 0;
}

/** Usable, relevant candidates for a job, best first. */
async function rank(job) {
  const seen = new Set();
  const pool = [];
  const pick = PICKS[job.key];
  const queries = pick && typeof pick === "object" && pick.query ? [...job.queries, pick.query] : job.queries;
  for (const query of queries) {
    let results = [];
    try {
      results = await search(query);
    } catch (err) {
      console.log(`  ${err.message}`);
    }
    // A photo pinned in PICKS is the reviewer's choice: no relevance or colour filtering.
    const pinnedId = typeof pick === "string" ? pick : pick?.id;
    const pinnedHit = pinnedId && results.find((r) => r.id === pinnedId);
    if (pinnedHit) return [{ r: pinnedHit, query, rel: 2, order: 0 }];
    for (const r of results) {
      if (seen.has(r.id) || !usable(r, job)) continue;
      seen.add(r.id);
      const rel = relevance(r, job.keywords, job.exclude);
      if (rel > 0) pool.push({ r, query, rel, order: pool.length });
    }
  }
  // A pinned photo that no search returned (results shift over time): look it up by its id.
  const pinnedId = typeof pick === "string" ? pick : pick?.id;
  if (pinnedId) {
    try {
      const r = await imageById(pinnedId);
      if (r && LICENSES.includes(r.license)) return [{ r, query: pick?.query ?? `id:${pinnedId}`, rel: 2, order: 0 }];
    } catch (err) {
      console.log(`  ${err.message}`);
    }
  }
  if (!job.target) return pool.sort((a, b) => b.rel - a.rel || a.order - b.order);
  for (const c of pool.slice(0, MAX_SCORED)) {
    try {
      c.match = await colourMatch(await thumbnail(c.r), job.target);
    } catch {
      c.match = -1;
    }
  }
  return pool
    .filter((c) => c.match !== undefined && c.match >= 0)
    .sort((a, b) => b.match + b.rel * 0.04 - (a.match + a.rel * 0.04));
}

/* ------------------------------------------------------------------ */
/* Openverse                                                            */
/* ------------------------------------------------------------------ */

let lastApiCall = 0;

async function search(query) {
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `${createHash("sha1").update(query).digest("hex").slice(0, 16)}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8"));

  const qs = new URLSearchParams({ q: query, license: LICENSES.join(","), page_size: "20", mature: "false", size: "medium,large" });
  for (let attempt = 1; attempt <= 4; attempt++) {
    const wait = lastApiCall + API_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastApiCall = Date.now();
    const res = await fetch(`${API}?${qs}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after")) || 30;
      console.log(`  rate limited, waiting ${retry}s`);
      await sleep(retry * 1000);
      continue;
    }
    if (res.status >= 500 && attempt < 4) {
      console.log(`  Openverse answered ${res.status}, retrying`);
      await sleep(5000 * attempt);
      continue;
    }
    if (!res.ok) throw new Error(`Openverse search failed (${res.status}) for "${query}"`);
    const results = (await res.json()).results ?? [];
    writeFileSync(cacheFile, JSON.stringify(results));
    return results;
  }
  throw new Error(`Openverse kept rate limiting "${query}". Try again later.`);
}

/** One image's record by Openverse id (cached like searches). */
async function imageById(id) {
  mkdirSync(CACHE, { recursive: true });
  const cacheFile = join(CACHE, `id-${id}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8"));
  const wait = lastApiCall + API_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastApiCall = Date.now();
  const res = await fetch(`${API}${id}/`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Openverse lookup failed (${res.status}) for ${id}`);
  const r = await res.json();
  writeFileSync(cacheFile, JSON.stringify(r));
  return r;
}

function usable(r, job) {
  if (!LICENSES.includes(r.license)) return false;
  if ((r.width ?? 0) < 500 || (r.height ?? 0) < 500) return false;
  const ratio = r.width / r.height;
  if (ratio < 0.55 || ratio > 1.9) return false;
  // Slides are 2:1 banners: only wide, large landscape photos crop well.
  if (job?.folder === "slides" && (ratio < 1.3 || r.width < 1000)) return false;
  const text = `${r.title ?? ""} ${(r.tags ?? []).map((t) => t.name).join(" ")}`;
  return !excludeRe.test(text);
}

async function download(url) {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(45_000), redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) throw new Error(`not an image (${type})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 25 * 1024 * 1024) throw new Error("too large");
  return buf;
}

async function toWebp(buffer, folder) {
  const { width, height } = SIZES[folder];
  return sharp(buffer, { failOn: "none" })
    .rotate()
    .resize(width, height, { fit: "cover", position: sharp.strategy.attention })
    .webp({ quality: 74, effort: 5 })
    .toBuffer();
}

/* ------------------------------------------------------------------ */
/* Main                                                                 */
/* ------------------------------------------------------------------ */

const creditsFile = join(ROOT, "credits.json");
const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, "utf8")) : {};
// With --force every photo is chosen again, so earlier choices must not block a candidate.
const usedIds = new Set(force ? [] : Object.values(credits).map((c) => c.id));
const failed = [];
const all = jobs();

for (const job of all) {
  const file = join(ROOT, `${job.key}.webp`);
  const wanted = force || only.has(job.key) || !existsSync(file);
  if (!wanted || (only.size && !only.has(job.key))) continue;
  if (credits[job.key]) usedIds.delete(credits[job.key].id);

  const pick = PICKS[job.key];
  let done = false;
  {
    const ranked = await rank(job);
    let skip = typeof pick === "object" && pick ? pick.skip ?? 0 : 0;
    const pinned = typeof pick === "string" ? pick : pick?.id;
    const ordered = pinned ? ranked.filter((c) => c.r.id === pinned) : ranked;
    for (const { r, query, match } of ordered) {
      if (usedIds.has(r.id)) continue;
      if (skip > 0) {
        skip--;
        continue;
      }
      try {
        const webp = await toWebp(await download(r.url), job.folder);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, webp);
        credits[job.key] = {
          id: r.id,
          title: r.title ?? "",
          creator: r.creator ?? "",
          creatorUrl: r.creator_url ?? null,
          license: r.license,
          licenseVersion: r.license_version ?? null,
          licenseUrl: r.license_url ?? null,
          source: r.source ?? r.provider ?? "",
          landingUrl: r.foreign_landing_url ?? null,
          query,
        };
        usedIds.add(r.id);
        console.log(`ok   ${job.key}  (${(webp.length / 1024).toFixed(0)} KB, ${r.license.toUpperCase()}, "${query}"${match !== undefined ? `, colour match ${Math.round(match * 100)}%` : ""})`);
        done = true;
        break;
      } catch (err) {
        console.log(`  skip ${r.id}: ${err.message}`);
      }
    }
  }
  if (!done) {
    failed.push(job.key);
    // Drop an earlier photo of this key: the generated artwork is better than a wrong photo.
    if (existsSync(file)) unlinkSync(file);
    delete credits[job.key];
    console.log(`MISS ${job.key} (no usable photo; the generated artwork will be used)`);
  }
  writeFileSync(creditsFile, JSON.stringify(credits, null, 2) + "\n");
}

/* ---------------- credits ---------------- */

const LICENSE_NAMES = { cc0: "CC0", pdm: "Public Domain Mark", by: "CC BY", "by-sa": "CC BY-SA" };
const lines = [
  "# Demo photo credits",
  "",
  "The demo catalogue's photos come from [Openverse](https://openverse.org) and are used under the licences below.",
  "They were cropped and resized for the shop. Generated by `scripts/fetch-seed-images.mjs`; do not edit by hand.",
  "",
  "| Image | Title | Author | Licence | Source |",
  "| --- | --- | --- | --- | --- |",
];
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
for (const job of all) {
  const c = credits[job.key];
  if (!c || !existsSync(join(ROOT, `${job.key}.webp`))) continue;
  const licence = `${LICENSE_NAMES[c.license] ?? c.license}${c.licenseVersion && c.license !== "cc0" && c.license !== "pdm" ? ` ${c.licenseVersion}` : ""}`;
  lines.push(
    `| \`${job.key}\` | ${esc(c.title) || "Untitled"} | ${c.creatorUrl ? `[${esc(c.creator)}](${c.creatorUrl})` : esc(c.creator) || "Unknown"} | ${c.licenseUrl ? `[${licence}](${c.licenseUrl})` : licence} | ${c.landingUrl ? `[${esc(c.source)}](${c.landingUrl})` : esc(c.source)} |`
  );
}
writeFileSync(join(ROOT, "CREDITS.md"), lines.join("\n") + "\n");

/* ---------------- review sheets ---------------- */

if (reviewDir) {
  mkdirSync(reviewDir, { recursive: true });
  const tiles = all.filter((j) => existsSync(join(ROOT, `${j.key}.webp`)));
  const W = 150;
  const H = 230;
  const COLS = 10;
  for (let sheet = 0; sheet * 40 < tiles.length; sheet++) {
    const chunk = tiles.slice(sheet * 40, sheet * 40 + 40);
    const rows = Math.ceil(chunk.length / COLS);
    const composites = [];
    for (const [i, job] of chunk.entries()) {
      const img = await sharp(join(ROOT, `${job.key}.webp`)).resize(W, 190, { fit: "contain", background: "#ffffff" }).png().toBuffer();
      const label = job.key.replace(/^(products|categories|slides)\//, "").slice(0, 26).replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const text = Buffer.from(`<svg width="${W}" height="40"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="11" font-family="Arial">${label}</text><text x="4" y="32" font-size="10" fill="#666" font-family="Arial">${i + sheet * 40}</text></svg>`);
      const x = (i % COLS) * W;
      const y = Math.floor(i / COLS) * H;
      composites.push({ input: img, left: x, top: y }, { input: text, left: x, top: y + 190 });
    }
    const out = join(reviewDir, `seed-images-${sheet + 1}.png`);
    await sharp({ create: { width: COLS * W, height: rows * H, channels: 3, background: "#ffffff" } }).composite(composites).png().toFile(out);
    console.log(`review sheet: ${out}`);
  }
}

console.log(`\n${Object.keys(credits).length} photos with credits in scripts/seed-images.${failed.length ? ` Missing: ${failed.join(", ")}` : ""}`);
