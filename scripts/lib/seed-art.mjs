// Generates the demo store's imagery as lean, self-contained SVG strings (no external fonts or files).
// Everything is deterministic: the same input always yields the same bytes, so re-seeding is stable.
// Used only by scripts/db-seed.mjs; the SVGs are stored in the `media` table.

export const PAL = {
  paper: "#f7f4ee",
  indigo: "#2f3c8f",
  indigoDark: "#222c6e",
  indigoLight: "#8d97de",
  marigold: "#e3a53c",
  ink: "#1b1e33",
  sand: "#e7e1d3",
  night: "#151936",
};

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', Arial, sans-serif";
const SANS_BN = "'Segoe UI', 'Nirmala UI', Arial, sans-serif";

/* ------------------------------------------------------------------ */
/* Small helpers                                                        */
/* ------------------------------------------------------------------ */

const rd = (n) => Math.round(n);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

export function esc(value) {
  return String(value).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function rgbToHex(rgb) {
  return "#" + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
}
/** Linear mix: t=0 gives `a`, t=1 gives `b`. */
export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = seedOf(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grad = (id, stops, attrs = "") =>
  `<linearGradient id="${id}" ${attrs}>${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ""}/>`).join("")}</linearGradient>`;
const radial = (id, stops, attrs = "") =>
  `<radialGradient id="${id}" ${attrs}>${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ""}/>`).join("")}</radialGradient>`;

function svgDoc(w, h, defs, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
}

/* ------------------------------------------------------------------ */
/* Subjects: each returns { defs, body, groundY, groundRx, scale } in a   */
/* local coordinate system centred on (0,0), roughly +/-250 units wide.  */
/* ------------------------------------------------------------------ */

const R = 230;

/** A wound ball of yarn. Winding strands are half-ellipses (great circles seen from outside). */
function ball({ id, color, style = "fine", seed = id, tail = true }) {
  const rnd = rng(seed);
  const dark = mix(color, "#120f2b", 0.34);
  const light = mix(color, "#ffffff", 0.45);
  const bundles = style === "fine" ? 4 : 3;
  const per = style === "chunky" ? 3 : style === "light" ? 4 : 9;
  const gap = style === "chunky" ? 0.11 : style === "light" ? 0.07 : 0.043;
  let d = "";
  for (let b = 0; b < bundles; b++) {
    const th = (b / bundles) * Math.PI + (rnd() - 0.5) * 0.45;
    const x = Math.cos(th) * R;
    const y = Math.sin(th) * R;
    const ry0 = 0.1 + rnd() * 0.3;
    const sweep = rnd() > 0.5 ? 1 : 0;
    for (let k = 0; k < per; k++) {
      d += `M${rd(x)} ${rd(y)}A${R} ${rd(R * (ry0 + k * gap))} ${rd((th * 180) / Math.PI)} 0 ${sweep} ${rd(-x)} ${rd(-y)}`;
    }
  }
  const [wDark, wLight] = style === "chunky" ? [30, 13] : style === "light" ? [12, 5] : [8, 3];
  const defs =
    `<clipPath id="${id}c"><circle r="${R}"/></clipPath>` +
    radial(`${id}g`, [[0, mix(color, "#ffffff", 0.22)], [0.55, color], [1, mix(color, "#120f2b", 0.22)]], 'cx=".35" cy=".3" r=".85"') +
    radial(`${id}s`, [[0, "#ffffff", 0.34], [0.42, "#ffffff", 0], [1, "#0b0a1a", 0.36]], 'cx=".33" cy=".28" r=".8"');
  let body =
    `<g clip-path="url(#${id}c)"><circle r="${R}" fill="url(#${id}g)"/>` +
    `<path d="${d}" fill="none" stroke="${dark}" stroke-width="${wDark}" stroke-opacity=".42" stroke-linecap="round"/>` +
    (style === "chunky"
      ? // twisted-ply texture: light ticks across the thick strand
        `<path d="${d}" fill="none" stroke="${light}" stroke-width="${wDark - 4}" stroke-opacity=".26" stroke-dasharray="4 12"/>`
      : `<path d="${d}" fill="none" stroke="${light}" stroke-width="${wLight}" stroke-opacity=".55" stroke-linecap="round" transform="translate(-4 -5)"/>`) +
    `<circle r="${R}" fill="url(#${id}s)"/></g>` +
    `<ellipse cx="-88" cy="-112" rx="62" ry="32" fill="#fff" opacity=".2" transform="rotate(-36 -88 -112)"/>`;
  if (tail) {
    body +=
      `<path d="M126 192C176 256 246 252 282 276S326 310 262 302" fill="none" stroke="${dark}" stroke-width="13" stroke-linecap="round" opacity=".55"/>` +
      `<path d="M126 192C176 256 246 252 282 276S326 310 262 302" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"/>`;
  }
  return { defs, body, groundY: R - 4, groundRx: 215, scale: 1.1 };
}

