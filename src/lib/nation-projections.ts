/**
 * What the projection pages of the United Kingdom, Great Britain, Northern Ireland and
 * Scotland say (src/components/NationProjectionPage.astro), the projection section of a
 * Scottish council page (src/components/UkCouncilPage.astro), and the CSV rows of both
 * (docs/model/UK_RELEASE_CONTRACT.md, sections 2.4 to 2.6 and 5).
 *
 * Nothing is worked out here that another module decides. What a year may show comes from
 * projection-horizon.ts, names and labels from uk-projections.ts, and the projected years
 * are the ones the files hold. Groups are the keys of the shares, so a line that holds
 * several groups needs no code of its own. Every function takes the files, so a test can
 * pass a fixture; with the switch off there is no nation page and no council section.
 */
import nppUk from "../../data/raw/manifests/ons_npp_uk.json";
import nppGb from "../../data/raw/manifests/ons_npp_gb.json";
import nppNi from "../../data/raw/manifests/ons_npp_northern_ireland.json";
import nppScotland from "../../data/raw/manifests/ons_npp_scotland.json";
import { GREAT_BRITAIN, NORTHERN_IRELAND, SCOTLAND, UNITED_KINGDOM, getCouncil } from "./areas/registry";
import { figureFor, totalFor, yearsShown, type Shown } from "./projection-horizon";
import { UK_PROJECTION_PAGE_PATHS, buildAbsoluteUrl, slugifyAreaName } from "./site";
import type { GroupKey, ProjectionFiles, ProjectionYear, Role, Shares, UkAreaRecord } from "./uk-projection-types";
import { GROUP_LABELS, listOf } from "./two-figures";
import { LIVE_FILES, NOT_TESTED_IN_SCOTLAND, figureHeading, groupYearLabel, notTestedInScotland, projectedYears, totalName, totalRecord, ukAreaRecord, ukReleaseOn } from "./uk-projections";

export const ROLES: readonly Role[] = ["published", "second"];

/** Order of the rows on every page: never by size. */
export const GROUP_ORDER: readonly GroupKey[] = ["white", "white_british", "white_other", "asian", "black", "mixed", "other", "all_other"];

const count = (n: number) => n.toLocaleString("en-GB");
// ------------------------------------------------------------ the four nation pages

export interface NationProjection {
  code: string;
  name: string;
  /** In running text: "the United Kingdom", "Scotland". */
  prose: string;
  slug: string;
  path: string;
  csvPath: string;
  /** ONS's own page for this area's file of the projection. */
  onsLanding: string;
}

const NATIONS = [
  { code: UNITED_KINGDOM, name: "United Kingdom", prose: "the United Kingdom", onsLanding: nppUk.landing },
  { code: GREAT_BRITAIN, name: "Great Britain", prose: "Great Britain", onsLanding: nppGb.landing },
  { code: NORTHERN_IRELAND, name: "Northern Ireland", prose: "Northern Ireland", onsLanding: nppNi.landing },
  { code: SCOTLAND, name: "Scotland", prose: "Scotland", onsLanding: nppScotland.landing },
].map((n): NationProjection => {
  const slug = slugifyAreaName(n.name);
  return { ...n, slug, path: `/places/${slug}/population-projection/`, csvPath: `/data/projections/${slug}.csv` };
});
if (NATIONS.map((n) => n.path).join() !== UK_PROJECTION_PAGE_PATHS.join()) throw new Error("nation-projections: the pages are not those site.ts lists");

/** The nations with a projection page, in the order site.ts lists them. None while the switch is off. */
export const nationProjections = (files: ProjectionFiles = LIVE_FILES): NationProjection[] => (ukReleaseOn(files) ? NATIONS : []);

/** One nation's page address, or null while the switch is off. */
export const nationProjectionPath = (code: string, files: ProjectionFiles = LIVE_FILES): string | null =>
  nationProjections(files).find((n) => n.code === code)?.path ?? null;

