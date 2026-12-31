/**
 * Per-place CSV downloads (/data/places/<slug>.csv, /data/places.csv) and the
 * sources sidecar (/data/sources.csv).
 *
 * Observed and published figures only: ONS mid-year estimates and Census counts,
 * each row tied to a source id in SOURCES and, where the build kept one, the row
 * of the workbook it came from. No projection, no modelled value, no score.
 * Nothing is rounded, interpolated or estimated here; the two derived rows (age
 * bands, the six Census groups) are sums of published cells, and the sources
 * file says so.
 *
 * The one exception (src/lib/projection-ranges.ts): the model's projected share for each
 * group in 2031 and 2041 with its low and high, in two extra columns that only those rows
 * fill, and the central share for 2051 and 2061, as the place page shows them, with those
 * columns empty.
 *
 * Once the UK release is on (src/lib/uk-projections.ts) the second figure has rows of its
 * own, under its own measure name and with no range, and Scotland's councils have rows for
 * both figures. Which years have a row is figureFor()'s answer (projection-horizon.ts).
 */
import rawProjections from "../data/live/ethnic-projections.json";
import rawMye from "../data/live/population-estimates.json";
import rawCensusManifest from "../../data/raw/manifests/census_ethnic_groups.json";
import nppUk from "../../data/raw/manifests/ons_npp_uk.json";
import nppGb from "../../data/raw/manifests/ons_npp_gb.json";
import nppNi from "../../data/raw/manifests/ons_npp_northern_ireland.json";
import nppScotland from "../../data/raw/manifests/ons_npp_scotland.json";
import { ETHNIC_PALETTE } from "./ethnic-palette";
import { getAreaDensity } from "./area-density";
import { buildAbsoluteUrl, slugifyAreaName } from "./site";
import { expectedStratum, projectionRanges, statedLevel, type RangeYear } from "./projection-ranges";
import { CSV_FLOOR_MARK, lowAtFloor } from "./range-floor";
import { figureFor } from "./projection-horizon";
import { GROUP_LABELS } from "./two-figures";
import type { GroupKey, Role } from "./uk-projection-types";
import { LIVE_FILES, SIX_GROUPS, projectedYears, ukReleaseOn } from "./uk-projections";

interface CensusSide {
  year: number;
  total_population: number;
  groups_absolute: Record<string, number>;
  /** Shares by group, which projection-plausibility.ts reads as the 2021 base. */
  groups?: Record<string, number>;
}
interface MyeArea {
  name: string;
  population: number;
  ci95: { lower: number; upper: number } | null;
  ageBands: Record<string, number> | null;
  medianAge: number | null;
  components: Record<string, number> | null;
  series: Record<string, number>;
  locators: Record<string, string | null>;
}
const model = rawProjections as unknown as {
  areas: Record<string, { areaName: string; baseline: CensusSide; current: CensusSide; projections?: Record<string, Record<string, number>> }>;
};
const mye = rawMye as unknown as {
  source: { publisher: string; title: string; published: string; referenceDate: string; sourceUrl: string; fileName: string; fileSha256: string };
  areas: Record<string, MyeArea>;
};
const censusManifest = rawCensusManifest as unknown as {
  files: Array<{ year: number; table: string; nomisDataset: string; fileName: string; sha256: string }>;
  resolution: { baseline2011: { predecessors: string[] } };
};

export interface DownloadSource {
  id: string;
  publisher: string;
  title: string;
  table: string;
  edition: string;
  url: string;
  file: string;
  sha256: string;
  note: string;
}

const MYE_YEAR = mye.source.referenceDate.slice(0, 4);
const MYE_PUBLISHED = /(\d{1,2} [A-Z][a-z]+ \d{4})/.exec(mye.source.published)?.[1] ?? "";
const censusFile = (year: number) => censusManifest.files.find((f) => f.year === year)!;

const myeSource = (id: string, table: string, note: string): DownloadSource => ({
  id,
  publisher: mye.source.publisher,
  title: mye.source.title,
  table,
  edition: MYE_PUBLISHED ? `published ${MYE_PUBLISHED}` : "",
  url: mye.source.sourceUrl,
  file: mye.source.fileName,
  sha256: mye.source.fileSha256,
  note
});

const GROUP_NOTE =
  "Six groups summed from the published categories by the group named before the colon in each label: White British; White Other (Irish, Gypsy or Irish Traveller, Roma in 2021, any other White); Asian; Black; Mixed (all four Mixed categories, including both Mixed White and Black ones); Other (Arab and any other ethnic group).";

