/**
 * Share cards for place pages (maps plan Stage 3), built in the BUILD_OG=1 pass.
 *
 * For every place:
 *   population-<year>-og.png                   the page's Open Graph image (decision P2:
 *                                              population change, never ethnicity)
 *   population-<year>-portrait.png             download, 1080 by 1350
 *   white-british-share-<year>-portrait.png    download, 1080 by 1350
 *   and a WebP of each portrait, 720 wide, shown on the page beside its download link.
 *
 * Where the cards surface is on (src/lib/map/projection-surfaces.ts, R851), also a White
 * British share portrait for each projected year (2031 and 2041), PNG and WebP, for a
 * council whose projected figure the map shows (status ok). Each says it is a projection,
 * names the model version and states the year (the QA gate in render.ts).
 *
 * PNGs are palette-quantised (issue I7). Every card goes through renderChecked, so the
 * QA gates (contrast, dashes, ranking and loaded words, branding, plates) run on each
 * one, and a card whose focus council has no plate fails the build (I6).
 */
import { CARD_LICENCE_URL, CARD_USAGE_TERMS } from "./card-licence";
import { pngWithXmp } from "../png-xmp";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { slugifyAreaName } from "../site";
import { FONT_SANS, RESVG_FONT_FILES } from "./brand";
import { BOUNDARY_CREDIT, areaName, focusFrame } from "./geo";
import { getIndicator, latestYear, PROJECTED_YEARS, projectionSource, projectionStatus, type IndicatorId } from "./indicators";
import { projectionsOn } from "./projection-surfaces";
import { renderChecked, type DrawnValue } from "./render";
import type { TemplateKey } from "./templates";

const require = createRequire(join(process.cwd(), "package.json"));

/**
 * Palette size for the PNGs. libvips quantises to 2 to the power of the PNG bit depth, so
 * only 2, 4, 16 and 256 are real sizes. This said 128 until December 2026: sharp 0.34
 * rounded the depth down and wrote 16 colours, which merged neighbouring map classes and
 * set the ground one step off #0f1317; sharp 0.35.4 rounds it up ("Round palette bit
 * depth up for png and gif colours") and writes up to 256. 256 states what is written.
 */
export const CARD_PALETTE_COLOURS = 256;
export const CARD_WEBP_WIDTH = 720;
export const CARD_WEBP_QUALITY = 80;

const FILE_STEM: Record<IndicatorId, string> = {
  population_change: "population",
  white_british_share: "white-british-share"
};

export type CardFormat = "png" | "webp";

export interface CardSpec {
  indicator: IndicatorId;
  template: Extract<TemplateKey, "og" | "portrait">;
  year: number;
  format: CardFormat;
  /** File name without the extension, e.g. "population-2025-portrait". */
  name: string;
  width: number;
  height: number;
}

const SIZE: Record<"og" | "portrait", [number, number]> = { og: [1200, 630], portrait: [1080, 1350] };

/** True for a card of a projected year. */
export const isProjectedCard = (spec: Pick<CardSpec, "year">): boolean => PROJECTED_YEARS.includes(spec.year);

/**
 * The cards built for a place, in a fixed order: the OG image first, then the observed
 * portraits, then any projected portraits. Given a council, projected cards whose figure
 * the map would not show (status other than ok) are left out.
 */
export function placeCardSpecs(code?: string): CardSpec[] {
  const out: CardSpec[] = [];
  const add = (indicator: IndicatorId, template: "og" | "portrait", format: CardFormat, at?: number) => {
    const year = at ?? latestYear(getIndicator(indicator, { projections: false }));
    const [w, h] = SIZE[template];
    const width = format === "webp" ? CARD_WEBP_WIDTH : w;
    out.push({ indicator, template, year, format, name: `${FILE_STEM[indicator]}-${year}-${template}`, width, height: Math.round((h * width) / w) });
  };
  add("population_change", "og", "png");
  add("population_change", "portrait", "png");
  add("population_change", "portrait", "webp");
  add("white_british_share", "portrait", "png");
  add("white_british_share", "portrait", "webp");
  if (projectionsOn("cards")) {
    for (const y of PROJECTED_YEARS) {
      if (code && projectionStatus(code, y) !== "ok") continue;
      add("white_british_share", "portrait", "png", y);
      add("white_british_share", "portrait", "webp", y);
    }
  }
  return out;
}

export const placeSlug = (code: string) => slugifyAreaName(areaName(code));

export const cardPath = (code: string, spec: Pick<CardSpec, "name" | "format">) =>
  `/media/places/${placeSlug(code)}/${spec.name}.${spec.format}`;

/** The Open Graph card for a place page. */
export function placeOgCard(code: string): { path: string; spec: CardSpec } {
  const spec = placeCardSpecs()[0];
  return { path: cardPath(code, spec), spec };
}

export interface CardRender {
  svg: string;
  alt: string;
  /** The focus council's value as drawn on the card. */
  focus: DrawnValue;
  drawn: DrawnValue[];
}

/**
 * Render one card's SVG through every QA gate, and insist the focus plate is drawn (I6).
 * Without a year, the latest observed year; a projected year only where the cards surface is on.
 */
export function renderCard(code: string, indicator: IndicatorId, template: "og" | "portrait", year?: number): CardRender {
  const projected = year != null && PROJECTED_YEARS.includes(year);
  if (projected && !projectionsOn("cards")) throw new Error(`${indicator}/${code}: projected cards are off (projection-surfaces.ts)`);
  const ind = getIndicator(indicator, { projections: projected });
  const res = renderChecked(focusFrame(code), ind, template, year ?? latestYear(ind));
  const focus = res.drawn.find((d) => d.code === code);
  if (!focus || !focus.labelled) throw new Error(`${indicator}/${code}/${template}: the focus council has no plate`);
  return { svg: res.svg, alt: res.alt, focus, drawn: res.drawn };
}