/** One figure for one year, for a nation's total or for Northern Ireland's own record. */
export interface NationFigure {
  /** "Scotland", or "The 31 of 32 areas shown in Scotland" where an area has no figure. */
  name: string;
  shares: Shares;
  complete: boolean;
  areasShown: number;
  areasInTotal: number;
  populationShownPct: number;
  /** Published figure only: the areas that went in with their second figure. */
  filled: string[];
}

export interface NationView extends NationProjection {
  years: ProjectionYear[];
  scheme: "six" | "five";
  population: { source: string; series: Array<{ year: number; population: number }> };
  figures: Record<Role, Partial<Record<ProjectionYear, NationFigure>>>;
  shown: Record<ProjectionYear, Shown>;
  notes: UkAreaRecord["notes"];
  noFigure: GroupKey[];
  noFigureBecause: string | null;
  /** Northern Ireland's own record. The other three are totals. */
  record: UkAreaRecord | null;
}

export function nationView(code: string, files: ProjectionFiles = LIVE_FILES): NationView {
  const nation = nationProjections(files).find((n) => n.code === code), total = totalRecord(code, files);
  if (!nation || !total) throw new Error(`${code}: no projection page`);
  const years = projectedYears(files), record = ukAreaRecord(code, files);
  const figures: NationView["figures"] = { published: {}, second: {} };
  for (const role of ROLES) for (const year of years) {
    if (record) {
      const shares = figureFor(code, role, year, files);
      if (shares) figures[role][year] = { name: nation.name, shares, complete: true, areasShown: 1, areasInTotal: 1, populationShownPct: 100, filled: [] };
    } else {
      const t = totalFor(code, role, year, files);
      if (t && t.areasShown > 0) figures[role][year] = { name: totalName(total, t), shares: t.groups, complete: t.complete, areasShown: t.areasShown, areasInTotal: t.areasInTotal, populationShownPct: t.populationShownPct, filled: t.filledFromSecond };
    }
  }
  const shown = record ? yearsShown(code, files) : (Object.fromEntries(years.map((y) => [y,
    figures.published[y] ? (figures.second[y] ? "both" : "published only") : figures.second[y] ? "second only" : "withheld"])) as Record<ProjectionYear, Shown>);
  const from = record ?? total;
  return {
    ...nation, years, scheme: total.scheme, figures, shown, record,
    population: { source: total.population.source, series: Object.entries(total.population.years).map(([y, population]) => ({ year: Number(y), population })).sort((a, b) => a.year - b.year) },
    notes: from.notes ?? [], noFigure: from.noFigure ?? [], noFigureBecause: from.noFigureBecause ?? null,
  };
}

/** ONS's projection for the first and last year it is held for, and the change. */
export function populationSpan(v: NationView) {
  const first = v.population.series[0], last = v.population.series[v.population.series.length - 1], change = last.population - first.population;
  return { first, last, change, changePct: Math.round((change / first.population) * 1000) / 10 };
}

/** The page's opening sentence: ONS's total, which rests on nothing the site models. */
export function nationLead(v: NationView): string {
  const { first, last, change, changePct } = populationSpan(v);
  const move = change === 0 ? "no change" : `${change > 0 ? "a rise" : "a fall"} of ${count(Math.abs(change))}, or ${Math.abs(changePct).toFixed(1)} per cent`;
  return `ONS projects that the population of ${v.prose} will go from ${count(first.population)} at mid-${first.year} to ${count(last.population)} at mid-${last.year}, ${move}.`;
}

