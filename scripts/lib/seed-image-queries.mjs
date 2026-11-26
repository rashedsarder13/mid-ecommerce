// Search terms for the demo store's photos (used by scripts/fetch-seed-images.mjs).
//
// Each product lists the words that describe it (`type`, searched as "<colour words> <type>" for colour variants)
// and a keyword group: a photo is only used when its title or tags contain one of the group's words. Colour
// variants additionally prefer the photo whose centre best matches the variant's colour.

export const KEYWORD_GROUPS = {
  yarn: ["yarn", "wool", "skein", "hank", "knit", "crochet", "roving", "fiber", "fibre", "merino", "acrylic", "chenille"],
  thread: ["thread", "spool", "floss", "crochet", "cotton", "yarn"],
  needles: ["knitting needle", "needles", "needle"],
  hooks: ["crochet hook", "hook", "crochet"],
  markers: ["stitch marker", "marker", "knitting", "notions"],
  counter: ["counter", "tally", "clicker"],
  bag: ["tote", "bag", "canvas"],
  bowl: ["bowl"],
  kit: ["crochet", "knit", "yarn", "amigurumi", "kit", "pattern"],
  blanket: ["blanket", "throw", "chunky", "knit"],
  embroidery: ["embroidery", "floss", "hoop", "cross stitch", "needlework", "stitch"],
  scissors: ["scissors", "needle", "sewing"],
};

/** Product slug -> { type: search words (first is the main one), keywords: KEYWORD_GROUPS key }. */
export const PRODUCT_TYPES = {
  "cloudspun-merino-8-ply": { type: ["yarn ball", "yarn"], keywords: "yarn" },
  "featherlight-merino-fingering": { type: ["yarn skein", "yarn"], keywords: "yarn" },
  "merino-sock-blend-4-ply": { type: ["variegated sock yarn", "hand dyed yarn skein"], keywords: "yarn" },
  "hand-dyed-merino-mini-skein-set": { type: ["hand dyed yarn skeins", "colorful yarn skeins"], keywords: "yarn" },
  "riverbank-organic-cotton-dk": { type: ["cotton yarn", "yarn"], keywords: "yarn" },
  "hearth-pure-cotton-worsted": { type: ["yarn ball", "yarn"], keywords: "yarn" },
  "dishcloth-cotton-cone": { type: ["cotton yarn cone", "yarn cone"], keywords: "yarn" },
  "amigurumi-cotton-starter-pack": { type: ["colorful yarn balls", "yarn balls"], keywords: "yarn" },
  "everyday-acrylic-worsted": { type: ["yarn ball", "yarn"], keywords: "yarn" },
  "brightside-acrylic-dk": { type: ["yarn", "yarn ball"], keywords: "yarn" },
  "snowdrift-chunky-roving": { type: ["chunky yarn", "yarn"], keywords: "yarn" },
  "blanket-maker-super-bulky": { type: ["chunky yarn", "yarn"], keywords: "yarn" },
  "cloud-chenille-chunky": { type: ["yarn", "chunky yarn"], keywords: "yarn" },
  "arm-knitting-mega-roving": { type: ["chunky knit blanket", "arm knitting", "chunky yarn"], keywords: "blanket" },
  "petal-soft-bamboo-baby": { type: ["yarn", "yarn ball"], keywords: "yarn" },
  "lullaby-cotton-milk-dk": { type: ["yarn", "yarn ball"], keywords: "yarn" },
  "heirloom-crochet-thread-no-10": { type: ["crochet thread", "white crochet thread"], keywords: "thread" },
  "pearl-cotton-crochet-thread-no-5": { type: ["thread", "crochet thread"], keywords: "thread" },
  "bamboo-knitting-needle-set": { type: ["bamboo knitting needles", "wooden knitting needles"], keywords: "needles" },
  "interchangeable-needle-set": { type: ["circular knitting needles", "knitting needles set", "knitting needles"], keywords: "needles" },
  "ergonomic-crochet-hook-set": { type: ["crochet hooks", "crochet hook"], keywords: "hooks" },
  "jumbo-birch-knitting-needles": { type: ["large wooden knitting needles", "wooden knitting needles", "knitting needles"], keywords: "needles" },
  "stitch-marker-kit": { type: ["stitch markers knitting", "stitch markers", "knitting notions"], keywords: "markers" },
  "row-counter-clicker": { type: ["tally counter", "hand tally counter", "clicker counter"], keywords: "counter" },
  "project-tote-bag": { type: ["canvas tote bag", "tote bag"], keywords: "bag" },
  "wooden-yarn-bowl": { type: ["yarn bowl", "wooden bowl yarn", "wooden bowl"], keywords: "bowl" },
  "beginner-crochet-kit": { type: ["crochet supplies", "crochet hooks yarn", "crochet"], keywords: "kit" },
  "amigurumi-bunny-kit": { type: ["amigurumi bunny", "crochet bunny", "amigurumi"], keywords: "kit" },
  "chunky-throw-blanket-kit": { type: ["chunky knit blanket", "knitted blanket", "chunky knit"], keywords: "blanket" },
  "embroidery-floss-set": { type: ["embroidery floss", "embroidery thread", "embroidery thread colors"], keywords: "embroidery" },
  "bamboo-embroidery-hoop-set": { type: ["embroidery hoop", "embroidery hoops", "embroidery"], keywords: "embroidery" },
  "embroidery-needle-kit": { type: ["embroidery scissors", "stork scissors", "sewing needles"], keywords: "scissors" },
};

