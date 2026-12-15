/**
 * The age pyramid as a PNG for every council and for England and Wales, built with the
 * site so the download on the pyramid page is a plain link that needs no script.
 *
 * The picture is the same SVG string the page draws (renderPyramidSvg), whose fills are
 * already the light scheme values (PYRAMID_INK), set in a frame that adds the measure
 * above it and a credit line and the page's address below it. The chart itself carries
 * the area, the year and the source line with the ONS table and its publication date.
 * Rendered with resvg and the site's own font files, then palette-quantised with sharp,
 * the way the share cards are (src/lib/map/cards.ts).
 */
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { buildAbsoluteUrl, slugifyAreaName } from "./site";
import { FONT_SANS, RESVG_FONT_FILES, SITE_DOMAIN } from "./map/brand";
import { pngWithXmp } from "./png-xmp";
import {
  ENGLAND_AND_WALES,
  PYRAMID_BASE_YEAR,
  PYRAMID_GEOMETRY,
  PYRAMID_HUB_PATH,
  PYRAMID_INK,
  PYRAMID_LATEST_YEAR,
  UK_COUNCIL_CODES,
  UK_PYRAMID_CODES,
  ukCouncilName,
  pyramidCodes,
  pyramidFor,
  pyramidOnsName,
  pyramidPath,
  ukPyramidName,
  ukPyramidPath,
  renderPyramidSvg,
  sourceOf,
  summarise,
  textWidth
} from "./age-pyramid";

const require = createRequire(join(process.cwd(), "package.json"));

/** Frame, in the chart's own units: the chart is 360 wide and sits centred in 400. */
export const PYRAMID_IMAGE_FRAME = {
  width: 400,
  head: 24,
  foot: 40,
  chartX: (400 - PYRAMID_GEOMETRY.width) / 2,
  /** Pixels per unit: 400 units make a 1,200 pixel wide image. */
  scale: 3
} as const;
const F = PYRAMID_IMAGE_FRAME;
export const PYRAMID_IMAGE_WIDTH = F.width * F.scale;
export const PYRAMID_IMAGE_HEIGHT = (F.head + PYRAMID_GEOMETRY.height + F.foot) * F.scale;
/**
 * libvips quantises to 2 to the power of the PNG bit depth: this was 64, which sharp 0.34
 * wrote as 16 colours and sharp 0.35 writes as up to 256. 256 states what is written; see
 * CARD_PALETTE_COLOURS in src/lib/map/cards.ts.
 */
export const PYRAMID_IMAGE_PALETTE = 256;

/** The measure, above the chart; the chart's own heading then gives the area and the year. */
export const PYRAMID_IMAGE_MEASURE = "Population pyramid: residents by single year of age and sex";
export const PYRAMID_IMAGE_CREDIT = "Chart: UK Demographics";

/** Every area with a pyramid image: England and Wales first, then each council, then the UK layer areas, then the Scottish and Northern Irish councils. */
export function pyramidImageCodes(): string[] {
  return [ENGLAND_AND_WALES, ...pyramidCodes(), ...UK_PYRAMID_CODES, ...UK_COUNCIL_CODES];
}

const slugFor = (code: string) =>
  code === ENGLAND_AND_WALES ? "england-and-wales" : slugifyAreaName(ukPyramidName(code) ?? ukCouncilName(code) ?? pyramidOnsName(code)!);

export const pyramidImageFile = (code: string) => `${slugFor(code)}-population-pyramid-${PYRAMID_LATEST_YEAR}.png`;
export const pyramidImagePath = (code: string) => `/media/pyramids/${pyramidImageFile(code)}`;
/** The page the image belongs to, whose address is printed on it. */
export const pyramidImagePage = (code: string) =>
  code === ENGLAND_AND_WALES ? PYRAMID_HUB_PATH : ukPyramidName(code) ? ukPyramidPath(code) : pyramidPath(ukCouncilName(code) ?? pyramidOnsName(code)!);

