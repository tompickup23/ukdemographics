#!/usr/bin/env node
/**
 * Build Scotland's census bases for the UK model. Runs no projection and no back-test.
 *
 *   node scripts/model/build_scotland_base.mjs [--out-dir data/model/nations/scotland]
 *                                              [--record docs/model/scotland-base-record.json]
 *
 * Reads the held NRS files named in data/model/INPUTS.json, checks every sha256, and writes
 * what docs/model/UK_NATION_INPUT_CONTRACT.md asks for (git ignores all of it):
 *
 *   forecast/groups.json, census_2011.json, census_2022.json
 *   backtest/groups.json, census_2001.json, census_2011.json, census_2022.json
 *
 * and a record of sources, checks and gaps, which is committed. The council projections and
 * mid-2001 estimates in the same folder have their own scripts.
 *
 * EVERY GROUP FIGURE BY SINGLE YEAR IS FITTED, not counted; lib/scotland-base.mjs says how.
 * The files say so themselves (`fitted`, `ageMethod`). Never publish one as a count.
 *
 * Nothing is written unless every check passes. What must hold:
 *   2022  UV201a and UV102a add up within the gaps found in them (FOUND_GAPS), and the
 *         groups of UV201a add to UV102a's everyone within SCALING_LIMIT by council, sex and
 *         band. The bands are then scaled to UV102a.
 *   2011  no allowance: DC2101SC and DC1117SC add up, and agree in every council, sex and band.
 *   2001  no allowance: S235 adds up, and equals S201 in every cell the two share.
 *   All   32 councils, one printed name each; every printed category in one group; the
 *         finished groups add to everyone at every age and keep the bands they were fitted to.
 */
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOOR } from "./lib/figure-floor.mjs";
import { heldPath, loadManifest } from "./lib/inputs.mjs";
import {
  AGES, assertBase, BACKTEST_GROUPS, bandTotals, checkMembers, fitCouncil, FORECAST_GROUPS, GROUP_TABLE, groupsFile, scaleToTotals, SEXES, shapeThroughBands, singleYears, toBands, toGroups, yearsFromBands,
} from "./lib/scotland-base.mjs";
import { compareS201, FOUND_GAPS, readScotlandTable, TABLES } from "./lib/scotland-census.mjs";
import { scottishCouncils } from "./lib/scotland-councils.mjs";
import { parsePhsEstimates, PHS_ESTIMATES_INPUT_ID } from "./lib/scotland-estimates.mjs";

export const INPUT_IDS = Object.freeze({
  uv201a: "nrs_census2022_uv201a", uv102a: "nrs_census2022_uv102a",
  dc2101sc: "nrs_census2011_dc2101sc", dc1117sc: "nrs_census2011_dc1117sc",
  s235: "nrs_census2001_s235", s201: "nrs_census2001_s201",
  estimates: PHS_ESTIMATES_INPUT_ID,
});

/**
 * Persons by which the groups of UV201a may differ from everyone in UV102a, by council, sex
 * and band. This is the largest gap found in the two files held, on 31 December 2026, and
 * not a limit NRS gives. The 2011 and 2001 tables are allowed none.
 */
export const SCALING_LIMIT = Object.freeze({ 2022: 19, 2011: 0, 2001: 0 });

const CENSUS_DAY = { 2001: "2001-04-29", 2011: "2011-03-27", 2022: "2022-03-20" };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const sha = (b) => createHash("sha256").update(b).digest("hex");

/** The bytes of a held input, from the checkout or the store. Stops if missing or changed. */
export function openInput(manifest, id) {
  const input = manifest.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`${id} is not in data/model/INPUTS.json`);
  const file = [path.resolve(input.path), heldPath(manifest, input)].find((p) => existsSync(p));
  if (!file) throw new Error(`input missing: ${input.path} (${input.obtained})`);
  const bytes = readFileSync(file);
  if (sha(bytes) !== input.sha256) throw new Error(`${input.path}: sha256 ${sha(bytes)} is not the ${input.sha256} in INPUTS.json`);
  return { bytes, input };
}

