import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
  ENGLAND_AND_WALES,
  PYRAMID_GEOMETRY,
  PYRAMID_INK,
  PYRAMID_LATEST_YEAR,
  PYRAMID_PUBLISHED_DAY,
  PYRAMID_SOURCE,
  pyramidCodes,
  pyramidFor,
  pyramidOnsName,
  pyramidPath,
  renderPyramidSvg,
  PYRAMID_BASE_YEAR,
  UK_PYRAMID_CODES,
  sourceOf,
  UK_COUNCIL_CODES,
} from "../src/lib/age-pyramid";
import {
  PYRAMID_IMAGE_CREDIT,
  PYRAMID_IMAGE_FRAME,
  PYRAMID_IMAGE_HEIGHT,
  PYRAMID_IMAGE_MEASURE,
  PYRAMID_IMAGE_WIDTH,
  buildPyramidImage,
  pyramidImageCodes,
  pyramidImagePage,
  pyramidImagePath,
  pyramidImageSvg,
  pyramidImageText,
  pyramidImageXmp
} from "../src/lib/pyramid-image";
import { GET as sitemapImages } from "../src/pages/sitemap-images.xml";
import { pngXmpPackets } from "../src/lib/png-xmp";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const DASHES = /[‒–—―−]| - |&mdash;|&ndash;|&#821[12];/;
const textOf = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const codeByName = (name: string) => pyramidCodes().find((c) => pyramidOnsName(c) === name)!;

// The three images design-check also looks at: a large city, a small district, a long name.
const SAMPLES = ["Birmingham", "Isles of Scilly", "Bournemouth, Christchurch and Poole"].map(codeByName);