/** Where an area has no figure: how many are in the total, and what share of people they hold. Empty when every total is complete. */
export function coverageSentences(v: NationView, files: ProjectionFiles = LIVE_FILES): string[] {
  const forRole = (role: Role) => {
    const partial = v.years.filter((y) => v.figures[role][y]?.complete === false), counts = [...new Set(partial.map((y) => v.figures[role][y]!.areasShown))];
    return counts.flatMap((shown) => {
      const ys = partial.filter((y) => v.figures[role][y]!.areasShown === shown), of = v.figures[role][ys[0]]!.areasInTotal, missing = of - shown;
      const held = ys.map((y, i) => `${v.figures[role][y]!.populationShownPct.toFixed(2)}${i === 0 ? " per cent of the projected population" : ""} in ${y}`);
      const pcts = [...new Set(ys.map((y) => v.figures[role][y]!.populationShownPct.toFixed(2)))];
      const holding = pcts.length === 1 ? `${pcts[0]} per cent of the projected population${ys.length > 1 ? " in each of those years" : ""}` : listOf(held);
      return [
        `For ${listOf(ys)} these are the areas shown, ${shown} of ${of}. They hold ${holding}.`,
        `No figure is given for ${v.prose} as a whole in ${ys.length > 1 ? "those years" : "that year"}, because ${missing === 1 ? "one area has" : `${missing} areas have`} none.`,
      ];
    });
  };
  const published = forRole("published"), second = forRole("second");
  if (published.join() === second.join()) return published;
  return ROLES.flatMap((role) => (role === "published" ? published : second).map((s, i) => (i % 2 ? s : `Under the heading "${figureHeading(role, files)}": ${s}`)));
}

/** How many areas went into the published total with their second figure, year by year. Null for Northern Ireland, which is no total. */
export function filledSentences(v: NationView, files: ProjectionFiles = LIVE_FILES): string[] | null {
  if (v.record) return null;
  const at = v.years.flatMap((y) => { const f = v.figures.published[y]; return f && f.filled.length ? [{ y, f }] : []; });
  if (!at.length) return ["Every area goes into each total with its own figure."];
  const ni = at.filter(({ f }) => f.filled.includes(NORTHERN_IRELAND)).map(({ y }) => y);
  return [
    `An area's figure on one rule stops in the year it goes past a limit. In the total headed "${figureHeading("published", files)}", the other figure stands in for it: ${listOf(at.map(({ y, f }, i) => `${count(f.filled.length)}${i === 0 ? ` of ${f.areasShown} areas` : ""} in ${y}`))}.`,
    ...(ni.length ? [`Northern Ireland is one of them in ${listOf(ni)}.`] : []),
  ];
}

export const NO_RANGE_FOR_TOTAL = "No range is given for this total. The ranges on council pages are for one council at a time, and there is none for Scotland or Northern Ireland.";
export const NO_RANGE_IN_SCOTLAND = "The ranges made in England and Wales did not hold for the Mixed group in Scotland, so no range is shown for any Scottish council.";
export const NO_RANGE_IN_NORTHERN_IRELAND = "No range is given for Northern Ireland. The projection was tested there on one area over one decade, and no range has been shown to hold.";
/** NISRA, Census 2021, table C21005NI, category "Roma". tests/nation-projections.test.ts reads it again from the held table. */
export const NI_ROMA_COUNT = 1529;
/**
 * Where Roma is counted in Northern Ireland. uk-projections.json has no note on it, and its
 * bytes are the ones the independent check read, so the reader says it here.
 */
export const NI_ROMA_PLACEMENT = `The ${NI_ROMA_COUNT.toLocaleString("en-GB")} Roma residents counted in Northern Ireland's 2021 Census (NISRA, table C21005NI) are in Other in Northern Ireland's figures, where England, Wales and Scotland count Roma in White, because Northern Ireland's 2001 and 2011 Censuses had no Roma category to follow them from.`;
export const SCOTTISH_START = "The projection starts from Scotland's mix at mid-2021. That mix is an estimate and not a count, because Scotland's census was in March 2022.";

/** What one test in Scotland found, in place of a range (contract, section 13.3): word for word from docs/model/SCOTLAND_FORECAST_PROPOSAL.md, Part 2. */
export const SCOTTISH_PAST_MISSES =
  "We tested the method once in Scotland, projecting 2021 from 2011. It missed the White British share of a council by 1.07 percentage points on average, White Other by 0.56, Asian by 0.28 and Black by 0.12. Scotland's figures have no range, because one test on 32 councils is too little to make one.";