export function readInputs(manifest = loadManifest()) {
  const d = {}, sources = {};
  for (const [key, id] of Object.entries(INPUT_IDS)) {
    const { bytes, input } = openInput(manifest, id);
    const text = bytes.toString("utf8");
    d[key] = key === "estimates"
      ? Object.fromEntries([2001, 2011, 2022].map((y) => [y, parsePhsEstimates(text, y).councils]))
      : readScotlandTable(key, text, { tolerance: FOUND_GAPS[key] ?? 0 });
    sources[key] = { id, file: input.path, sha256: input.sha256, publisher: input.publisher, title: input.title, table: TABLES[key]?.table ?? "Council Area (2019) Population Estimates", edition: input.edition };
  }
  return { d, sources };
}

/** One census, fitted to single years by printed category and added up to each list of groups. */
export function buildCensus(d, year) {
  const councils = [...scottishCouncils().keys()].sort();
  const table = d[GROUP_TABLE[year]], bands = toBands(table.ageBands), codes = table.ethnicCodes;
  const estimate = (c, s) => d.estimates[year].get(c)[s][year];
  const everyoneTable = { 2022: d.uv102a, 2011: d.dc1117sc }[year];
  const printed = {}, ages = {}, fitted = {}, gaps = [];
  for (const c of councils) {
    const rec = table.councils.get(c);
    printed[c] = Object.fromEntries(codes.map((e) => [e, Object.fromEntries(SEXES.map((s) => [s, table.ageBands.map((b) => rec[s][b.key][e])]))]));
    ages[c] = Object.fromEntries(SEXES.map((s) => {
      const where = `${year} ${c} ${s}`;
      return [s, everyoneTable
        ? singleYears(everyoneTable.councils.get(c)[s], everyoneTable.ageBands, estimate(c, s), where)
        : yearsFromBands(table.ageBands.map((b) => table.everyone.get(c)[s][b.key]), bands, estimate(c, s), where)];
    }));
    // A band total rebuilt from split years is a hair off its count, so it is rounded back.
    const totals = Object.fromEntries(SEXES.map((s) => [s, bandTotals(ages[c][s], bands).map((v) => Math.round(v))]));
    const { scaled, gaps: g } = scaleToTotals(printed[c], totals, bands, { limit: SCALING_LIMIT[year], where: `${year} ${c}` });
    fitted[c] = scaled;
    gaps.push(...g);
  }
  const everyone = Object.fromEntries(SEXES.map((s) => [s, AGES.map((a) => sum(councils.map((c) => ages[c][s][a])))]));
  const scotlandShapes = Object.fromEntries(codes.map((e) => [e, Object.fromEntries(SEXES.map((s) => [s, shapeThroughBands(bands.map((_, i) => sum(councils.map((c) => fitted[c][e][s][i]))), bands, everyone[s])]))]));
  const cells = {};
  let largestAgeGap = 0;
  for (const c of councils) {
    const fit = fitCouncil({ counts: fitted[c], ages: ages[c], scotlandShapes, bands });
    cells[c] = fit.cells;
    largestAgeGap = Math.max(largestAgeGap, fit.largestAgeGap);
  }
  const biggest = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
  const areasFor = (groups) => {
    checkMembers(groups, year);
    const areas = Object.fromEntries(councils.map((c) => [c, toGroups(cells[c], groups, year)]));
    return { areas, check: assertBase(areas, { councils, groups, year, ages, bandCounts: fitted, bands, where: `${year} base` }) };
  };
  return {
    year, councils, printed, ages, cells, areasFor,
    checks: {
      groupsAgainstEveryone: { cells: gaps.length, equal: gaps.filter((g) => g.gap === 0).length, largestGap: biggest.gap, at: biggest.gap ? biggest.at : null, limit: SCALING_LIMIT[year] },
      largestAgeGapAfterFit: largestAgeGap,
    },
  };
}

