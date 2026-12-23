/**
 * The share image of each population pyramid page: a 1200 by 630 card, drawn by
 * src/pages/og/[...slug].png.ts on the standard card layout. The downloadable pyramid
 * (pyramid-image.ts) is 1,200 wide but taller than it is wide, so it would be cropped
 * in a link preview. Observed estimates only: the figures are those of the latest
 * mid-year estimate the page draws.
 */
import {
  ENGLAND_AND_WALES,
  OPEN_AGE,
  PYRAMID_LATEST_YEAR,
  pyramidFor,
  sourceShortOf,
  summarise,
  yearIndex
} from "./age-pyramid";
import { COLORS, MARK_SHADE } from "./map/brand";
import { pyramidImageCodes, pyramidImagePage } from "./pyramid-image";

/** Every area with a pyramid page of its own. England and Wales is drawn on the hub, which keeps the default card. */
export const pyramidCardCodes = (): string[] => pyramidImageCodes().filter((code) => code !== ENGLAND_AND_WALES);

/** The route parameter under /og/: "pyramids/<area slug>". */
export const pyramidCardParam = (code: string) => `pyramids/${pyramidImagePage(code).split("/")[2]}`;
export const pyramidCardPath = (code: string) => `/og/${pyramidCardParam(code)}.png`;

export function pyramidCardText(code: string): { title: string; stat: string; statLabel: string; source: string; alt: string } {
  const p = pyramidFor(code)!;
  const residents = summarise(p, PYRAMID_LATEST_YEAR).population.toLocaleString("en-GB");
  const title = `${p.name} population pyramid`;
  return {
    title,
    stat: residents,
    statLabel: `Residents, mid-${PYRAMID_LATEST_YEAR} estimate`,
    source: `Source: ONS mid-year population estimates, ${sourceShortOf(p)}.`,
    alt: `${title}: ${residents} residents at mid-${PYRAMID_LATEST_YEAR}, by single year of age and sex, ONS estimate.`
  };
}

export const PYRAMID_CARD_CHART = { width: 360, height: 364 } as const;

/** Bars only, one row a year of age (the oldest row is 90 and over), males left, females right, on one scale. */
export function pyramidCardChartSvg(code: string): string {
  const p = pyramidFor(code)!;
  const i = yearIndex(p, PYRAMID_LATEST_YEAR);
  const { width, height } = PYRAMID_CARD_CHART;
  const rows = OPEN_AGE + 1;
  const row = height / rows;
  const mid = width / 2;
  const max = Math.max(...p.M[i], ...p.F[i]);
  const half = mid - 1;
  const bars = Array.from({ length: rows }, (_, age) => {
    const y = +((OPEN_AGE - age) * row).toFixed(2);
    const h = +(row * 0.8).toFixed(2);
    const m = +((p.M[i][age] / max) * half).toFixed(2);
    const f = +((p.F[i][age] / max) * half).toFixed(2);
    return `<rect x="${+(mid - 1 - m).toFixed(2)}" y="${y}" width="${m}" height="${h}" fill="${COLORS.accent}"/>` +
      `<rect x="${mid + 1}" y="${y}" width="${f}" height="${h}" fill="${MARK_SHADE}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${bars}</svg>`;
}