/** What goes with Scotland's Mixed and Other (contract, section 13.2): word for word from the same file, Part 1. */
export const SCOTTISH_MIXED_OTHER_WARNING =
  "Scotland's Mixed group tripled between the 2011 and 2022 censuses, and grew among people of every age. Births cannot explain that, and people may have answered the question differently. We do not assume it will happen again. If it does, this figure will be too low.";
/** The same file: "The page must not let that closeness look like certainty." Arab is left out: it stays on each rule, and the two figures for it part. */
export const SCOTTISH_CLOSE_FIGURES = "For Scotland's Mixed group, and its Other group apart from Arab, most of each figure is made the same way. Where the two figures are close, that does not make them more certain.";

/** Arab people counted in Scotland: the 32 council rows of each table added up, because neither table has a row for Scotland. */
export const SCOTTISH_ARAB_COUNTS = { 2011: 9366, 2022: 22311 } as const;

/**
 * Where the growth of Scotland's Other group comes from (contract, section 13.7). The one
 * wording, used wherever a Scottish page or download gives a projected figure for a group
 * that holds Other. The release files do not split Arab from Other, so "nearly all" and "a
 * rate that slows" rest on the run's own workings, which section 13.7 records. The shares at the
 * end are read from the files, and are left out where Scotland has no such pair of figures.
 */
export function scottishOtherGrowth(files: ProjectionFiles = LIVE_FILES): string {
  const last = projectedYears(files).at(-1)!, { figures } = nationView(SCOTLAND, files);
  const [first, second] = ROLES.map((role) => { const f = figures[role][last]; return f?.complete ? f.shares.other : undefined; });
  const lower = first !== undefined && second !== undefined && second < 0.75 * first
    ? ` Under the heading "${figureHeading("second", files)}" the Other group grows much less: it is ${second.toFixed(1)} per cent of Scotland's residents in ${last}, against ${first.toFixed(1)} per cent on the first.` : "";
  return `In Scotland, nearly all the growth projected for the Other group by ${last} is the Arab group. `
    + `The census counted ${count(SCOTTISH_ARAB_COUNTS[2011])} Arab people in Scotland in 2011 and ${count(SCOTTISH_ARAB_COUNTS[2022])} in 2022 (National Records of Scotland, 2011 Census, table DC2101SC, and Scotland's Census 2022, table UV201a, council figures added up). `
    + `The figure headed "${figureHeading("published", files)}" assumes that this growth carries on, at a rate that slows each decade. `
    + `The 2001 Census had no Arab category, so this rule could not be tested for the Arab group on its own.${lower}`;
}

/** Why the page shows no range, for a nation. */
export const noRangeSentences = (code: string): string[] =>
  code === NORTHERN_IRELAND ? [NO_RANGE_IN_NORTHERN_IRELAND] : code === SCOTLAND ? [NO_RANGE_FOR_TOTAL, SCOTTISH_PAST_MISSES, NO_RANGE_IN_SCOTLAND] : [NO_RANGE_FOR_TOTAL];

/** What a council's page shows, in a few words: "both figures to 2061", "both figures in 2031, one from 2041". */
export function shownWords(code: string, files: ProjectionFiles = LIVE_FILES): string {
  const shown = yearsShown(code, files), years = projectedYears(files);
  const words = (s: Shown) => (s === "both" ? "both figures" : s === "withheld" ? "no figure" : "one figure");
  const runs: Array<{ words: string; from: string; to: string }> = [];
  for (const y of years) {
    const w = words(shown[y]), last = runs[runs.length - 1];
    if (last?.words === w) last.to = y;
    else runs.push({ words: w, from: y, to: y });
  }
  return runs.length === 1 ? `${runs[0].words} in every year` : runs.map((r, i) => `${r.words} ${i === runs.length - 1 ? `from ${r.from}` : r.from === r.to ? `in ${r.from}` : `from ${r.from} to ${r.to}`}`).join(", ");
}

/** Scotland's councils A to Z, each with what its page shows. */
export const scottishCouncilsShown = (files: ProjectionFiles = LIVE_FILES) =>
  Object.entries(files.uk.areas).filter(([, a]) => a.nation === SCOTLAND && a.level === "council")
    .map(([code]) => { const name = getCouncil(code)!.name; return { code, name, path: `/places/${slugifyAreaName(name)}/`, shown: shownWords(code, files) }; })
    .sort((a, b) => a.name.localeCompare(b.name));

