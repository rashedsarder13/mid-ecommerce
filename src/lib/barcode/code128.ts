// Code 128 barcodes (ISO/IEC 15417), dependency-free and isomorphic: the server renders label SVGs for the API
// and the admin label designer renders previews with the same code. Code sets B (printable ASCII) and C (digit
// pairs) are mixed automatically so digit-heavy SKUs print shorter. Every SKU the shop accepts is encodable.

/** Bar/space widths of symbol values 0..106 (106 = stop, which has a final 2-module bar). */
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_B = 104;
const START_C = 105;
const CODE_B = 100; // switch to set B (from C)
const CODE_C = 99; // switch to set C (from B)
const STOP = 106;

const isDigit = (c: string) => c >= "0" && c <= "9";

function digitRun(text: string, from: number): number {
  let n = 0;
  while (from + n < text.length && isDigit(text[from + n])) n++;
  return n;
}

/** True when every character can be encoded (printable ASCII, space to tilde). */
export function canEncodeCode128(text: string): boolean {
  return text.length > 0 && text.length <= 80 && /^[\x20-\x7e]+$/.test(text);
}

/** Symbol values including start, checksum and stop. */
export function code128Values(text: string): number[] {
  if (!canEncodeCode128(text)) throw new Error("Code 128 needs 1 to 80 printable ASCII characters.");
  const values: number[] = [];
  let set: "B" | "C";
  let i = 0;

  const leading = digitRun(text, 0);
  if (leading >= 4 || (leading === text.length && leading >= 2 && leading % 2 === 0)) {
    set = "C";
    values.push(START_C);
  } else {
    set = "B";
    values.push(START_B);
  }

  while (i < text.length) {
    const run = digitRun(text, i);
    if (set === "C") {
      if (run >= 2) {
        values.push(Number(text.slice(i, i + 2)));
        i += 2;
        continue;
      }
      set = "B";
      values.push(CODE_B);
      continue;
    }
    // Set B: a long enough digit run is cheaper in C (each pair saves a symbol).
    const toEnd = i + run === text.length;
    if (run >= 6 || (run >= 4 && toEnd)) {
      if (run % 2 === 1) {
        values.push(text.charCodeAt(i) - 32); // odd run: one digit in B first
        i++;
      }
      set = "C";
      values.push(CODE_C);
      continue;
    }
    values.push(text.charCodeAt(i) - 32);
    i++;
  }

  let checksum = values[0];
  for (let k = 1; k < values.length; k++) checksum += values[k] * k;
  values.push(checksum % 103, STOP);
  return values;
}

/** The barcode as modules: "1" = bar, "0" = space (no quiet zones). */
export function code128Modules(text: string): string {
  let out = "";
  for (const value of code128Values(text)) {
    const widths = PATTERNS[value];
    for (let k = 0; k < widths.length; k++) out += (k % 2 === 0 ? "1" : "0").repeat(Number(widths[k]));
  }
  return out;
}

export type BarcodeSvgOptions = {
  /** Bar height in modules (default 40). */
  height?: number;
  /** Quiet zone each side, in modules (Code 128 needs at least 10; default 10). */
  quietZone?: number;
  /** Print the text under the bars (default true). */
  showText?: boolean;
  /** Text size in modules (default 9). */
  fontSize?: number;
  /** Bar colour (default black). */
  color?: string;
  /**
   * Fill the parent box (width and height 100%, axes scaled independently). Every module still gets the same
   * width, so the barcode stays valid; use it to fit a label exactly. Implies no text.
   */
  stretch?: boolean;
};

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/**
 * A self-contained SVG. Its coordinate system is in modules (viewBox), so it scales to any print size; give the
 * element a width and keep `preserveAspectRatio="none"` off so bars stay proportional.
 */
export function code128Svg(text: string, options: BarcodeSvgOptions = {}): string {
  const modules = code128Modules(text);
  const height = options.height ?? 40;
  const quiet = options.quietZone ?? 10;
  const showText = !options.stretch && (options.showText ?? true);
  const fontSize = options.fontSize ?? 9;
  const color = options.color ?? "#000";
  const width = modules.length + quiet * 2;
  const totalHeight = height + (showText ? fontSize + 2 : 0);

  let path = "";
  for (let x = 0; x < modules.length; ) {
    if (modules[x] === "1") {
      let w = 1;
      while (modules[x + w] === "1") w++;
      path += `M${x + quiet} 0h${w}v${height}h-${w}z`;
      x += w;
    } else x++;
  }
  const label = showText
    ? `<text x="${width / 2}" y="${height + fontSize}" text-anchor="middle" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="${fontSize}" fill="${color}">${escapeXml(text)}</text>`
    : "";
  const fit = options.stretch ? ` width="100%" height="100%" preserveAspectRatio="none"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}"${fit} shape-rendering="crispEdges" role="img" aria-label="Barcode ${escapeXml(text)}"><path d="${path}" fill="${color}"/>${label}</svg>`;
}