// ---------- Raster: resvg on the libuv pool, then sharp ----------

type ResvgModule = { renderAsync: (svg: string, opts: object) => Promise<{ asPng(): Uint8Array }> };
type SharpModule = (input: Buffer) => {
  png(o: object): { toBuffer(): Promise<Buffer> };
  withXmp(xmp: string): {
    resize(w: number): { webp(o: object): { toBuffer(): Promise<Buffer> } };
  };
};
let resvg: ResvgModule | null = null;
let sharp: SharpModule | null = null;

const rasters = new Map<string, Promise<Buffer>>();

/** Full-size PNG of a card, straight from resvg; cached so a portrait's PNG and WebP share it. */
function raster(code: string, indicator: IndicatorId, template: "og" | "portrait", year: number): Promise<Buffer> {
  const key = `${code}/${indicator}/${template}/${year}`;
  let hit = rasters.get(key);
  if (!hit) {
    resvg ??= require("@resvg/resvg-js") as ResvgModule;
    const { svg } = renderCard(code, indicator, template, year);
    hit = resvg
      .renderAsync(svg, { fitTo: { mode: "width", value: SIZE[template][0] }, font: { fontFiles: RESVG_FONT_FILES, loadSystemFonts: false, defaultFontFamily: FONT_SANS } })
      .then((r) => Buffer.from(r.asPng()));
    rasters.set(key, hit);
  }
  return hit;
}

const xmlEsc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Rights metadata embedded in every card (IPTC Core in XMP), so a reposted download still
 * credits its source: creator and credit are the site, never a person. The card reuse
 * terms travel with the file. No digital source type is claimed.
 */
export function cardXmp(code: string, spec: CardSpec): string {
  const year = new Date().getFullYear();
  const rights = `© ukdemographics.co.uk ${year}. Contains ONS data, Crown copyright, used under the Open Government Licence v3.0. ${BOUNDARY_CREDIT}`;
  const when = isProjectedCard(spec) ? `${spec.year} projection, UK Demographics model ${projectionSource().version}` : String(spec.year);
  const title = `${getIndicator(spec.indicator, { projections: false }).title}, ${areaName(code)}, ${when}`;
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/">` +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(title)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:creator><rdf:Seq><rdf:li>ukdemographics.co.uk</rdf:li></rdf:Seq></dc:creator>` +
    `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(rights)}</rdf:li></rdf:Alt></dc:rights>` +
    `<photoshop:Credit>ukdemographics.co.uk</photoshop:Credit>` +
    `<xmpRights:WebStatement>${CARD_LICENCE_URL}</xmpRights:WebStatement>` +
    `<xmpRights:UsageTerms><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(CARD_USAGE_TERMS)}</rdf:li></rdf:Alt></xmpRights:UsageTerms>` +
    `</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
}

/** Encode one card file. */
export async function buildCard(code: string, spec: CardSpec): Promise<Buffer> {
  sharp ??= require("sharp") as SharpModule;
  const raw = await raster(code, spec.indicator, spec.template, spec.year);
  // Both files for a raster are built one after the other, so drop it once its WebP is out.
  if (spec.format === "webp" || spec.template === "og") rasters.delete(`${code}/${spec.indicator}/${spec.template}/${spec.year}`);
  const xmp = cardXmp(code, spec);
  return spec.format === "png"
    ? pngWithXmp(await sharp(raw).png({ palette: true, colours: CARD_PALETTE_COLOURS, dither: 0, compressionLevel: 9, effort: 7 }).toBuffer(), xmp)
    : sharp(raw).withXmp(xmp).resize(CARD_WEBP_WIDTH).webp({ quality: CARD_WEBP_QUALITY, effort: 4 }).toBuffer();
}

// ---------- The build pass: every place's cards, built ahead on a pool ----------

const prebuilt = new Map<string, Promise<Buffer>>();
const fileKey = (code: string, spec: CardSpec) => `${code}/${spec.name}.${spec.format}`;

/**
 * Start building every card for these places, in this order, a few places at a time.
 * Astro asks for one file at a time; on its own that left the runner's other cores idle
 * and the card pass took two to four minutes. The raster runs on the libuv pool and sharp
 * on its own threads, so a pool the size of the machine keeps them busy.
 */
export function prebuildPlaceCards(codes: string[], concurrency = Math.max(2, availableParallelism())): void {
  const settle = new Map<string, { resolve: (b: Buffer) => void; reject: (e: unknown) => void }>();
  for (const code of codes) for (const spec of placeCardSpecs(code)) {
    const key = fileKey(code, spec);
    if (prebuilt.has(key)) continue;
    const p = new Promise<Buffer>((resolve, reject) => settle.set(key, { resolve, reject }));
    p.catch(() => {}); // awaited later by the endpoint; mark it handled now
    prebuilt.set(key, p);
  }
  const queue = codes.filter((c) => placeCardSpecs(c).some((sp) => settle.has(fileKey(c, sp))));
  const worker = async () => {
    for (let code = queue.shift(); code; code = queue.shift()) {
      for (const spec of placeCardSpecs(code)) {
        const s = settle.get(fileKey(code, spec));
        if (!s) continue;
        try { s.resolve(await buildCard(code, spec)); } catch (e) { s.reject(e); }
      }
    }
  };
  for (let i = 0; i < concurrency; i++) void worker();
}

/** One card file: from the pool when it was started, otherwise built now. */
export function cardFile(code: string, spec: CardSpec): Promise<Buffer> {
  return prebuilt.get(fileKey(code, spec)) ?? buildCard(code, spec);
}