/** Cone of cotton on a cardboard core. */
function cone({ id, color }) {
  const dark = mix(color, "#120f2b", 0.3);
  const light = mix(color, "#ffffff", 0.4);
  let lines = "";
  const n = 34;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const y = -230 + t * 430;
    const rx = 70 + t * 130;
    const ry = 20 + t * 28;
    lines += `<path d="M${-rx} ${rd(y)}A${rd(rx)} ${rd(ry)} 0 0 0 ${rx} ${rd(y)}" stroke="${i % 2 ? dark : light}" stroke-opacity="${i % 2 ? 0.35 : 0.5}"/>`;
  }
  const defs =
    grad(`${id}g`, [[0, mix(color, "#120f2b", 0.25)], [0.35, mix(color, "#ffffff", 0.18)], [0.6, color], [1, mix(color, "#120f2b", 0.32)]], 'x1="0" x2="1" y1="0" y2="0"') +
    grad(`${id}k`, [[0, "#b8915c"], [0.5, "#dcb987"], [1, "#a6804d"]], 'x1="0" x2="1" y1="0" y2="0"');
  const body =
    `<path d="M-200 200A200 48 0 0 0 200 200V222A200 48 0 0 1 -200 222Z" fill="url(#${id}k)"/>` +
    `<path d="M-70 -230L-200 200A200 48 0 0 0 200 200L70 -230Z" fill="url(#${id}g)"/>` +
    `<g fill="none" stroke-width="5" stroke-linecap="round">${lines}</g>` +
    `<ellipse cy="-230" rx="70" ry="20" fill="${mix(color, "#120f2b", 0.15)}"/>` +
    `<path d="M-30 -230V-262A30 9 0 0 1 30 -262V-230Z" fill="url(#${id}k)"/>` +
    `<ellipse cy="-262" rx="30" ry="9" fill="#efd6ab"/><ellipse cy="-262" rx="15" ry="4" fill="#7e5f35"/>`;
  return { defs, body, groundY: 220, groundRx: 215, scale: 1 };
}

/** Looped hanks of yarn (one big variegated hank, or a row of small ones). */
function hanks({ id, colors, variegated = false, label = "" }) {
  const n = variegated ? 1 : colors.length;
  const out = [];
  let defs = "";
  for (let i = 0; i < n; i++) {
    const c = colors[i % colors.length];
    const x = n === 1 ? 0 : (i - (n - 1) / 2) * (n > 4 ? 82 : 96);
    const rot = n === 1 ? -10 : (i - (n - 1) / 2) * 6;
    const w = n === 1 ? 70 : 38;
    const rx = n === 1 ? 92 : 50;
    const h = n === 1 ? 300 : 250;
    let stroke = c;
    if (variegated) {
      defs += grad(`${id}v`, colors.map((col, k) => [k / (colors.length - 1), col]), 'x1="0" y1="0" x2="0" y2="1"');
      stroke = `url(#${id}v)`;
    }
    const loop = `M${-rx} ${-h + rx}A${rx} ${rx} 0 0 1 ${rx} ${-h + rx}V${h - rx}A${rx} ${rx} 0 0 1 ${-rx} ${h - rx}Z`;
    const dk = mix(c, "#120f2b", 0.3);
    const lt = mix(c, "#ffffff", 0.5);
    out.push(
      `<g transform="translate(${x} 0) rotate(${rot}) scale(${n === 1 ? 1 : 0.86})">` +
        `<path d="${loop}" fill="none" stroke="${dk}" stroke-width="${w + 6}" stroke-linejoin="round" opacity=".35" transform="translate(5 6)"/>` +
        `<path d="${loop}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>` +
        `<path d="${loop}" fill="none" stroke="${lt}" stroke-width="${w}" stroke-linejoin="round" stroke-dasharray="2 9" opacity=".32"/>` +
        `<path d="${loop}" fill="none" stroke="${dk}" stroke-width="${w * 0.22}" stroke-linejoin="round" opacity=".25"/>` +
        `<rect x="${-rx - w / 2 - 6}" y="-26" width="${(rx + w / 2 + 6) * 2}" height="52" rx="6" fill="${PAL.paper}"/>` +
        `<rect x="${-rx - w / 2 - 6}" y="-26" width="${(rx + w / 2 + 6) * 2}" height="9" fill="${PAL.marigold}"/>` +
        (n === 1 && label
          ? `<text y="14" font-family="${SERIF}" font-size="22" font-weight="700" letter-spacing="3" text-anchor="middle" fill="${PAL.ink}">${esc(label)}</text>`
          : "") +
        `</g>`
    );
  }
  return { defs, body: out.join(""), groundY: n === 1 ? 336 : 252, groundRx: n === 1 ? 190 : 300, scale: n === 1 ? 0.85 : 1 };
}