/** Alt text and caption for the image sitemap, read from the same figures the chart draws. */
export function pyramidImageText(code: string): { title: string; caption: string } {
  const p = pyramidFor(code)!;
  const now = summarise(p, PYRAMID_LATEST_YEAR);
  const count = (n: number) => n.toLocaleString("en-GB");
  return {
    title: `${p.name} population pyramid, mid-${PYRAMID_LATEST_YEAR}`,
    caption: `Population of ${p.prose ?? p.name} by single year of age and sex at mid-${PYRAMID_LATEST_YEAR}, males on the left and females on the right, with mid-${PYRAMID_BASE_YEAR} as an outline. ${count(now.population)} residents, median age ${now.medianAge.toFixed(1)}. Source: ${sourceOf(p).line}.`
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Font size for a line that must fit the frame: `max`, stepped down until it fits. */
function fitted(text: string, max: number): number {
  const room = F.width - 2 * (F.chartX + 8);
  return textWidth(text, max) <= room ? max : Math.floor((room / (text.length * 0.56)) * 10) / 10;
}

/** The framed SVG the PNG is rendered from. */
export function pyramidImageSvg(code: string): string {
  const p = pyramidFor(code);
  if (!p) throw new Error(`${code}: no pyramid`);
  const chart = renderPyramidSvg(p, { year: PYRAMID_LATEST_YEAR, compareYear: PYRAMID_BASE_YEAR });
  const placed = chart.replace(/^<svg /, `<svg x="${F.chartX}" y="${F.head}" width="${PYRAMID_GEOMETRY.width}" height="${PYRAMID_GEOMETRY.height}" `);
  if (placed === chart) throw new Error(`${code}: chart SVG has an unexpected opening tag`);
  const h = F.head + PYRAMID_GEOMETRY.height + F.foot;
  const left = F.chartX + 8;
  const footTop = F.head + PYRAMID_GEOMETRY.height;
  const url = buildAbsoluteUrl(pyramidImagePage(code)).replace(/^https:\/\//, "");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${F.width} ${h}" width="${F.width}" height="${h}" font-family="'${FONT_SANS}', sans-serif">`,
    `<rect width="${F.width}" height="${h}" fill="${PYRAMID_INK.ground}"/>`,
    `<text x="${left}" y="16" font-size="${fitted(PYRAMID_IMAGE_MEASURE, 10.5)}" font-weight="600" fill="${PYRAMID_INK.muted}">${esc(PYRAMID_IMAGE_MEASURE)}</text>`,
    placed,
    `<line x1="${left}" x2="${F.width - left}" y1="${footTop + 8}" y2="${footTop + 8}" stroke="${PYRAMID_INK.grid}" stroke-width="0.8"/>`,
    `<text x="${left}" y="${footTop + 21}" font-size="9.5" font-weight="600" fill="${PYRAMID_INK.text}">${esc(PYRAMID_IMAGE_CREDIT)}</text>`,
    `<text x="${left}" y="${footTop + 33}" font-size="${fitted(url, 9.5)}" fill="${PYRAMID_INK.muted}">${esc(url)}</text>`,
    `</svg>`
  ].join("");
}

/** Rights metadata carried in the file: the site as creator and credit, never a person. */
export function pyramidImageXmp(code: string): string {
  const { title } = pyramidImageText(code);
  const rights = `© ${SITE_DOMAIN}. Contains ONS data, Crown copyright, used under the Open Government Licence v3.0. Source: ${sourceOf(pyramidFor(code)!).line}.`;
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">` +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:creator><rdf:Seq><rdf:li>${SITE_DOMAIN}</rdf:li></rdf:Seq></dc:creator>` +
    `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${esc(rights)}</rdf:li></rdf:Alt></dc:rights>` +
    `<photoshop:Credit>${SITE_DOMAIN}</photoshop:Credit>` +
    `</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}

type ResvgModule = { renderAsync: (svg: string, opts: object) => Promise<{ asPng(): Uint8Array }> };
type SharpModule = (input: Buffer) => { png(o: object): { toBuffer(): Promise<Buffer> } };
let resvg: ResvgModule | null = null;
let sharp: SharpModule | null = null;

/** One image file. */
export async function buildPyramidImage(code: string): Promise<Buffer> {
  resvg ??= require("@resvg/resvg-js") as ResvgModule;
  sharp ??= require("sharp") as SharpModule;
  const rendered = await resvg.renderAsync(pyramidImageSvg(code), {
    fitTo: { mode: "width", value: PYRAMID_IMAGE_WIDTH },
    font: { fontFiles: RESVG_FONT_FILES, loadSystemFonts: false, defaultFontFamily: FONT_SANS }
  });
  const png = await sharp(Buffer.from(rendered.asPng()))
    .png({ palette: true, colours: PYRAMID_IMAGE_PALETTE, dither: 0, compressionLevel: 9, effort: 7 })
    .toBuffer();
  return pngWithXmp(png, pyramidImageXmp(code));
}

const pool = new Map<string, Promise<Buffer>>();

/**
 * Start every image on a pool the size of the machine. Astro asks for one file at a
 * time, which would leave the other cores idle; resvg and sharp both run off the main thread.
 */
export function prebuildPyramidImages(codes = pyramidImageCodes(), concurrency = Math.max(2, availableParallelism())): void {
  const settle = new Map<string, { resolve: (b: Buffer) => void; reject: (e: unknown) => void }>();
  for (const code of codes) {
    if (pool.has(code)) continue;
    const p = new Promise<Buffer>((resolve, reject) => settle.set(code, { resolve, reject }));
    p.catch(() => {});
    pool.set(code, p);
  }
  const queue = [...settle.keys()];
  const worker = async () => {
    for (let code = queue.shift(); code; code = queue.shift()) {
      const s = settle.get(code)!;
      try { s.resolve(await buildPyramidImage(code)); } catch (e) { s.reject(e); }
    }
  };
  for (let i = 0; i < concurrency; i++) void worker();
}

/** One image: from the pool when it was started, otherwise built now. */
export function pyramidImageBytes(code: string): Promise<Buffer> {
  return pool.get(code) ?? buildPyramidImage(code);
}
