/**
 * Text boxes for labels in the place page SVG charts, worked out before the browser
 * draws them, so a chart can place its labels clear of each other whatever the
 * platform. Two labels that only just clear on one machine can print over each other
 * on another: the CI runner (Linux) draws the same web font a little wider than a Mac.
 *
 * Heights are the font file's own ascent and descent, which a browser uses for the
 * text box whatever the platform. Widths come from a table of advance widths for the
 * printable ASCII characters, measured from the two web fonts the charts use (Source
 * Serif 4 at weight 600, the only serif weight the site loads, and Source Sans 3 at
 * weight 400) in thousandths of the font size, then scaled up by WIDTH_SAFETY to cover
 * platform differences. Anything outside ASCII counts as a wide letter.
 */

const CHARS = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~";
const SERIF_600 = [228, 314, 423, 544, 538, 949, 739, 206, 384, 384, 458, 548, 307, 335, 307, 364, 547, 547, 547, 547, 547, 547, 547, 547, 547, 547, 307, 307, 548, 548, 548, 430, 867, 712, 668, 663, 744, 634, 610, 725, 809, 387, 394, 726, 616, 930, 757, 742, 637, 742, 707, 560, 650, 757, 706, 1020, 678, 667, 592, 356, 364, 356, 548, 528, 400, 554, 630, 527, 623, 540, 374, 573, 650, 336, 313, 615, 337, 961, 652, 590, 632, 613, 475, 475, 368, 640, 581, 850, 585, 592, 497, 365, 301, 365, 548];
const SANS_400 = [200, 289, 426, 497, 497, 824, 609, 249, 303, 303, 418, 497, 249, 311, 249, 350, 497, 497, 497, 497, 497, 497, 497, 497, 497, 497, 249, 249, 497, 497, 497, 425, 847, 543, 588, 571, 615, 527, 494, 617, 652, 263, 479, 579, 486, 727, 647, 664, 566, 664, 569, 534, 536, 645, 515, 786, 513, 476, 539, 303, 350, 303, 497, 500, 542, 504, 553, 456, 555, 496, 292, 504, 544, 246, 247, 495, 255, 829, 547, 542, 555, 555, 347, 419, 338, 544, 467, 719, 446, 467, 425, 303, 241, 303, 497];
const WIDE = 1000;

export type ChartFont = "serif" | "sans";

/** Ascent and descent in ems: the text box a browser draws, measured at 1.345 to 1.38 em (serif) and 1.49 em (sans). */
export const FONT_BOX: Record<ChartFont, { ascent: number; descent: number }> = {
  serif: { ascent: 1.04, descent: 0.34 },
  sans: { ascent: 1.1, descent: 0.42 }
};

/** Widths are estimated 6% wider than measured on a Mac. */
export const WIDTH_SAFETY = 1.06;

/** The clear space, in viewBox units, kept between two labels. */
export const LABEL_MARGIN = 2;

/** Estimated width of a label in viewBox units, on the wide side. */
export function textWidth(text: string, size: number, opts: { font?: ChartFont; uppercase?: boolean; letterSpacingEm?: number } = {}): number {
  const table = (opts.font ?? "serif") === "serif" ? SERIF_600 : SANS_400;
  const s = opts.uppercase ? text.toUpperCase() : text;
  let units = 0;
  for (const ch of s) {
    const i = CHARS.indexOf(ch);
    units += i < 0 ? WIDE : table[i];
  }
  const spacing = (opts.letterSpacingEm ?? 0) * [...s].length;
  return (units / 1000 + spacing) * size * WIDTH_SAFETY;
}

/** Height of a label's text box in viewBox units. */
export function textHeight(size: number, font: ChartFont = "serif"): number {
  return (FONT_BOX[font].ascent + FONT_BOX[font].descent) * size;
}

/** Top and bottom of the text box of a label drawn with its baseline at y. */
export function textBox(y: number, size: number, font: ChartFont = "serif"): { top: number; bottom: number } {
  return { top: y - FONT_BOX[font].ascent * size, bottom: y + FONT_BOX[font].descent * size };
}

/**
 * The lowest baseline for a label of size b that starts LABEL_MARGIN below a label of
 * size a drawn with its baseline at y.
 */
export function baselineBelow(y: number, a: { size: number; font?: ChartFont }, b: { size: number; font?: ChartFont }): number {
  return textBox(y, a.size, a.font).bottom + LABEL_MARGIN + FONT_BOX[b.font ?? "serif"].ascent * b.size;
}

/**
 * Spread labels in one column so neighbouring baselines are at least gap apart and
 * every baseline lies between min and max, keeping each label as near its target as
 * that allows. Returns the baselines in the order given, or null when they cannot fit.
 */
export function spreadLabels(targets: number[], { gap, min, max }: { gap: number; min: number; max: number }): number[] | null {
  if (targets.length === 0) return [];
  if ((targets.length - 1) * gap > max - min + 1e-9) return null;
  const order = targets.map((y, i) => ({ y: Math.min(Math.max(y, min), max), i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) order[k].y = Math.max(order[k].y, order[k - 1].y + gap);
  // Then from the bottom up: when the column fits, this never takes a label above min.
  order[order.length - 1].y = Math.min(order[order.length - 1].y, max);
  for (let k = order.length - 2; k >= 0; k--) order[k].y = Math.min(order[k].y, order[k + 1].y - gap);
  const out = new Array<number>(targets.length);
  for (const o of order) out[o.i] = o.y;
  return out;
}