/** A fan of knitting needles tied with a ribbon. */
function needles({ tones, widths, spread = 46, length = 470, ribbon = PAL.indigo, knob = null }) {
  const n = tones.length;
  let items = "";
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? 0 : spread * (i / (n - 1) - 0.5);
    const L = length - (i % 2) * 24;
    const w = widths[i % widths.length];
    const t = tones[i];
    items +=
      `<g transform="rotate(${rd(a)} 0 230)">` +
      `<path d="M${-w / 2} 230V${-L + 290}L0 ${230 - L}L${w / 2} ${-L + 290}V230Z" fill="${t}"/>` +
      `<path d="M${-w / 2 + w * 0.18} 230V${-L + 292}" stroke="#fff" stroke-opacity=".35" stroke-width="${Math.max(2, w * 0.14)}" stroke-linecap="round"/>` +
      `<path d="M${w / 2 - w * 0.12} 230V${-L + 292}" stroke="${mix(t, "#120f2b", 0.5)}" stroke-opacity=".25" stroke-width="${Math.max(2, w * 0.12)}"/>` +
      `<circle cy="236" r="${rd(w * 0.95)}" fill="${knob ?? mix(t, "#120f2b", 0.3)}"/>` +
      `</g>`;
  }
  const body =
    items +
    `<rect x="-120" y="38" width="240" height="40" rx="9" fill="${ribbon}"/><rect x="-120" y="38" width="240" height="9" rx="4" fill="${PAL.marigold}"/>`;
  return { defs: "", body, groundY: 262, groundRx: 170, scale: 1.04 };
}

/** Case with interchangeable needle tips and cables. */
function kit({ id }) {
  const tips = [];
  for (let i = 0; i < 9; i++) {
    const x = -184 + i * 46;
    const w = 14 + i * 1.6;
    const len = 120 + i * 11;
    tips.push(
      `<rect x="${rd(x - w / 2)}" y="${-len + 40}" width="${w.toFixed(1)}" height="${len}" rx="${(w / 2).toFixed(1)}" fill="url(#${id}m)"/>` +
        `<rect x="${rd(x - w / 2)}" y="30" width="${w.toFixed(1)}" height="18" fill="${PAL.marigold}"/>`
    );
  }
  const defs =
    grad(`${id}m`, [[0, "#9aa1c4"], [0.4, "#f1f3fb"], [1, "#8189b0"]], 'x1="0" x2="1" y1="0" y2="0"') +
    grad(`${id}b`, [[0, "#3a49a8"], [1, PAL.indigoDark]], 'x1="0" y1="0" x2="1" y2="1"');
  const body =
    `<rect x="-250" y="-190" width="500" height="380" rx="30" fill="url(#${id}b)"/>` +
    `<rect x="-232" y="-172" width="464" height="344" rx="22" fill="none" stroke="${PAL.marigold}" stroke-width="3" stroke-dasharray="9 7" opacity=".8"/>` +
    tips.join("") +
    `<rect x="-216" y="48" width="432" height="104" rx="14" fill="${mix(PAL.indigoDark, "#000000", 0.2)}"/>` +
    `<rect x="-216" y="48" width="432" height="10" rx="5" fill="#ffffff" opacity=".1"/>` +
    `<g fill="none" stroke-linecap="round"><ellipse cx="120" cy="176" rx="96" ry="30" stroke="${PAL.marigold}" stroke-width="10"/><ellipse cx="126" cy="182" rx="74" ry="22" stroke="${PAL.marigold}" stroke-width="10" opacity=".75"/></g>`;
  return { defs, body, groundY: 204, groundRx: 280, scale: 1.12 };
}

/** A fan of crochet hooks with colour-coded handles. */
function hooks({ id, handles }) {
  const n = handles.length;
  let items = "";
  for (let i = 0; i < n; i++) {
    const a = 44 * (i / (n - 1) - 0.5);
    const hc = handles[i];
    items +=
      `<g transform="rotate(${rd(a)} 0 230)">` +
      `<rect x="-9" y="-250" width="18" height="490" rx="8" fill="url(#${id}m)"/>` +
      `<path d="M0 -246V-262Q0 -288 24 -288" fill="none" stroke="url(#${id}m)" stroke-width="17" stroke-linecap="round"/>` +
      `<rect x="-20" y="-6" width="40" height="246" rx="20" fill="${hc}"/>` +
      `<rect x="-12" y="4" width="8" height="226" rx="4" fill="#fff" opacity=".28"/>` +
      `<rect x="-20" y="-6" width="40" height="22" rx="10" fill="${mix(hc, "#120f2b", 0.25)}"/>` +
      `</g>`;
  }
  const defs = grad(`${id}m`, [[0, "#9aa1c4"], [0.45, "#f1f3fb"], [1, "#868eb4"]], 'x1="0" x2="1" y1="0" y2="0"');
  return { defs, body: items, groundY: 262, groundRx: 200, scale: 1.0 };
}