export const SOURCES: DownloadSource[] = [
  myeSource("ons-mye4", "MYE4", "Estimated usual resident population at 30 June, every year from mid-2011. Mid-2022 to mid-2024 are the July 2026 revisions."),
  myeSource("ons-mye0", "MYE0", `95% research-based confidence interval for mid-${MYE_YEAR}, as ONS labels it.`),
  myeSource("ons-mye2", "MYE2 - Persons", `Age bands are sums of single-year-of-age cells: 0 to 17, 18 to 64, and 65 to 89 plus 90+.`),
  myeSource("ons-mye3", "MYE3", `Components of change, mid-${Number(MYE_YEAR) - 1} to mid-${MYE_YEAR}.`),
  myeSource("ons-mye6", "MYE6", `Median age at mid-${MYE_YEAR}.`),
  myeSource("ons-mye5", "MYE5", `Land area in square kilometres as published (Standard Area Measurements, January 2025, excluding inland water) and usual residents per square kilometre at mid-${MYE_YEAR}, rounded by ONS to a whole number. No unit conversion.`),
  {
    id: "census-2011-ks201ew",
    publisher: "Office for National Statistics",
    title: "Census 2011",
    table: censusFile(2011).table.replace(/^Census 2011 /, ""),
    edition: "published 11 December 2012",
    url: "https://www.nomisweb.co.uk/census/2011/ks201ew",
    file: censusFile(2011).fileName,
    sha256: censusFile(2011).sha256,
    note: `${GROUP_NOTE} Councils formed since 2011 are the exact sum of the 2011 districts they absorbed; the row's locator lists them.`
  },
  {
    id: "census-2021-ts021",
    publisher: "Office for National Statistics",
    title: "Census 2021",
    table: censusFile(2021).table.replace(/^Census 2021 /, ""),
    edition: "published 29 November 2022",
    url: "https://www.nomisweb.co.uk/datasets/c2021ts021",
    file: censusFile(2021).fileName,
    sha256: censusFile(2021).sha256,
    note: `${GROUP_NOTE} Census 2021 counts are as published, after ONS's statistical disclosure control.`
  }
];

export const COLUMNS = ["area_code", "area_name", "measure", "category", "period", "value", "unit", "source_id", "source_locator"] as const;
export type DownloadRow = Record<(typeof COLUMNS)[number], string | number>;

/** The measure of each figure. The published one keeps the name it has always had. */
export const PROJECTED_MEASURES: Readonly<Record<Role, string>> = {
  published: "projected_ethnic_group_share",
  second: "projected_ethnic_group_share_same_number"
};
export const SECOND_FIGURE_SOURCE_ID = "ukd-projection-second";
export const SCOTLAND_PROJECTION_SOURCE_ID = "ukd-projection-scotland";
/** The source ids of /data/projections/<slug>.csv: the shares, and ONS's population for each area. */
export const NATION_PROJECTION_SOURCE_ID = "ukd-projection-nations";
export const NATION_POPULATION_SOURCE_IDS = {
  "united-kingdom": "ons-npp-2024-uk",
  "great-britain": "ons-npp-2024-gb",
  "northern-ireland": "ons-npp-2024-ni",
  scotland: "ons-npp-2024-scotland"
} as const;

/** The range columns. */
export const RANGE_COLUMNS = ["low", "high"] as const;
export type PlaceColumn = (typeof COLUMNS)[number] | (typeof RANGE_COLUMNS)[number];

/** The place CSV columns: COLUMNS, then low and high. */
export const placeColumns = (): readonly PlaceColumn[] => [...COLUMNS, ...RANGE_COLUMNS];

/** 2011 councils summed into a council formed since, keyed by the new code. */
const predecessors2011 = new Map(
  censusManifest.resolution.baseline2011.predecessors.map((line) => {
    const [code, , parts] = line.split(" ");
    return [code, parts.split("+")] as const;
  })
);

const sheetLocator = (sheet: string, rowLocator: string | null | undefined) => {
  const row = rowLocator ? /row=(\d+)/.exec(rowLocator)?.[1] : null;
  return row ? `sheet=${sheet};row=${row}` : `sheet=${sheet}`;
};