/** Colour names in the catalogue -> plain colour words that photo titles and tags actually use. */
export const COLOUR_WORDS = {
  Ruby: "red", Charcoal: "grey", Sage: "green", Ivory: "cream",
  Plum: "purple", Navy: "navy blue", Mustard: "mustard",
  Sky: "light blue", Forest: "green", Stone: "beige",
  Natural: "natural", Terracotta: "orange", Teal: "teal", Blush: "pink",
  Royal: "blue", Emerald: "green", Scarlet: "red", Black: "black",
  Lilac: "lilac", Mint: "mint", Sunshine: "yellow",
  Oatmeal: "beige", Rust: "orange", Slate: "grey",
  Camel: "brown", Berry: "burgundy",
  Mist: "grey", Mocha: "brown", Rose: "pink",
  "Powder Pink": "pink", "Baby Blue": "light blue", Lemon: "yellow", White: "white",
  Cloud: "white", Peach: "peach",
  Ecru: "cream", Marigold: "orange", Burgundy: "burgundy", Indigo: "blue",
};

export const CATEGORY_QUERIES = {
  "merino-wool": { queries: ["merino wool yarn", "wool yarn"], keywords: "yarn" },
  "cotton-yarn": { queries: ["cotton yarn", "cotton yarn balls"], keywords: "yarn" },
  "acrylic-yarn": { queries: ["acrylic yarn", "yarn balls"], keywords: "yarn" },
  "chunky-bulky": { queries: ["chunky yarn", "chunky knit"], keywords: "yarn" },
  "baby-soft": { queries: ["pastel yarn", "soft yarn"], keywords: "yarn" },
  "crochet-thread": { queries: ["crochet thread", "thread spools"], keywords: "thread" },
  "needles-hooks": { queries: ["knitting needles", "crochet hooks"], keywords: "needles" },
  accessories: { queries: ["knitting supplies", "knitting notions", "stitch markers"], keywords: "markers" },
  yarn: { queries: ["yarn", "yarn skeins"], keywords: "yarn" },
  "tools-notions": { queries: ["knitting tools", "knitting needles"], keywords: "needles" },
  "kits-patterns": { queries: ["knitting pattern", "crochet pattern", "knitting kit"], keywords: "kit" },
  embroidery: { queries: ["embroidery", "embroidery hoop"], keywords: "embroidery" },
};

/**
 * Home-page hero slides (SLIDES[].file -> searches). Slides need wide photos (landscape, at least 1000 px wide): the
 * seed lays the slide's headline over the left side, so a photo whose subject sits right of centre works best.
 */
export const SLIDE_QUERIES = {
  "new-season-yarns": { queries: ["colorful yarn skeins", "yarn skeins", "wool yarn"], keywords: "yarn" },
  "cash-on-delivery": { queries: ["yarn balls basket", "colorful yarn balls", "cotton yarn balls"], keywords: "yarn" },
  "gentle-yarns-for-little-ones": { queries: ["pastel yarn", "soft pastel yarn balls", "baby yarn"], keywords: "yarn" },
};

/**
 * Manual choices after reviewing the contact sheet (`--review`): key -> an Openverse image id to use,
 * { skip: n } to pass over the n best-ranked photos, or { query, id } to take a photo found by another search.
 * Keys not listed take the best-ranked photo.
 */
export const PICKS = {
  "products/everyday-acrylic-worsted-royal": { query: "blue yarn ball", id: "f23e6490-de2b-49ed-b623-49c6f1ba6af1" },
  "products/brightside-acrylic-dk-mint": { query: "green yarn", id: "f3894798-5bf8-4929-bc8d-5d5b6bc75d6d" },
  "products/snowdrift-chunky-roving-slate": { skip: 1 },
  "products/blanket-maker-super-bulky-camel": { skip: 1 },
  "products/cloud-chenille-chunky-mist": { skip: 1 },
  "products/arm-knitting-mega-roving": { query: "chunky yarn", id: "73b6d4c8-5621-4ebc-9ed7-b0e96b288c97" },
  "products/petal-soft-bamboo-baby-lemon": { query: "yellow yarn", id: "5bd77249-414f-4d10-917d-303d7afcc8f9" },
  "products/lullaby-cotton-milk-dk-mint": { query: "green yarn", id: "9c7664d5-1367-45d7-817f-9b0751373f6f" },
  "slides/cash-on-delivery": { query: "yarn basket", id: "e34f79f4-4267-4cfe-987b-23bba4f3f772" },
  "slides/gentle-yarns-for-little-ones": { query: "colorful yarn balls", id: "bef18aab-c956-4dfe-8a11-7aec9c24931e" },
};

/** Extra words that rule a photo out for one keyword group (a linen texture matches "beige" but is not yarn). */
export const GROUP_EXCLUDE_WORDS = {
  yarn: ["texture", "fabric", "linen", "burlap", "hessian", "canvas", "mesh", "weave", "woven", "cloth", "textile", "background", "quilt", "earring", "earrings", "jewelry", "jewellery", "poster", "romper", "shoes", "booties"],
  thread: ["texture", "fabric", "linen", "burlap", "canvas", "mesh", "weave", "woven", "cloth", "textile", "background", "quilt", "earring", "earrings", "jewelry"],
  needles: ["fabric", "quilt", "textile"],
  blanket: ["poster", "sign", "flyer"],
};

/** Words in a title or tags that mean the photo is not a clean product shot. */
export const EXCLUDE_WORDS = [
  "woman", "women", "man", "men", "girl", "boy", "people", "person", "child", "children", "kid", "portrait", "selfie", "model",
  "adult", "face", "hair", "smile", "wedding", "cat", "kitten", "dog", "puppy", "protest", "street", "graffiti", "yarn bomb",
  "yarnbomb", "yarn bombing", "yarnbombing", "tree", "statue", "nude", "sexy", "building", "architecture", "landscape", "garden",
  "flower", "flowers", "plant", "food", "christmas", "car", "vehicle", "sky", "beach", "festival", "market",
];