/** Ring stitch markers scattered next to a small tin. */
function markers({ id, colors }) {
  const rnd = rng(id);
  let rings = "";
  const spots = [[-150, -70], [-72, -112], [-108, -20], [-52, -48], [110, -150], [190, -96], [86, -64], [160, -14], [236, 34], [96, 54], [186, 112], [20, 120], [-70, 150], [-168, 128]];
  spots.forEach(([x, y], i) => {
    const c = colors[i % colors.length];
    const r = 30 + rnd() * 8;
    rings +=
      `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="none" stroke="${mix(c, "#120f2b", 0.3)}" stroke-width="15" opacity=".5" transform="translate(3 4)"/>` +
      `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="none" stroke="${c}" stroke-width="13"/>` +
      `<circle cx="${x + r}" cy="${y}" r="6" fill="${mix(c, "#ffffff", 0.5)}"/>`;
  });
  const defs = radial(`${id}t`, [[0, "#f6f3ea"], [1, "#cfc7b4"]], 'cx=".4" cy=".35" r=".8"');
  const body =
    `<circle cx="-110" cy="-70" r="150" fill="url(#${id}t)"/><circle cx="-110" cy="-70" r="150" fill="none" stroke="${PAL.indigo}" stroke-width="14"/>` +
    `<circle cx="-110" cy="-70" r="118" fill="${PAL.indigo}" opacity=".12"/>` +
    rings;
  return { defs, body, groundY: 190, groundRx: 260, scale: 1.0 };
}

/** Hand tally counter. */
function counter({ id }) {
  const defs =
    radial(`${id}b`, [[0, "#5a68c4"], [0.6, PAL.indigo], [1, PAL.indigoDark]], 'cx=".35" cy=".3" r=".9"') +
    grad(`${id}m`, [[0, "#9aa1c4"], [0.45, "#f1f3fb"], [1, "#868eb4"]], 'x1="0" y1="0" x2="1" y2="1"');
  const body =
    `<circle cx="-168" cy="150" r="66" fill="none" stroke="url(#${id}m)" stroke-width="24"/>` +
    `<circle r="190" fill="url(#${id}b)"/><circle r="190" fill="none" stroke="url(#${id}m)" stroke-width="12"/>` +
    `<rect x="-128" y="-62" width="256" height="136" rx="20" fill="${PAL.paper}"/><rect x="-128" y="-62" width="256" height="136" rx="20" fill="none" stroke="${PAL.ink}" stroke-opacity=".25" stroke-width="3"/>` +
    `<text x="0" y="36" font-family="${SANS}" font-size="104" font-weight="700" text-anchor="middle" fill="${PAL.ink}" letter-spacing="6">0128</text>` +
    `<circle cx="112" cy="-132" r="66" fill="${PAL.marigold}"/><circle cx="112" cy="-132" r="66" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="6"/>` +
    `<circle cx="112" cy="-132" r="40" fill="#b9791c" opacity=".35"/>` +
    `<circle cx="-112" cy="-138" r="28" fill="${PAL.ink}"/><circle cx="-112" cy="-138" r="14" fill="#ffffff" opacity=".25"/>` +
    `<path d="M-60 128H60" stroke="#ffffff" stroke-opacity=".35" stroke-width="6" stroke-linecap="round"/>`;
  return { defs, body, groundY: 190, groundRx: 250, scale: 1.12 };
}

/** Canvas tote bag with a couple of yarn balls peeking out. */
function tote({ id, color }) {
  const dark = mix(color, "#120f2b", 0.28);
  const light = mix(color, "#ffffff", 0.3);
  const peek = (cx, cy, r, c) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><path d="M${cx - r * 0.8} ${cy - r * 0.2}Q${cx} ${cy - r * 0.9} ${cx + r * 0.8} ${cy - r * 0.1}M${cx - r * 0.6} ${cy - r * 0.6}Q${cx + r * 0.2} ${cy - r * 0.1} ${cx + r * 0.7} ${cy - r * 0.6}" fill="none" stroke="${mix(c, "#120f2b", 0.3)}" stroke-width="6" opacity=".5"/>`;
  const defs =
    grad(`${id}g`, [[0, light], [1, color]], 'x1="0" y1="0" x2="1" y2="1"') +
    `<pattern id="${id}t" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 4.5H9M4.5 0V9" stroke="${dark}" stroke-opacity=".1" stroke-width="1.6"/></pattern>`;
  const body =
    `<path d="M-72 -128C-72 -300 72 -300 72 -128" fill="none" stroke="${dark}" stroke-width="26" stroke-linecap="round"/>` +
    peek(-70, -150, 92, PAL.marigold) +
    peek(66, -168, 82, "#efe6d2") +
    `<path d="M92 -176L158 -300" stroke="#c9a876" stroke-width="12" stroke-linecap="round"/><circle cx="160" cy="-304" r="14" fill="#c9a876"/>` +
    `<path d="M-198 -120H198L226 196Q228 226 198 226H-198Q-228 226 -226 196Z" fill="url(#${id}g)"/>` +
    `<path d="M-198 -120H198L226 196Q228 226 198 226H-198Q-228 226 -226 196Z" fill="url(#${id}t)"/>` +
    `<path d="M-206 -86H206" stroke="${dark}" stroke-width="4" stroke-dasharray="12 8" opacity=".55"/>` +
    `<path d="M-198 -120H198" stroke="${dark}" stroke-width="10" opacity=".3"/>` +
    `<circle cy="60" r="62" fill="${PAL.indigo}"/><circle cy="60" r="62" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="4"/>` +
    `<path d="M-22 32C-22 6 24 12 24 36C24 62 -24 56 -24 84C-24 112 28 108 26 86" fill="none" stroke="${PAL.marigold}" stroke-width="10" stroke-linecap="round" transform="translate(0 -4) scale(.9) translate(0 8)"/>`;
  return { defs, body, groundY: 224, groundRx: 260, scale: 1.12 };
}