/** How far each council's fitted group totals are from the total UV201a prints for the group. */
export function groupTotalGaps(d, b22) {
  const rows = b22.councils.flatMap((c) => d.uv201a.ethnicCodes.map((e) => {
    const base = sum(SEXES.flatMap((s) => b22.cells[c][e][s])), printed = d.uv201a.printedTotal(c, "T", "T", e);
    return { council: c, category: e, base, printed, gap: Math.abs(base - printed), points: (Math.abs(base - printed) / d.uv201a.printedTotal(c, "T", "T", "T")) * 100 };
  }));
  const top = (k) => { const r = rows.reduce((a, b) => (b[k] > a[k] ? b : a)); return { ...r, base: Math.round(r.base * 10) / 10, gap: Math.round(r.gap * 10) / 10, points: Math.round(r.points * 1000) / 1000 }; };
  return { compared: rows.length, largestInPersons: top("gap"), largestInPointsOfTheCouncil: top("points") };
}

const FITTED = "FITTED. Every figure for a group at a single year of age is modelled by iterative proportional fitting. NRS publishes these groups in age bands only. Never publish one as a count.";
const SHAPE = "Inside a band White Scottish starts from everyone's single years in the council, and each other category from a straight line through its own bands for Scotland; from age 75 all start from everyone's.";
const METHOD = {
  2022: (b) => `UV201a gives twenty age bands. NRS changes the cells of each table separately to protect people, so they are first scaled to UV102a in each council, sex and band (${b.checks.groupsAgainstEveryone.largestGap} persons at most, found in these files and not a limit NRS gives), then fitted to UV102a's single years, which run to 84. Everyone aged 85 to 89 by single year, and 90 and over, is not in the census table: UV102a's 85 and over is split with the shape of NRS's mid-2022 estimate. ${SHAPE}`,
  2011: () => `DC2101SC gives twenty age bands, which are kept exactly, fitted to DC1117SC's single years, which run to 84. DC1117SC's 85 to 89 is split into years with the shape of NRS's mid-2011 estimate; 90 and over is its 90 to 94 and 95 and over. ${SHAPE}`,
  2001: () => `S235 gives twenty-three age bands, which are kept exactly. No 2001 census table by single year of age is held, so EVERYONE'S single years are fitted too: S235's own total for each sex and band, with the shape of NRS's mid-2001 estimate inside it. ${SHAPE}`,
};

/** The files of the input contract, in memory. */
export function buildFiles(d, sources) {
  const b = Object.fromEntries([2001, 2011, 2022].map((y) => [y, buildCensus(d, y)]));
  const used = { 2001: ["s235", "estimates"], 2011: ["dc2101sc", "dc1117sc", "estimates"], 2022: ["uv201a", "uv102a", "estimates"] };
  const finished = {};
  const census = (stage, year, groups) => {
    const { areas, check } = b[year].areasFor(groups);
    finished[`${stage} ${year}`] = check;
    return {
      nation: "scotland", year, censusDay: CENSUS_DAY[year], coverage: "councils", fitted: true,
      ethnicGroups: groups.map((g) => g.code), ages: [...AGES], areas,
      ageMethod: `${FITTED} ${METHOD[year](b[year])}`,
      recoded: {},
      ...(year === 2001 ? {
        geography: "Final council area/LAD, as S235 prints it (Council Area 2003 on the census search page)",
        geographyNote: "The table prints names and no codes. All 32 names are today's councils, but Fife, Perth and Kinross, Glasgow City and North Lanarkshire had small boundary changes in 2018 and 2019, so those four are not exactly today's areas. See docs/model/SCOTLAND_INPUTS.md.",
        printedAreas: [...d.s235.printedNames].sort().map(([council, name]) => ({ name, council })),
      } : {}),
      sources: used[year].map((k) => sources[k]),
    };
  };
  const files = {
    "forecast/groups.json": groupsFile(FORECAST_GROUPS, [2011, 2022]),
    "forecast/census_2011.json": census("forecast", 2011, FORECAST_GROUPS),
    "forecast/census_2022.json": census("forecast", 2022, FORECAST_GROUPS),
    "backtest/groups.json": groupsFile(BACKTEST_GROUPS, [2001, 2011, 2022]),
    "backtest/census_2001.json": census("backtest", 2001, BACKTEST_GROUPS),
    "backtest/census_2011.json": census("backtest", 2011, BACKTEST_GROUPS),
    "backtest/census_2022.json": census("backtest", 2022, BACKTEST_GROUPS),
  };
  return { files, b, finished };
}

