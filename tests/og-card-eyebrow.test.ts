/**
 * The letter-spaced eyebrow on the Open Graph cards keeps a clear gap between words.
 *
 * Satori 0.33.0 moved to HarfBuzz shaping and, until 0.49.1 ("Add letterSpacing after
 * every character like browsers", #884), added no letter-spacing after a space. At 14 px
 * and 0.1em the gap between words then fell to about the gap between letters, and
 * "UK-PASSPORT VS" read as "UK-PASSPORTVS" on every card. This draws eyebrows the cards
 * carry, in the cards' own style and fonts, and measures the empty columns between inked
 * ones: every space must leave a gap at least 5 px wide, and wider than any gap inside a
 * word. On satori 0.26.0 and 0.64.3 the gaps at spaces are 5 to 8 px and inside words
 * at most 4 px; on 0.33.5 the narrowest gap at a space was no wider than a gap inside a
 * word.
 *
 * Overflow past the card's margin is checked on every built card by
 * scripts/check/og-card-text.mjs.
 */
import { describe, expect, it } from "vitest";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { COLORS, FONT_SANS, OG_EYEBROW_STYLE, loadSatoriFont } from "../src/lib/map/brand";

const WIDTH = 1200;
const HEIGHT = 40;

// Three eyebrows from the cards: a finding with a hyphen, a slash and a bracket, the
// constituency label most cards carry, and the one that read worst on satori 0.33.5.
const LABELS = [
  "Employment rate gap, UK-passport vs Middle East/Asian-passport (Burnley)",
  "Labour vote share, 2024 general election",
  "Pupils with an EHC plan, England, 2020/21 to 2025/26"
];

async function gapsAtSpaces(label: string) {
  const svg = await satori(
    {
      type: "div",
      props: {
        style: { display: "flex", width: `${WIDTH}px`, height: `${HEIGHT}px`, padding: "10px", background: COLORS.bg, fontFamily: FONT_SANS },
        children: [{ type: "div", props: { style: { ...OG_EYEBROW_STYLE }, children: label } }]
      }
    },
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [{ name: FONT_SANS, data: loadSatoriFont("SourceSans3-Regular.woff"), weight: 400, style: "normal" }]
    }
  );
  const image = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } }).render();
  const { pixels, width, height } = image;
  const bg = [0x0f, 0x13, 0x17];
  const inked: boolean[] = [];
  for (let x = 0; x < width; x += 1) {
    let any = false;
    for (let y = 0; y < height && !any; y += 1) {
      const p = (y * width + x) * 4;
      any = Math.max(Math.abs(pixels[p] - bg[0]), Math.abs(pixels[p + 1] - bg[1]), Math.abs(pixels[p + 2] - bg[2])) > 40;
    }
    inked.push(any);
  }
  const first = inked.indexOf(true);
  const last = inked.lastIndexOf(true);
  const runs: number[] = [];
  let run = 0;
  for (let x = first; x <= last; x += 1) {
    if (inked[x]) {
      if (run) runs.push(run);
      run = 0;
    } else run += 1;
  }
  const spaces = (label.match(/ /g) ?? []).length;
  const sorted = [...runs].sort((a, b) => b - a);
  return { spaces, wordGaps: sorted.slice(0, spaces), letterGaps: sorted.slice(spaces) };
}

describe("Open Graph card eyebrow", () => {
  for (const label of LABELS) {
    it(`keeps the words apart in "${label}"`, async () => {
      const { spaces, wordGaps, letterGaps } = await gapsAtSpaces(label);
      expect(wordGaps).toHaveLength(spaces);
      expect(Math.min(...wordGaps)).toBeGreaterThanOrEqual(5);
      expect(Math.min(...wordGaps)).toBeGreaterThan(Math.max(...letterGaps));
    });
  }
});