/** Wooden yarn bowl with a ball resting in it. */
function bowl({ id, color }) {
  const defs =
    grad(`${id}w`, [[0, "#d9a76c"], [0.5, "#c08650"], [1, "#8f5f35"]], 'x1="0" y1="0" x2="1" y2="1"') +
    grad(`${id}i`, [[0, "#6d4524"], [1, "#9b6a3c"]], 'x1="0" y1="0" x2="0" y2="1"');
  const ballPart = ball({ id: `${id}b`, color, style: "fine", seed: `${id}b`, tail: false });
  const body =
    `<ellipse cy="40" rx="280" ry="62" fill="url(#${id}i)"/>` +
    `<g transform="translate(0 -52) scale(.82)">${ballPart.body}</g>` +
    `<path d="M-280 40C-262 240 -140 336 0 336C140 336 262 240 280 40A280 62 0 0 1 -280 40Z" fill="url(#${id}w)"/>` +
    `<path d="M-280 40A280 62 0 0 0 280 40" fill="none" stroke="#e8c08c" stroke-width="7"/>` +
    `<path d="M-200 150C-110 230 110 230 200 150" fill="none" stroke="#7a4d2a" stroke-width="5" opacity=".45"/>` +
    `<path d="M-150 205C-70 262 70 262 150 205" fill="none" stroke="#7a4d2a" stroke-width="5" opacity=".35"/>` +
    `<path d="M-60 100C-30 150 30 150 60 100" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="M-60 100C-100 120 -170 100 -220 60" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" opacity=".85"/>`;
  return { defs: defs + ballPart.defs, body, groundY: 332, groundRx: 260, scale: 0.9 };
}

/** Crochet thread: a small ball resting on a lace doily. */
function thread({ id, color }) {
  const ballPart = ball({ id: `${id}b`, color, style: "fine", seed: `${id}b`, tail: false });
  const ring = (r, dash, w, op) => `<circle r="${r}" fill="none" stroke="#fff" stroke-width="${w}" stroke-dasharray="${dash}" stroke-linecap="round" opacity="${op}"/>`;
  const body =
    `<g transform="translate(0 118) scale(1 .42)">` +
    `<circle r="262" fill="#fff" opacity=".55"/>${ring(250, "18 12", 9, 0.95)}${ring(214, "5 11", 7, 0.9)}${ring(176, "40 10", 5, 0.8)}${ring(128, "4 9", 6, 0.8)}${ring(84, "20 10", 4, 0.7)}</g>` +
    `<g transform="translate(0 -10) scale(.78)">${ballPart.body}` +
    `<path d="M120 196C230 300 330 280 400 330" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"/></g>`;
  return { defs: ballPart.defs, body, groundY: 262, groundRx: 270, scale: 1.05 };
}

/** A small pyramid of mixed balls. */
function pack({ id, colors }) {
  const layout = [[0, -150], [-92, -22], [92, -22], [-184, 106], [0, 106], [184, 106]];
  let body = "";
  let defs = "";
  layout.slice(0, colors.length).forEach(([x, y], i) => {
    const b = ball({ id: `${id}${i}`, color: colors[i], style: "light", seed: `${id}${i}`, tail: false });
    defs += b.defs;
    body += `<g transform="translate(${x} ${y}) scale(.42)">${b.body}</g>`;
  });
  return { defs, body, groundY: 235, groundRx: 290, scale: 1.05 };
}

const SUBJECTS = { ball, cone, hanks, needles, kit, hooks, markers, counter, tote, bowl, thread, pack };

function subject(art, id, tint) {
  const fn = SUBJECTS[art.kind];
  if (!fn) throw new Error(`Unknown art kind "${art.kind}"`);
  return fn({ id, color: tint, ...art });
}

/* ------------------------------------------------------------------ */
/* Product image (3:4 — the storefront card/gallery ratio)              */
/* ------------------------------------------------------------------ */

/**
 * @param {object} p
 * @param {{kind:string}} p.art   subject definition (see SUBJECTS)
 * @param {string} p.tint         the product/colour hex, drives the backdrop tone
 * @param {string} p.name         product name (label strip)
 * @param {string} [p.sub]        second label line (colour, weight, ...)
 * @param {string} p.id           unique id prefix
 */