/** Persons in Scotland by printed category: the 32 councils' printed totals, added up. */
export function printedByCategory(d, year) {
  const t = d[GROUP_TABLE[year]];
  return Object.fromEntries(TABLES[GROUP_TABLE[year]].categories.map(([code, label]) => [label, sum([...t.councils.keys()].map((c) => t.printedTotal(c, "T", "T", code)))]));
}

/** S235's council totals beside the mid-2001 estimates: two dates and two bases, compared and never adjusted. */
export function against2001Estimates(d) {
  return Object.fromEntries([...d.s235.councils.keys()].map((c) => {
    const census = d.s235.printedTotal(c, "T", "T", "T"), rec = d.estimates[2001].get(c), midYear = sum(rec.M[2001]) + sum(rec.F[2001]);
    return [c, { name: d.s235.printedNames.get(c), census, midYear, difference: midYear - census, percent: Math.round(((midYear - census) / census) * 1e4) / 100 }];
  }));
}

/** Councils where a broad group of the back-test has fewer people than the floor, from UV201a as printed. */
function underFloor(d) {
  const broad = {};
  for (const g of BACKTEST_GROUPS) (broad[g.broad] ??= []).push(...g.members[2022]);
  return Object.fromEntries(Object.entries(broad).map(([k, members]) => [k, [...d.uv201a.councils.keys()].filter((c) => sum(members.map((m) => d.uv201a.printedTotal(c, "T", "T", m))) < FLOOR).length]));
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
  const outDir = path.resolve(flag("out-dir", "data/model/nations/scotland")), recordPath = path.resolve(flag("record", "docs/model/scotland-base-record.json"));
  const { d, sources } = readInputs();
  const s201 = compareS201(d.s201, d.s235);
  if (s201.largest !== 0) throw new Error(`S201 differs from the sums of S235 by up to ${s201.largest} (${s201.at})`);
  const { files, b, finished } = buildFiles(d, sources);
  for (const name of Object.keys(files)) {
    const p = path.join(outDir, name);
    if (existsSync(p) && lstatSync(p).isSymbolicLink()) throw new Error(`refusing to write through a symlink: ${p}`);
  }
  const outputs = {};
  for (const [name, doc] of Object.entries(files)) {
    const text = JSON.stringify(doc);
    mkdirSync(path.dirname(path.join(outDir, name)), { recursive: true });
    writeFileSync(path.join(outDir, name), text);
    outputs[name] = { sha256: sha(text), bytes: Buffer.byteLength(text) };
  }
  const names = (year) => Object.fromEntries([...d[GROUP_TABLE[year]].printedNames].sort());
  const record = {
    script: "scripts/model/build_scotland_base.mjs",
    note: "Written by the build after every check passed. The outputs are gitignored; this record is committed. Group figures by single year of age are fitted, not counted.",
    sources: Object.values(sources),
    outputs,
    tableChecks: Object.fromEntries(Object.keys(TABLES).map((k) => [k, d[k].checks])),
    s201AgainstS235: s201,
    fitChecks: Object.fromEntries([2001, 2011, 2022].map((y) => [y, b[y].checks])),
    finishedFiles: finished,
    fittedGroupTotalsAgainstUv201a: groupTotalGaps(d, b[2022]),
    councilNamesAsPrinted: { 2001: names(2001), 2011: names(2011), 2022: names(2022) },
    councilTotals2001AgainstMid2001: against2001Estimates(d),
    personsByPrintedCategory: Object.fromEntries([2001, 2011, 2022].map((y) => [y, printedByCategory(d, y)])),
    councilsUnderTheFloorByBroadGroup2022: underFloor(d),
  };
  writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
  for (const [name, o] of Object.entries(outputs)) console.log(`${name}  ${o.sha256}  ${o.bytes} bytes`);
  console.log(JSON.stringify({ s201, fit: record.fitChecks, totals: record.fittedGroupTotalsAgainstUv201a, floor: record.councilsUnderTheFloorByBroadGroup2022, persons: record.personsByPrintedCategory, finished }, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
