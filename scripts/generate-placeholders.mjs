// Generates stable local SVG placeholder imagery for the prototype so the
// storefront never depends on external image hosts. Run with:
//   node scripts/generate-placeholders.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "public");

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function yarnBallSvg({ color, label, width = 800, height = 800, dark = false }) {
  const textColor = dark ? "#f6efe6" : "#ffffff";
  const strandColor = shade(color, dark ? 18 : -12);
  const bg = "#fbf6f2";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="g" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="${lighten(color, 18)}" />
      <stop offset="100%" stop-color="${color}" />
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="${bg}" />
  <circle cx="${width / 2}" cy="${height / 2 - 20}" r="${width * 0.32}" fill="url(#g)" />
  ${strandArcs(width, height, strandColor)}
  <circle cx="${width / 2 - width * 0.09}" cy="${height / 2 - height * 0.16}" r="${width * 0.05}" fill="${lighten(color, 35)}" opacity="0.55" />
  <rect x="0" y="${height - 96}" width="${width}" height="96" fill="rgba(20,10,8,0.42)" />
  <text x="${width / 2}" y="${height - 40}" font-family="Georgia, serif" font-size="30" fill="${textColor}" text-anchor="middle">${escapeXml(label)}</text>
</svg>`;
}

function strandArcs(width, height, color) {
  const cx = width / 2;
  const cy = height / 2 - 20;
  let paths = "";
  for (let i = 0; i < 7; i++) {
    const r = width * (0.1 + i * 0.032);
    const rot = i * 24;
    paths += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.4}" fill="none" stroke="${color}" stroke-width="3" opacity="0.5" transform="rotate(${rot} ${cx} ${cy})" />`;
  }
  return paths;
}

function categoryBannerSvg({ color }) {
  // No baked-in label — CategoryCard renders the category name as real HTML
  // over this background art, so it stays sharp and never duplicates.
  const width = 640;
  const height = 480;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="cg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${lighten(color, 12)}" />
      <stop offset="100%" stop-color="${shade(color, -10)}" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#cg)" />
  <circle cx="${width * 0.78}" cy="${height * 0.28}" r="120" fill="rgba(255,255,255,0.12)" />
  <circle cx="${width * 0.15}" cy="${height * 0.82}" r="90" fill="rgba(255,255,255,0.10)" />
</svg>`;
}

function heroSvg({ color }) {
  // No baked-in heading/subtext here — HeroSlider renders that as real,
  // admin-editable HTML on top of this background art, so text stays crisp
  // and never duplicates the overlay.
  const width = 1600;
  const height = 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="hg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${shade(color, -25)}" />
      <stop offset="100%" stop-color="${color}" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#hg)" />
  ${strandArcs(width, height, lighten(color, 20))}
  <circle cx="${width * 0.82}" cy="${height * 0.32}" r="260" fill="rgba(255,255,255,0.08)" />
</svg>`;
}

function lighten(hex, percent) {
  return adjust(hex, percent);
}
function shade(hex, percent) {
  return adjust(hex, percent);
}
function adjust(hex, percent) {
  const num = parseInt(hex.replace("#", ""), 16);
  let r = (num >> 16) + Math.round(2.55 * percent);
  let g = ((num >> 8) & 0x00ff) + Math.round(2.55 * percent);
  let b = (num & 0x0000ff) + Math.round(2.55 * percent);
  r = Math.min(255, Math.max(0, r));
  g = Math.min(255, Math.max(0, g));
  b = Math.min(255, Math.max(0, b));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function escapeXml(str) {
  return String(str).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));
}