export function placeRows(code: string): DownloadRow[] {
  const m = mye.areas[code];
  const c = model.areas[code];
  if (!m || !c) return [];
  const name = c.areaName;
  const rows: DownloadRow[] = [];
  const push = (measure: string, category: string, period: string, value: number, unit: string, source_id: string, source_locator: string) =>
    rows.push({ area_code: code, area_name: name, measure, category, period, value, unit, source_id, source_locator });

  const r4 = sheetLocator("MYE4", m.locators.population);
  for (const [year, value] of Object.entries(m.series).sort(([a], [b]) => a.localeCompare(b)))
    push("population_estimate", "all persons", `mid-${year}`, value, "persons", "ons-mye4", `${r4};column=Mid-${year}`);

  if (m.ci95) {
    const r0 = sheetLocator("MYE0", m.locators.ci95);
    push("population_estimate_ci95", "lower bound", `mid-${MYE_YEAR}`, m.ci95.lower, "persons", "ons-mye0", r0);
    push("population_estimate_ci95", "upper bound", `mid-${MYE_YEAR}`, m.ci95.upper, "persons", "ons-mye0", r0);
  }
  if (m.ageBands) {
    const r2 = sheetLocator("MYE2 - Persons", m.locators.ageBands);
    for (const [band, value] of Object.entries(m.ageBands))
      push("population_by_age", `aged ${band.replace("-", " to ").replace("+", " and over")}`, `mid-${MYE_YEAR}`, value, "persons", "ons-mye2", r2);
  }
  const d = getAreaDensity(code);
  if (d) {
    const r5 = sheetLocator("MYE5", d.locators.density);
    push("land_area", "all land", d.period, d.areaSqKm, "square kilometres", "ons-mye5", r5);
    push("population_density", "all persons", d.period, d.densityPerSqKm, "persons per square kilometre", "ons-mye5", r5);
  }
  if (m.medianAge != null) push("median_age", "all persons", `mid-${MYE_YEAR}`, m.medianAge, "years", "ons-mye6", `sheet=MYE6;column=Mid-${MYE_YEAR}`);
  if (m.components) {
    const r3 = sheetLocator("MYE3", m.locators.components);
    const label: Record<string, string> = {
      births: "births",
      deaths: "deaths",
      internalMigrationNet: "internal migration, net",
      internationalMigrationNet: "international migration, net",
      other: "other changes"
    };
    for (const [k, value] of Object.entries(m.components))
      push("components_of_change", label[k] ?? k, `mid-${Number(MYE_YEAR) - 1} to mid-${MYE_YEAR}`, value, "persons", "ons-mye3", r3);
  }

  for (const side of [c.baseline, c.current]) {
    if (!side || (side.year !== 2011 && side.year !== 2021)) continue;
    const id = side.year === 2011 ? "census-2011-ks201ew" : "census-2021-ts021";
    const summed = side.year === 2011 ? predecessors2011.get(code) : undefined;
    const loc = summed ? `sum of 2011 districts ${summed.join("|")}` : `area=${code}`;
    push("census_usual_residents", "all usual residents", `Census ${side.year}`, side.total_population, "persons", id, loc);
    for (const g of ETHNIC_PALETTE)
      push("census_ethnic_group", g.label, `Census ${side.year}`, side.groups_absolute[g.key], "persons", id, loc);
  }

  return [...rows, ...projectedRows(code, name)];
}

/**
 * The projected share of each group in each year a figure is shown, published figure first,
 * for a council of England and Wales or, with the UK release on, of Scotland. No row for a
 * stopped year. A code with no projection gives none.
 *
 * The locator names the stratum of the range and the level stated for that year: a figure
 * only for 2031 outside London, "none" for London and for 2041. A row with no range (after
 * 2041, the second figure, Scotland) says range=none, and its low and high are empty.
 */
export function projectedRows(code: string, name: string): DownloadRow[] {
  const ranges = projectionRanges();
  const scottish = Object.hasOwn(LIVE_FILES.uk.areas, code);
  const stratum = scottish ? "" : `stratum=${expectedStratum(code)};`;
  if (ukReleaseOn() && LIVE_FILES.uk.rules.second !== "same-number") throw new Error("the measure name of the second figure says same_number and the file names another rule");
  return (["published", "second"] as const).flatMap((role) => projectedYears().flatMap((year) => {
    const shares = figureFor(code, role, year);
    if (!shares) return [];
    const area = role === "published" ? ranges.areas[code] : undefined;
    const bounds = area?.years[year as RangeYear];
    const stated = area && bounds ? statedLevel(ranges.meta, area.stratum, year as RangeYear) : null;
    return [...SIX_GROUPS, "all_other" as const].filter((g: GroupKey) => shares[g] != null).map((g: GroupKey) => {
      const b = bounds?.[g as keyof typeof bounds];
      return {
        area_code: code,
        area_name: name,
        measure: PROJECTED_MEASURES[role],
        category: GROUP_LABELS[g],
        period: `${year} projection`,
        value: shares[g]!,
        unit: "per cent of residents",
        source_id: scottish ? SCOTLAND_PROJECTION_SOURCE_ID : role === "second" ? SECOND_FIGURE_SOURCE_ID : "ukd-projection-ranges",
        source_locator: b
          ? `${stratum}level=${stated ?? "none"}${lowAtFloor(b.low) ? `;${CSV_FLOOR_MARK}` : ""}`
          : scottish ? "range=none;level=none" : `${stratum}level=none;range=none`,
        ...(b ? { low: b.low, high: b.high } : {})
      } as DownloadRow;
    });
  }));
}