// ------------------------------------------------------------ Scottish council pages

export interface CouncilProjection {
  record: UkAreaRecord;
  years: ProjectionYear[];
  shown: Record<ProjectionYear, Shown>;
  figures: Record<Role, Partial<Record<ProjectionYear, Shares>>>;
  /** The record's notes, and the warning on Mixed and Other where either is inside the line for all other groups. */
  notes: UkAreaRecord["notes"];
  /** False where every year of both figures is stopped. */
  any: boolean;
}

/** A Scottish council's projection; null for a Northern Irish district, and while the switch is off. */
export function councilProjection(code: string, files: ProjectionFiles = LIVE_FILES): CouncilProjection | null {
  const record = ukAreaRecord(code, files);
  if (!record || record.level !== "council") return null;
  const years = projectedYears(files), shown = yearsShown(code, files);
  const figures = Object.fromEntries(ROLES.map((role) => [role, Object.fromEntries(years.flatMap((y) => { const f = figureFor(code, role, y, files); return f ? [[y, f]] : []; }))])) as CouncilProjection["figures"];
  const warned = record.notes.some((n) => n.text.includes(SCOTTISH_MIXED_OTHER_WARNING));
  const notes = notTestedInScotland(code, "all_other", files) && !warned
    ? [...record.notes, { groups: ["all_other" as GroupKey], text: `${NOT_TESTED_IN_SCOTLAND}. ${SCOTTISH_MIXED_OTHER_WARNING}` }]
    : record.notes;
  return { record, years, shown, figures, notes, any: years.some((y) => shown[y] !== "withheld") };
}

/** Rows of a counted or estimated mix, in the page's order. */
export const mixRows = (shares: Shares) => GROUP_ORDER.filter((g) => shares[g] !== undefined).map((g) => ({ group: g, label: GROUP_LABELS[g], share: shares[g]! }));

// ------------------------------------------------------------ the chart: one small panel a group

/** Shown at about its own width on a 390 px phone and in two columns above that, so 13-unit text stays over 12 px. */
export const PANEL = { width: 320, height: 170, left: 44, right: 14, top: 14, bottom: 28, text: 13 } as const;

export interface GroupPanel {
  group: GroupKey;
  label: string;
  ticks: Array<{ y: number; label: string }>;
  years: Array<{ year: number; x: number }>;
  lines: Array<{ role: Role; path: string; points: Array<{ year: number; value: number; x: number; y: number }> }>;
  start: { year: number; value: number; x: number; y: number } | null;
}

/**
 * Each group's two figures as two lines, on the group's own scale from zero. A line ends
 * where its figure stops. The space between the lines is left empty and is not named.
 * `start` is the mix the projection starts from; a total has none, so its lines begin at
 * the first projected year.
 */