// ---- Product image manifest ----
const PRODUCT_IMAGES = [
  ["merino-cloud-8ply-ruby", "#7c1d1d", "Merino Cloud 8-Ply · Ruby"],
  ["merino-cloud-8ply-charcoal", "#3a3a3a", "Merino Cloud 8-Ply · Charcoal"],
  ["merino-cloud-8ply-sage", "#7c8b6b", "Merino Cloud 8-Ply · Sage"],
  ["merino-cloud-8ply-ivory", "#d8cdb8", "Merino Cloud 8-Ply · Ivory"],
  ["merino-lace-fingering-plum", "#5b2a5e", "Merino Lace · Plum"],
  ["merino-lace-fingering-navy", "#233a5e", "Merino Lace · Navy"],
  ["merino-lace-fingering-mustard", "#d9a441", "Merino Lace · Mustard"],
  ["pure-cotton-diamond-natural", "#e7ddc9", "Pure Cotton · Natural"],
  ["pure-cotton-diamond-terracotta", "#b5541e", "Pure Cotton · Terracotta"],
  ["pure-cotton-diamond-teal", "#2f6f6a", "Pure Cotton · Teal"],
  ["pure-cotton-diamond-blush", "#e2a1a1", "Pure Cotton · Blush"],
  ["organic-cotton-dk-sky", "#7fb2c9", "Organic Cotton DK · Sky"],
  ["organic-cotton-dk-forest", "#3f6b3f", "Organic Cotton DK · Forest"],
  ["organic-cotton-dk-stone", "#a79e8e", "Organic Cotton DK · Stone"],
  ["chunky-cloud-roving-oatmeal", "#c9b79c", "Chunky Cloud Roving · Oatmeal"],
  ["chunky-cloud-roving-rust", "#9c4a24", "Chunky Cloud Roving · Rust"],
  ["chunky-cloud-roving-slate", "#4d5a63", "Chunky Cloud Roving · Slate"],
  ["super-bulky-blanket-camel", "#a9835a", "Super Bulky Blanket · Camel"],
  ["super-bulky-blanket-berry", "#7a2540", "Super Bulky Blanket · Berry"],
  ["classic-acrylic-worsted-royal", "#2a3e8c", "Classic Acrylic · Royal Blue"],
  ["classic-acrylic-worsted-emerald", "#1f6b4c", "Classic Acrylic · Emerald"],
  ["classic-acrylic-worsted-scarlet", "#a01f22", "Classic Acrylic · Scarlet"],
  ["classic-acrylic-worsted-black", "#232323", "Classic Acrylic · Black"],
  ["everyday-acrylic-diy-lilac", "#9a86c0", "Everyday Acrylic · Lilac"],
  ["everyday-acrylic-diy-mint", "#7fc9a4", "Everyday Acrylic · Mint"],
  ["baby-soft-bamboo-powder-pink", "#eab8c6", "Baby Soft Bamboo · Powder Pink"],
  ["baby-soft-bamboo-baby-blue", "#b9d6e8", "Baby Soft Bamboo · Baby Blue"],
  ["baby-soft-bamboo-lemon", "#eadd8f", "Baby Soft Bamboo · Lemon"],
  ["baby-soft-bamboo-white", "#f7f3ea", "Baby Soft Bamboo · White"],
  ["crochet-thread-classic-ecru", "#e8dcc0", "Crochet Thread · Ecru"],
  ["crochet-thread-classic-gold", "#c99a4a", "Crochet Thread · Gold"],
  ["crochet-thread-classic-burgundy", "#6c1f2c", "Crochet Thread · Burgundy"],
  ["bamboo-knitting-needle-set", "#c9a876", "Bamboo Knitting Needle Set"],
  ["interchangeable-needle-set", "#8a6b4a", "Interchangeable Needle Set"],
  ["ergonomic-crochet-hook-set", "#b5541e", "Ergonomic Crochet Hook Set"],
  ["stitch-marker-kit", "#c99a4a", "Stitch Marker Kit"],
  ["yarn-storage-tote", "#7c8b6b", "Yarn Storage Tote"],
  ["row-counter-clicker", "#233a5e", "Row Counter"],
];

const CATEGORY_IMAGES = [
  ["merino-wool-yarn", "#7c1d1d", "Merino Wool"],
  ["cotton-yarn", "#2f6f6a", "Cotton Yarn"],
  ["chunky-bulky-yarn", "#9c4a24", "Chunky & Bulky"],
  ["acrylic-yarn", "#2a3e8c", "Acrylic Yarn"],
  ["baby-soft-yarn", "#eab8c6", "Baby Soft Yarn"],
  ["crochet-thread", "#c99a4a", "Crochet Thread"],
  ["knitting-needles-tools", "#8a6b4a", "Needles & Tools"],
  ["yarn-accessories", "#7c8b6b", "Accessories"],
];

const HERO_SLIDES = [
  ["slide-new-season", "#600c01", "Handpicked Yarn, New Season", "Merino, cotton & chunky blends for every project"],
  ["slide-cod", "#2f6f6a", "Shop Now, Pay on Delivery", "Cash on Delivery available across Bangladesh"],
  ["slide-baby", "#eab8c6", "Baby-Soft Collections", "Gentle bamboo & cotton yarns for little ones"],
];

ensureDir(join(ROOT, "products"));
for (const [slug, color, label] of PRODUCT_IMAGES) {
  writeFileSync(join(ROOT, "products", `${slug}.svg`), yarnBallSvg({ color, label }));
}

ensureDir(join(ROOT, "categories"));
for (const [slug, color, label] of CATEGORY_IMAGES) {
  writeFileSync(join(ROOT, "categories", `${slug}.svg`), categoryBannerSvg({ color, label }));
}

ensureDir(join(ROOT, "hero"));
for (const [slug, color, heading, sub] of HERO_SLIDES) {
  writeFileSync(join(ROOT, "hero", `${slug}.svg`), heroSvg({ color, heading, sub }));
}

writeFileSync(
  join(ROOT, "placeholder-fallback.svg"),
  yarnBallSvg({ color: "#c99a4a", label: "WEAVER'S" })
);

console.log(
  `Generated ${PRODUCT_IMAGES.length} product images, ${CATEGORY_IMAGES.length} category images, ${HERO_SLIDES.length} hero slides.`
);