describe("pyramid images", () => {
  it("one image for England and Wales and every council, each with its own file and page", () => {
    const codes = pyramidImageCodes();
    expect(codes).toEqual([ENGLAND_AND_WALES, ...pyramidCodes(), ...UK_PYRAMID_CODES, ...UK_COUNCIL_CODES]);
    expect(new Set(codes.map(pyramidImagePath)).size).toBe(codes.length);
    for (const code of pyramidCodes()) {
      expect(pyramidImagePage(code)).toBe(pyramidPath(pyramidOnsName(code)!));
      expect(pyramidImagePath(code)).toMatch(new RegExp(`^/media/pyramids/[a-z0-9-]+-population-pyramid-${PYRAMID_LATEST_YEAR}\\.png$`));
    }
  });

  it("the image sitemap lists every pyramid page with its image, title and caption", async () => {
    const xml = await (await sitemapImages({} as never)).text();
    for (const code of pyramidImageCodes()) {
      const page = `https://ukdemographics.co.uk${pyramidImagePage(code)}`;
      const block = xml.split("<url>").find((b) => b.includes(`<loc>${page}</loc>`));
      expect(block, code).toBeDefined();
      expect(block).toContain(`<image:loc>https://ukdemographics.co.uk${pyramidImagePath(code)}</image:loc>`);
      const { title, caption } = pyramidImageText(code);
      expect(block).toContain(`<image:title>${title.replace(/&/g, "&amp;")}</image:title>`);
      expect(caption).toContain(`mid-${PYRAMID_LATEST_YEAR}`);
      expect(caption).toContain(sourceOf(pyramidFor(code)!).table);
    }
    // No ethnicity image is listed (maps plan decision P2).
    expect(xml).not.toMatch(/white-british|ethnic/i);
  });

  it("the colours are the light values of the site's own tokens", () => {
    const css = readFileSync("src/styles/global.css", "utf8");
    const light = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
    const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(light)?.[1].toLowerCase();
    expect(PYRAMID_INK).toEqual({
      ground: token("bg"),
      males: token("series-1"),
      females: token("series-2"),
      text: token("text"),
      muted: token("text-muted"),
      grid: token("border")
    });
  });

  it("every fill and stroke in the image is a fixed colour, never a stylesheet variable", () => {
    // The browser download drew the page's SVG with none of the page's CSS. The image is
    // rendered the same way, so a mark that took its colour from a class would come out black.
    for (const code of SAMPLES) {
      const svg = pyramidImageSvg(code);
      expect(svg).not.toContain("var(");
      for (const m of svg.matchAll(/\s(fill|stroke)="([^"]*)"/g)) expect(m[2], `${m[1]} in ${code}`).toMatch(/^(#[0-9a-f]{6}|none)$/);
      const filled = [...svg.matchAll(/<(rect|text|path)\b[^>]*>/g)].filter((m) => !/\sfill="/.test(m[0]) && !/fill="none"/.test(m[0]));
      expect(filled.map((m) => m[0]), code).toEqual([]);
    }
  });

  it("states the measure, the area, the year, the source edition, the credit and the page address, with no dashes", () => {
    for (const code of pyramidImageCodes()) {
      const p = pyramidFor(code)!;
      const lines = textOf(pyramidImageSvg(code)).map((t) => t.replace(/&amp;/g, "&"));
      const all = lines.join("\n");
      expect(lines[0]).toBe(PYRAMID_IMAGE_MEASURE);
      expect(all).toContain(`${p.name}, mid-${PYRAMID_LATEST_YEAR}`);
      expect(all).toContain(`Outline: mid-${PYRAMID_BASE_YEAR}`);
      expect(all).toContain(`table ${sourceOf(p).table}, published ${sourceOf(p).publishedDay}.`);
      expect(all).toContain(PYRAMID_IMAGE_CREDIT);
      expect(lines.at(-1)).toBe(`ukdemographics.co.uk${pyramidImagePage(code)}`);
      expect(DASHES.test(all), code).toBe(false);
      const { title, caption } = pyramidImageText(code);
      expect(DASHES.test(`${title} ${caption}`), code).toBe(false);
    }
  });

  it("is the chart the page draws, placed in the frame", () => {
    const code = SAMPLES[0];
    const chart = renderPyramidSvg(pyramidFor(code)!, { year: PYRAMID_LATEST_YEAR, compareYear: PYRAMID_BASE_YEAR });
    expect(pyramidImageSvg(code)).toContain(chart.slice(chart.indexOf("<title")));
  });

  it("credits the site, never a person", () => {
    const xmp = pyramidImageXmp(SAMPLES[0]);
    expect(xmp).toContain("<photoshop:Credit>ukdemographics.co.uk</photoshop:Credit>");
    expect(xmp).not.toMatch(/Pickup|Tom\b/);
    expect(pyramidImageSvg(SAMPLES[0])).not.toMatch(/Pickup|Tom\b/);
  });

  it("carries its credit as one uncompressed XMP packet in an iTXt chunk", async () => {
    const packets = pngXmpPackets(await buildPyramidImage(SAMPLES[0]));
    expect(packets.map((p) => p.type)).toEqual(["iTXt"]);
    expect(packets[0].xmp).toBe(pyramidImageXmp(SAMPLES[0]));
  });

  it("renders at the stated size, with both sexes' bars drawn in their own colours", async () => {
    const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const near = (px: number[], c: number[]) => px.every((v, k) => Math.abs(v - c[k]) <= 6);
    const s = PYRAMID_IMAGE_FRAME.scale;
    const G = PYRAMID_GEOMETRY;
    const centre = (PYRAMID_IMAGE_FRAME.chartX + G.centre) * s;
    const top = (PYRAMID_IMAGE_FRAME.head + G.top) * s;
    const bottom = top + (G.rowHeight * 91 + G.openGap) * s;
    for (const code of SAMPLES) {
      const png = await buildPyramidImage(code);
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([PYRAMID_IMAGE_WIDTH, PYRAMID_IMAGE_HEIGHT]);
      const at = (x: number, y: number) => { const i = (y * info.width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
      let males = 0, females = 0, area = 0, crossed = 0;
      for (let y = Math.round(top); y < bottom; y++) {
        for (let x = Math.round(centre - G.side * s - G.gutter * s / 2); x < centre + G.side * s + G.gutter * s / 2; x++) {
          area++;
          const px = at(x, y);
          if (x < centre && near(px, hex(PYRAMID_INK.males))) males++;
          if (x > centre && near(px, hex(PYRAMID_INK.females))) females++;
          if (x > centre && near(px, hex(PYRAMID_INK.males))) crossed++;
        }
      }
      // Bars fill a good part of the plot on each side, and the ground is white, not transparent or dark.
      expect(crossed, `${code}: male colour on the female side`).toBe(0);
      expect(males / area, code).toBeGreaterThan(0.1);
      expect(females / area, code).toBeGreaterThan(0.1);
      expect(at(2, 2)).toEqual(hex(PYRAMID_INK.ground));
      expect(png.length, code).toBeLessThan(60_000);
    }
  }, 30_000);
});