export function productImage({ art, tint, name, sub = "", id }) {
  const W = 900;
  const H = 1200;
  const subj = subject(art, id, tint);
  const s = subj.scale ?? 1;
  const archTint = luminance(tint) > 0.72 ? mix(PAL.indigo, PAL.paper, 0.86) : mix(tint, PAL.paper, 0.8);
  const ground = 862;
  const ty = ground - subj.groundY * s - 6;
  const nameSize = clamp(Math.floor(650 / (name.length * 0.6)), 26, 40);

  const defs =
    grad(`${id}-bg`, [[0, PAL.paper], [1, "#efe9dc"]], 'x1="0" y1="0" x2="0" y2="1"') +
    grad(`${id}-ar`, [[0, mix(archTint, "#ffffff", 0.45)], [1, archTint]], 'x1="0" y1="0" x2="0" y2="1"') +
    grad(`${id}-sh`, [[0, "#e4dccb"], [1, "#d6ccb6"]], 'x1="0" y1="0" x2="0" y2="1"') +
    radial(`${id}-gs`, [[0, PAL.ink, 0.3], [1, PAL.ink, 0]]) +
    subj.defs;

  const swatch = luminance(tint) > 0.85 ? mix(tint, PAL.ink, 0.12) : tint;
  const body =
    `<rect width="${W}" height="${H}" fill="url(#${id}-bg)"/>` +
    `<path d="M110 ${ground}V420A340 340 0 0 1 790 420V${ground}Z" fill="url(#${id}-ar)"/>` +
    `<path d="M178 ${ground}V430A272 272 0 0 1 722 430V${ground}" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="3"/>` +
    `<rect y="${ground}" width="${W}" height="${H - ground}" fill="url(#${id}-sh)"/>` +
    `<rect y="${ground}" width="${W}" height="5" fill="#ffffff" opacity=".55"/>` +
    `<ellipse cx="450" cy="${ground + 4}" rx="${rd(subj.groundRx * s * 1.05)}" ry="${rd(26 * Math.max(s, 0.9))}" fill="url(#${id}-gs)"/>` +
    `<g transform="translate(450 ${rd(ty)}) scale(${s})">${subj.body}</g>` +
    // label strip
    `<rect x="60" y="1012" width="780" height="118" rx="22" fill="${PAL.ink}"/>` +
    `<rect x="60" y="1012" width="8" height="118" rx="4" fill="${PAL.marigold}"/>` +
    `<circle cx="116" cy="1071" r="26" fill="${swatch}" stroke="#ffffff" stroke-opacity=".85" stroke-width="4"/>` +
    `<text x="164" y="${sub ? 1066 : 1081}" font-family="${SERIF}" font-size="${nameSize}" font-weight="700" fill="${PAL.paper}">${esc(name)}</text>` +
    (sub ? `<text x="164" y="1106" font-family="${SANS}" font-size="27" fill="${PAL.sand}" opacity=".9">${esc(sub)}</text>` : "") +
    `<text x="816" y="1106" font-family="${SERIF}" font-size="18" font-weight="700" letter-spacing="4" text-anchor="end" fill="${PAL.marigold}">SUTORA</text>`;
  return svgDoc(W, H, defs, body);
}

/* ------------------------------------------------------------------ */
/* Category image (square: shown as a small round avatar + OG image)    */
/* ------------------------------------------------------------------ */

/**
 * @param {object} c
 * @param {string} c.bg      background colour
 * @param {{kind:string}} c.art  subject definition
 * @param {string} c.tint    colour driving subject accents
 * @param {string} c.id
 */
export function categoryImage({ bg, art, id, tint, scale = 0.5 }) {
  const S = 400;
  const subj = subject(art, id, tint);
  const s = (subj.scale ?? 1) * scale;
  const lightBg = luminance(bg) > 0.6;
  const defs =
    grad(`${id}-bg`, [[0, mix(bg, "#ffffff", 0.28)], [1, mix(bg, "#120f2b", 0.14)]], 'x1="0" y1="0" x2="1" y2="1"') +
    radial(`${id}-gs`, [[0, PAL.ink, 0.28], [1, PAL.ink, 0]]) +
    subj.defs;
  const ring = lightBg ? "#ffffff" : "#ffffff";
  const body =
    `<rect width="${S}" height="${S}" fill="url(#${id}-bg)"/>` +
    `<circle cx="200" cy="200" r="168" fill="${ring}" opacity=".22"/>` +
    `<circle cx="200" cy="200" r="132" fill="none" stroke="${ring}" stroke-opacity=".35" stroke-width="2" stroke-dasharray="3 9" stroke-linecap="round"/>` +
    `<ellipse cx="200" cy="${rd(200 + (subj.groundY - 6) * s + 6)}" rx="${rd(subj.groundRx * s * 1.05)}" ry="${rd(14 * Math.max(s * 1.6, 0.8))}" fill="url(#${id}-gs)"/>` +
    `<g transform="translate(200 ${rd(200 + 4)}) scale(${s})">${subj.body}</g>`;
  return svgDoc(S, S, defs, body);
}

/* ------------------------------------------------------------------ */
/* Hero banners (2:1 — shown full-width by the slider, text baked in)   */
/* ------------------------------------------------------------------ */

function place(subj, x, y, s, rot = 0) {
  return { defs: subj.defs, body: `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${subj.body}</g>` };
}