/** The sources.csv rows of the UK release: the second figure, Scotland, the nations and ONS's population projections. Empty while the UK release is off. */
export function projectionSourceRows(): DownloadSource[] {
  if (!ukReleaseOn()) return [];
  const row = (id: string, table: string, file: string, note: string): DownloadSource => ({
    id, publisher: "UK Demographics", title: `Ethnic group projections, model ${String(LIVE_FILES.uk.modelVersion).split("-")[0]}`, table, edition: "",
    url: buildAbsoluteUrl("/methodology/"), file, sha256: "", note
  });
  return [
    row(SECOND_FIGURE_SOURCE_ID, "areas", "projections-second.json",
      `Projected share of residents in each group if each group keeps adding the same number of people, under the measure ${PROJECTED_MEASURES.second}. ` +
      `${PROJECTED_MEASURES.published} is the share if each group keeps growing at the same rate. ` +
      "They are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both. " +
      "This figure has no range. A year in which it is not shown has no row. Modelled figures, not observed ones."),
    row(SCOTLAND_PROJECTION_SOURCE_ID, "areas", "uk-projections.json and projections-second.json",
      "Projected share of residents in each group for the councils of Scotland, both figures, each under its own measure. No range and no level: the ranges of England and Wales did not hold in Scotland. " +
      "The 2021 mix the projection starts from is an estimate, not a count. A year in which a figure is not shown has no row. Modelled figures, not observed ones."),
    row(NATION_PROJECTION_SOURCE_ID, "areas and totals", "uk-projections.json and projections-second.json",
      "Projected share of residents in each group for the United Kingdom, Great Britain, Scotland and Northern Ireland, both figures. No range is given for any of them. Modelled figures, not observed ones."),
    ...([["united-kingdom", "the United Kingdom", nppUk], ["great-britain", "Great Britain", nppGb], ["northern-ireland", "Northern Ireland", nppNi], ["scotland", "Scotland", nppScotland]] as const).map(([slug, area, m]) => ({
      id: NATION_POPULATION_SOURCE_IDS[slug], publisher: m.publisher, title: "National population projections: 2024-based", table: "Principal projection, sheet Population",
      edition: "published 28 April 2026", url: m.landing, file: m.current.fileName, sha256: m.current.fileSha256,
      note: `Projected population of ${area} at mid-year, principal projection. It is a projection from mid-2024, so it differs from the mid-2025 estimate.`
    }))
  ];
}

export const placeCsvPath = (areaName: string) => `/data/places/${slugifyAreaName(areaName)}.csv`;

/**
 * The publication date of the newest source in a place CSV, as ISO, read from
 * the sources' own records: the mid-year estimates workbook's publication
 * line, and the Census release dates in SOURCES. Null if none parses.
 */
export function placeCsvDate(): string | null {
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const iso = (text: string) => {
    const m = /(\d{1,2}) ([A-Z][a-z]+) (\d{4})/.exec(text);
    const month = m ? months.indexOf(m[2]) + 1 : 0;
    return m && month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
  };
  const dates = SOURCES.map((s) => iso(s.edition)).filter((d): d is string => d != null).sort();
  return dates.at(-1) ?? null;
}

/** The place's CSV path, or null where the site builds none for that code. */
export function placeCsvFor(code: string): string | null {
  return mye.areas[code] && model.areas[code] ? placeCsvPath(model.areas[code].areaName) : null;
}

export const placeCodes = (): string[] => Object.keys(model.areas).filter((code) => mye.areas[code]);

function cell(v: string | number | undefined): string {
  // Undefined only in the low and high columns of rows that carry no range.
  const s = v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(columns: readonly string[], rows: Array<Record<string, string | number>>): string {
  return [columns.join(","), ...rows.map((r) => columns.map((k) => cell(r[k])).join(","))].join("\n") + "\n";
}

export const csvResponse = (body: string) => new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8" } });