export function groupPanels(figures: Record<Role, Partial<Record<ProjectionYear, Shares>>>, start: { year: number; shares: Shares } | null, files: ProjectionFiles = LIVE_FILES): GroupPanel[] {
  const years = projectedYears(files), all = [...(start ? [start.year] : []), ...years.map(Number)], first = all[0], last = all[all.length - 1];
  const r1 = (v: number) => Math.round(v * 10) / 10, G = PANEL, w = G.width - G.left - G.right, h = G.height - G.top - G.bottom;
  const given = GROUP_ORDER.filter((g) => ROLES.some((role) => years.some((y) => figures[role][y]?.[g] !== undefined)));
  return given.map((group) => {
    const values = [start?.shares[group] ?? 0, ...ROLES.flatMap((role) => years.map((y) => figures[role][y]?.[group] ?? 0))];
    const top = [1, 2, 5, 10, 20, 50, 100].find((t) => t >= Math.max(...values)) ?? 100;
    const x = (year: number) => r1(G.left + 8 + ((year - first) / Math.max(last - first, 1)) * (w - 16)), y = (v: number) => r1(G.top + h - (v / top) * h);
    const at = (year: number, value: number) => ({ year, value, x: x(year), y: y(value) });
    const from = start && start.shares[group] !== undefined ? at(start.year, start.shares[group]!) : null;
    return {
      group, label: GROUP_LABELS[group], start: from,
      ticks: [0, top / 2, top].map((v) => ({ y: y(v), label: `${v}%` })),
      years: all.map((year) => ({ year, x: x(year) })),
      lines: ROLES.map((role) => {
        const points = years.flatMap((yr) => (figures[role][yr]?.[group] !== undefined ? [at(Number(yr), figures[role][yr]![group]!)] : []));
        const drawn = [...(from && points.length ? [from] : []), ...points];
        return { role, points, path: drawn.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ") };
      }),
    };
  });
}

// ------------------------------------------------------------ downloads

/** How a source line names the site's own figures. */
export const PROJECTION_CITE = `UK Demographics, ethnic group projections, model ${LIVE_FILES.uk.modelVersion}`;

/** Scotland's councils and the four nations, both figures: cited by their place and projection CSVs. */
export const PROJECTION_SOURCE_ID = "ukd-uk-projections";
/** The second figure of the councils of England and Wales. Their published figure is ukd-projection-ranges. */
export const SECOND_FIGURE_SOURCE_ID = "ukd-projection-second";
export const ONS_PROJECTION_SOURCE_ID = "ons-npp-2024";

/** The one set of rows the UK release adds to /data/sources.csv: an id for each source a download cites, and no other. */
export const projectionSourceRows = (files: ProjectionFiles = LIVE_FILES) => (!ukReleaseOn(files) ? [] : [
  {
    id: SECOND_FIGURE_SOURCE_ID, publisher: "UK Demographics", title: `Ethnic group projections, model ${files.uk.modelVersion}`, table: "second figure, no range", edition: files.uk.lastUpdated ?? "",
    url: buildAbsoluteUrl("/methodology/"), file: "projections-second.json", sha256: "",
    note: `For the councils of England and Wales: projected share of residents by ethnic group ${ruleInside("second", files)}, under the measure ${shareMeasure("second", files)}. ${shareMeasure("published", files)} is the share ${ruleInside("published", files)}. They are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both. This figure has no range. A year in which it is not shown has no row. Modelled figures, not observed ones.`,
  },
  {
    id: PROJECTION_SOURCE_ID, publisher: "UK Demographics", title: `Ethnic group projections, model ${files.uk.modelVersion}`, table: "two figures, no range", edition: files.uk.lastUpdated ?? "",
    url: buildAbsoluteUrl("/methodology/"), file: "uk-projections.json", sha256: "",
    note: "Projected share of residents by ethnic group for Scotland's councils, Scotland, Northern Ireland, Great Britain and the United Kingdom. Each year has up to two figures, one for each rule, and the rule is on every row. They are not a highest and a lowest. No range is given. A figure that is stopped has no row. The mix each Scottish council starts from is an estimate and not a count. Rows for the Mixed and Other groups in Scotland, Great Britain and the United Kingdom say they were not tested in Scotland. " + SCOTTISH_MIXED_OTHER_WARNING + " " + scottishOtherGrowth(files) + " " + NI_ROMA_PLACEMENT + " Modelled figures, not observed ones.",
  },
  {
    id: ONS_PROJECTION_SOURCE_ID, publisher: nppUk.publisher, title: "National population projections: 2024-based", table: "principal projection, sheet Population", edition: "published 28 April 2026",
    url: nppUk.landing, file: nppUk.current.fileName, sha256: nppUk.current.fileSha256,
    note: "Projected usual residents at mid-year, all ages, every year from mid-2024. Used by the population projection pages of the United Kingdom, Great Britain, Northern Ireland and Scotland. ONS publishes one file for each area; the file named here is the United Kingdom's.",
  },
]);

const ruleInside = (role: Role, files: ProjectionFiles) => figureHeading(role, files).replace(/^./, (c) => c.toLowerCase());
/** projected_ethnic_group_share for the published figure; the rule's name is added for the second. */
export const shareMeasure = (role: Role, files: ProjectionFiles = LIVE_FILES): string =>
  role === "published" ? "projected_ethnic_group_share" : `projected_ethnic_group_share_${files.uk.rules.second.replace("-", "_")}`;

export interface ShareRow { measure: string; category: string; year: ProjectionYear; value: number; rule: string; label: string }

/** A row for each group of each figure that is shown, with its own label for the year. A stopped figure has none. */
export function shareRows(code: string, figures: Record<Role, Partial<Record<ProjectionYear, Shares>>>, files: ProjectionFiles = LIVE_FILES): ShareRow[] {
  return ROLES.flatMap((role) => projectedYears(files).flatMap((year) => (figures[role][year] ? mixRows(figures[role][year]!) : [])
    .map((r) => ({ measure: shareMeasure(role, files), category: r.label, year, value: r.share, rule: files.uk.rules[role], label: groupYearLabel(code, r.group, year, files) }))));
}

export const NATION_CSV_COLUMNS = ["area_code", "area_name", "measure", "category", "period", "value", "unit", "rule", "year_label", "source_id", "source_locator"] as const;
export type NationCsvRow = Record<(typeof NATION_CSV_COLUMNS)[number], string | number>;

/** One nation's file: ONS's total for every year, then each figure shown, by rule, year and group. */
export function nationCsvRows(code: string, files: ProjectionFiles = LIVE_FILES): NationCsvRow[] {
  const v = nationView(code, files);
  // Where the shares leave an area out, ONS's total still covers all of them, and says so.
  const partial = v.years.some((y) => ROLES.some((role) => v.figures[role][y]?.complete === false));
  const population = v.population.series.map((p): NationCsvRow => ({
    area_code: code, area_name: v.name, measure: "population_projection", category: "all persons", period: `mid-${p.year}`, value: p.population, unit: "persons",
    rule: "ONS principal projection", year_label: "ONS projection", source_id: ONS_PROJECTION_SOURCE_ID, source_locator: `sheet=Population;area=${v.name};year=${p.year};sum of every age, both sexes${partial ? ";for the whole area, not only the areas shown" : ""}`,
  }));
  const shares = ROLES.flatMap((role) => v.years.flatMap((year) => {
    const f = v.figures[role][year];
    if (!f) return [];
    // A total with an area missing is not the nation, so it does not carry the nation's code.
    return shareRows(code, { published: {}, second: {}, [role]: { [year]: f.shares } }, files).map((r): NationCsvRow => ({
      area_code: f.complete ? code : "", area_name: f.name, measure: r.measure, category: r.category, period: `${year} projection`, value: r.value, unit: "per cent of residents",
      rule: r.rule, year_label: r.label, source_id: PROJECTION_SOURCE_ID,
      source_locator: `areas_shown=${f.areasShown}/${f.areasInTotal};with_second_figure=${f.filled.length};range=none;level=none`,
    }));
  }));
  return [...population, ...shares];
}

/** A Scottish council's projection rows, in the columns of its place CSV. Empty while the switch is off. */
export function councilProjectionCsvRows(code: string, files: ProjectionFiles = LIVE_FILES) {
  const p = councilProjection(code, files);
  if (!p) return [];
  const start = mixRows(p.record.base2021.groups).map((r) => ({
    measure: "starting_mix_estimate", category: r.label, period: `mid-${p.record.base2021.year} estimate`, value: r.share, unit: "per cent of residents",
    source_id: PROJECTION_SOURCE_ID, source_locator: "the mix the projection starts from, an estimate and not a count",
  }));
  return [...start, ...shareRows(code, p.figures, files).map((r) => ({
    measure: r.measure, category: r.category, period: `${r.year} projection`, value: r.value, unit: "per cent of residents",
    source_id: PROJECTION_SOURCE_ID, source_locator: `rule=${r.rule};year_label=${r.label};range=none;level=none`,
  }))];
}