function ctaPill({ x, y, label, fill, color }) {
  const w = label.length * 22 + 150;
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="86" rx="43" fill="${fill}"/>` +
    `<text x="${x + 46}" y="${y + 56}" font-family="${SANS}" font-size="36" font-weight="700" fill="${color}">${esc(label)}</text>` +
    `<path d="M${x + w - 62} ${y + 43}H${x + w - 34}M${x + w - 46} ${y + 31}L${x + w - 32} ${y + 43}L${x + w - 46} ${y + 55}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

function heroText({ eyebrow, lines, sub, cta, ink, eyebrowColor, subColor, pill, pillText, size = 92 }) {
  const lineH = size * 1.08;
  const top = 270 - ((lines.length - 1) * lineH) / 2;
  let t = `<text x="112" y="${rd(top - size * 0.95)}" font-family="${SANS}" font-size="27" font-weight="700" letter-spacing="7" fill="${eyebrowColor}">${esc(eyebrow.toUpperCase())}</text>`;
  lines.forEach((ln, i) => {
    t += `<text x="108" y="${rd(top + i * lineH + size * 0.3)}" font-family="${SERIF}" font-size="${size}" font-weight="700" fill="${ink}">${esc(ln)}</text>`;
  });
  const subY = top + (lines.length - 1) * lineH + size * 0.3 + 78;
  t += `<text x="112" y="${rd(subY)}" font-family="${SANS_BN}" font-size="40" fill="${subColor}">${esc(sub)}</text>`;
  t += ctaPill({ x: 112, y: rd(subY + 56), label: cta, fill: pill, color: pillText });
  return t;
}

/** Decorative strands: big soft arcs in the background. */
function strands(color, opacity, seed, width = 1600, height = 800) {
  const rnd = rng(seed);
  let d = "";
  for (let i = 0; i < 9; i++) {
    const x1 = rd(width * (0.45 + rnd() * 0.1));
    const y1 = rd(height * (rnd() * 1.1 - 0.05));
    const x2 = rd(width * (0.95 + rnd() * 0.1));
    const y2 = rd(height * (rnd() * 1.1 - 0.05));
    d += `M${x1} ${y1}Q${rd((x1 + x2) / 2)} ${rd((y1 + y2) / 2 + (rnd() - 0.5) * 500)} ${x2} ${y2}`;
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" opacity="${opacity}"/>`;
}

/** The words on each hero slide, shared by the illustrated banner and the photo banner. */
export const HERO_COPY = {
  "new-season": {
    eyebrow: "New season",
    lines: ["New season yarns", "are here"],
    sub: "Soft merino, breathable cotton, cosy chunky",
    cta: "Shop now",
  },
  cod: {
    eyebrow: "Nationwide delivery",
    lines: ["Cash on delivery", "across all 64 districts"],
    sub: "Inside Dhaka ৳80 · Outside Dhaka ৳120",
    cta: "Start shopping",
    size: 78,
  },
  baby: {
    eyebrow: "Baby soft",
    lines: ["Gentle yarns", "for little ones"],
    sub: "Hypoallergenic bamboo blends",
    cta: "Explore Baby Soft",
  },
};

/**
 * Transparent 1600x800 layer laid over a hero PHOTO: a dark wash on the left that fades out towards the centre,
 * with the slide's headline in light type on top. The seed composites it onto the photo.
 */
export function heroOverlay(kind) {
  const copy = HERO_COPY[kind];
  if (!copy) throw new Error(`Unknown hero "${kind}"`);
  const defs =
    `<linearGradient id="ov-x" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#121633" stop-opacity=".9"/><stop offset=".42" stop-color="#121633" stop-opacity=".66"/>` +
    `<stop offset=".72" stop-color="#121633" stop-opacity="0"/></linearGradient>`;
  const body =
    `<rect width="1600" height="800" fill="url(#ov-x)"/>` +
    heroText({ ...copy, ink: "#ffffff", eyebrowColor: PAL.marigold, subColor: "#efe9dc", pill: PAL.marigold, pillText: PAL.ink });
  return svgDoc(1600, 800, defs, body);
}

export function heroImage(kind) {
  const W = 1600;
  const H = 800;
  if (kind === "new-season") {
    const balls = [
      place(ball({ id: "h1a", color: PAL.marigold, style: "fine", seed: "h1a" }), 1190, 395, 0.9, 8),
      place(ball({ id: "h1b", color: "#eee4cf", style: "light", seed: "h1b", tail: false }), 935, 590, 0.46),
      place(ball({ id: "h1c", color: "#9b1c31", style: "light", seed: "h1c" }), 1440, 595, 0.54, -12),
      place(ball({ id: "h1d", color: "#8a9f82", style: "light", seed: "h1d", tail: false }), 1420, 185, 0.41),
    ];
    const defs = grad("h1-bg", [[0, PAL.indigo], [1, PAL.indigoDark]], 'x1="0" y1="0" x2="1" y2="1"') + balls.map((b) => b.defs).join("");
    const body =
      `<rect width="${W}" height="${H}" fill="url(#h1-bg)"/>` +
      strands(PAL.indigoLight, 0.4, "s1") +
      `<circle cx="1190" cy="395" r="330" fill="${PAL.marigold}" opacity=".12"/>` +
      balls.map((b) => b.body).join("") +
      heroText({
        ...HERO_COPY["new-season"],
        ink: PAL.paper,
        eyebrowColor: PAL.marigold,
        subColor: PAL.sand,
        pill: PAL.marigold,
        pillText: PAL.ink,
      });
    return svgDoc(W, H, defs, body);
  }

  if (kind === "cod") {
    const b1 = place(ball({ id: "h2a", color: PAL.indigo, style: "fine", seed: "h2a" }), 1010, 560, 0.5, 6);
    const b2 = place(ball({ id: "h2b", color: "#c21f2b", style: "light", seed: "h2b", tail: false }), 1470, 600, 0.45);
    const defs = grad("h2-bg", [[0, PAL.paper], [1, "#efe7d6"]], 'x1="0" y1="0" x2="1" y2="1"') + b1.defs + b2.defs;
    const box =
      `<g transform="translate(1235 430)">` +
      `<ellipse cy="224" rx="250" ry="30" fill="${PAL.ink}" opacity=".16"/>` +
      `<path d="M-190 -60L0 -150L190 -60L0 36Z" fill="#dcb987"/>` +
      `<path d="M-190 -60L0 36V232L-190 140Z" fill="#c9a06a"/>` +
      `<path d="M190 -60L0 36V232L190 140Z" fill="#b58a55"/>` +
      `<path d="M-95 -105L95 -13V-45L-95 -137Z" fill="#fff" opacity=".0"/>` +
      `<path d="M-52 -128L-8 -150L142 -76L98 -52Z" fill="#f0e2c4"/>` +
      `<path d="M0 36V232" stroke="#fff" stroke-opacity=".25" stroke-width="3"/>` +
      `<path d="M-100 -108L0 -58" stroke="${PAL.marigold}" stroke-width="18" opacity=".95"/>` +
      `<g transform="translate(88 124) rotate(-8)"><rect x="-70" y="-34" width="140" height="68" rx="10" fill="${PAL.paper}" stroke="${PAL.indigo}" stroke-width="4"/>` +
      `<text y="14" font-family="${SERIF}" font-size="40" font-weight="700" text-anchor="middle" fill="${PAL.indigo}">COD</text></g>` +
      `<g transform="translate(-92 104) rotate(8)"><circle r="46" fill="${PAL.indigo}"/><path d="M-12 -16C-12 -32 14 -28 14 -12C14 4 -14 0 -14 18C-14 34 16 32 16 20" fill="none" stroke="${PAL.marigold}" stroke-width="7" stroke-linecap="round"/></g>` +
      `</g>`;
    const route =
      `<path d="M830 740C900 700 1010 760 1120 735" fill="none" stroke="${PAL.indigo}" stroke-opacity=".35" stroke-width="5" stroke-dasharray="2 16" stroke-linecap="round"/>`;
    const body =
      `<rect width="${W}" height="${H}" fill="url(#h2-bg)"/>` +
      `<circle cx="1230" cy="410" r="350" fill="${PAL.marigold}" opacity=".9"/><circle cx="1230" cy="410" r="350" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round" transform="scale(1.07) translate(-91 -27)"/>` +
      strands(PAL.indigo, 0.12, "s2") +
      route +
      b1.body +
      b2.body +
      box +
      heroText({
        ...HERO_COPY.cod,
        ink: PAL.ink,
        eyebrowColor: PAL.indigo,
        subColor: "#41456b",
        pill: PAL.indigo,
        pillText: "#ffffff",
      });
    return svgDoc(W, H, defs, body);
  }

  if (kind === "baby") {
    const balls = [
      place(ball({ id: "h3a", color: "#e59db4", style: "fine", seed: "h3a" }), 1180, 410, 1.08, -6),
      place(ball({ id: "h3b", color: "#bcd9ea", style: "light", seed: "h3b", tail: false }), 955, 580, 0.55),
      place(ball({ id: "h3c", color: "#efe29a", style: "light", seed: "h3c" }), 1450, 585, 0.6, 10),
      place(ball({ id: "h3d", color: "#fbf8f1", style: "light", seed: "h3d", tail: false }), 1415, 205, 0.46),
    ];
    const defs = grad("h3-bg", [[0, "#f6e3e6"], [1, "#fbf1e9"]], 'x1="0" y1="0" x2="1" y2="1"') + balls.map((b) => b.defs).join("");
    const hearts = [[760, 120, 1], [1010, 90, 0.7], [1530, 400, 0.8], [840, 700, 0.8]]
      .map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 22C-34 -2 -26 -34 -8 -34C0 -34 0 -26 0 -24C0 -26 0 -34 8 -34C26 -34 34 -2 0 22Z" fill="${PAL.marigold}" opacity=".55"/>`)
      .join("");
    const body =
      `<rect width="${W}" height="${H}" fill="url(#h3-bg)"/>` +
      strands("#d99aa9", 0.3, "s3") +
      `<circle cx="1190" cy="410" r="320" fill="#fff" opacity=".5"/>` +
      hearts +
      balls.map((b) => b.body).join("") +
      heroText({
        ...HERO_COPY.baby,
        ink: PAL.indigoDark,
        eyebrowColor: "#b4506a",
        subColor: "#4b4f7a",
        pill: PAL.marigold,
        pillText: PAL.ink,
      });
    return svgDoc(W, H, defs, body);
  }
  throw new Error(`Unknown hero "${kind}"`);
}
