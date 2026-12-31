#!/usr/bin/env node
/**
 * Build Northern Ireland's base files for the UK model. Runs no projection.
 *
 *   node scripts/model/build_ni_base.mjs [--out-dir data/model/nations/northern-ireland]
 *                                        [--record docs/model/ni-base-record.json]
 *
 * Reads the NISRA files named in data/model/INPUTS.json (from the checkout if they are linked,
 * otherwise from the store), checks every sha256, and writes the files that
 * docs/model/UK_NATION_INPUT_CONTRACT.md asks for, all gitignored:
 *
 *   forecast/groups.json, census_2011.json, census_2021.json     11 districts
 *   backtest/groups.json, census_2001.json                       Northern Ireland as a whole
 *   backtest/census_2011.json, census_2021.json                  11 districts
 *   council_projections.json                                     11 districts, mid-2022 to mid-2047
 *
 * and a small record of every source and check, which is committed. The forecast and the
 * back-test use the same ten groups, because those are the ones all three censuses allow.
 *
 * EVERY GROUP FIGURE BY SINGLE YEAR IS FITTED, not counted; lib/ni-base.mjs says how. The
 * files say so themselves (`fitted`, `ageMethod`). Do not publish one as a count.
 *
 * Nothing is written unless every check passes. What must hold:
 *   2021  DT-0035 within PERTURBATION_LIMIT persons of C21002LGD in every district, sex and
 *         band, and of C21005LGD for every district and group (NISRA perturbs each table
 *         on its own, so they cannot be equal); the finished groups equal C21002LGD; the
 *         districts within the same limit of C21002NI and C21005NI in every sex and band.
 *   2011  no allowance: CT0156NI adds up, equals QS103NILGD in every band and KS201NILGD in
 *         every group, and its districts sum to DC2101NI for Northern Ireland in every cell.
 *   2001  no allowance: S303's parts equal its own totals (small counts are adjusted, but it adds up).
 *   Projections  no allowance: districts sum to Northern Ireland in every cell.
 */
import { ipfCell } from "./lib/rm032-fallback.mjs";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";
import { readPrincipal } from "./build_uk_national_totals.mjs";
import { unzipMember } from "./lib/control-totals-sources.mjs";
import { heldPath, loadManifest } from "./lib/inputs.mjs";
import {
  AGES, BANDS_2001, BANDS_2011, BANDS_2021, CATEGORIES_2011, CATEGORIES_2021, GROUP_CODES, LAYOUT_2001, LAYOUT_2011, NI_CODE, NI_DISTRICTS, SEXES, TEN_GROUPS,
  assertBase, bandTotals, groupsFile, checkDistrictsSum, checkHeadings, checkSheetAddsUp, fitArea, fitSexByAge, readDistrictProjections, readDt0035, readEthnicSheet, readJsonStat, scaleToTotals,
  shapeThroughBands, toBaseShape, toTenGroups,
} from "./lib/ni-base.mjs";

/**
 * Persons by which two Census 2021 tables may differ in one total. Set on 31 December 2026
 * after reading the files, where the largest difference is 7; a wrong file misses by far more.
 */
export const PERTURBATION_LIMIT = 10;

/** The held inputs. */
export const INPUT_IDS = {
  dt0035: "nisra_census2021_dt0035",
  ages2021: "nisra_census2021_c21002lgd",
  ages2021ni: "nisra_census2021_c21002ni",
  groups2021: "nisra_census2021_c21005lgd",
  groups2021ni: "nisra_census2021_c21005ni",
  ct0156: "nisra_census2011_ct0156ni",
  dc2101: "nisra_census2011_dc2101ni",
  ages2011: "nisra_census2011_qs103nilgd",
  groups2011: "nisra_census2011_ks201nilgd",
  s303: "nisra_census2001_s303",
  mye: "nisra_mye01t09",
  projections: "nisra_ppmy01t06",
  npp: "ons_npp_2024_northern_ireland_zip",
};

const TABLES = {
  nisra_census2021_dt0035: "DT-0035", nisra_census2021_c21002lgd: "C21002LGD", nisra_census2021_c21002ni: "C21002NI", nisra_census2021_c21005lgd: "C21005LGD", nisra_census2021_c21005ni: "C21005NI",
  nisra_census2011_ct0156ni: "CT0156NI", nisra_census2011_dc2101ni: "DC2101NI", nisra_census2011_qs103nilgd: "QS103NILGD", nisra_census2011_ks201nilgd: "KS201NILGD",
  nisra_census2001_s303: "S303", nisra_mye01t09: "MYE01T09", nisra_ppmy01t06: "PPMY01T06", ons_npp_2024_northern_ireland_zip: "Population (principal projection workbook)",
};

const sum = (a) => a.reduce((x, y) => x + y, 0);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const add = (rows) => AGES.map((a) => sum(rows.map((r) => r[a])));

/** The bytes of a held input: from the checkout, else the store. Stops if missing or changed. */
export function openInput(manifest, id) {
  const input = manifest.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`${id} is not in data/model/INPUTS.json`);
  const file = [path.resolve(input.path), heldPath(manifest, input)].find((p) => existsSync(p));
  if (!file) throw new Error(`input missing: ${input.path} (${input.obtained ?? "see INPUTS.json"})`);
  const bytes = readFileSync(file);
  if (sha(bytes) !== input.sha256) throw new Error(`${input.path}: sha256 ${sha(bytes).slice(0, 12)}... is not the ${input.sha256.slice(0, 12)}... in INPUTS.json`);
  return { file, bytes, input };
}

const sheetRows = (wb, name, where) => {
  if (!wb.Sheets[name]) throw new Error(`${where}: no sheet "${name}"`);
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true });
};
const readSheet = (wb, name, layout, where, allowance = 0) => {
  const rows = sheetRows(wb, name, where);
  checkHeadings(rows, layout, where);
  const sheet = readEthnicSheet(rows, { ...layout, where });
  return { sheet, largestGap: checkSheetAddsUp(sheet, where, allowance) };
};

/** Everyone by sex and single year, ages past 90 added to 90. */
function peopleByAge(table, at, { ageDim, sexDim, sexCodes }) {
  const out = {};
  for (const s of SEXES) {
    out[s] = new Array(91).fill(0);
    for (const code of table.codes(ageDim)) {
      if (code === "All") continue;
      out[s][Math.min(90, parseInt(code, 10))] += table.get({ ...at, [ageDim]: code, ...(sexDim ? { [sexDim]: sexCodes[s] } : {}) });
    }
  }
  return out;
}

/** Each group's shape for Northern Ireland, drawn through its bands summed over the areas. */
function nationShapes(countsByArea, bands, everyone) {
  const areas = Object.values(countsByArea);
  return Object.fromEntries(Object.keys(areas[0]).map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, shapeThroughBands(bands.map((_, i) => sum(areas.map((x) => x[c][s][i]))), bands, everyone[s])]))]));
}

/** Read every file. Kept apart from the build so the tests can read the same way. */
export function readInputs(manifest = loadManifest()) {
  const sources = [];
  const open = (id) => {
    const got = openInput(manifest, id);
    const { path: file, publisher, title, sourceUrl, sha256, bytes, edition } = got.input;
    sources.push({ id, file, sha256, bytes, publisher, title, table: TABLES[id], edition: edition ?? "2024-based", sourceUrl });
    return got;
  };
  const table = (id) => readJsonStat(JSON.parse(open(id).bytes.toString("utf8")), id);
  const I = INPUT_IDS;
  const d = {
    dt0035: readDt0035(open(I.dt0035).bytes.toString("utf8")),
    ages2021: table(I.ages2021), ages2021ni: table(I.ages2021ni), groups2021: table(I.groups2021), groups2021ni: table(I.groups2021ni),
    ages2011: table(I.ages2011), groups2011: table(I.groups2011), mye: table(I.mye), projections: table(I.projections),
  };
  const ct = XLSX.read(open(I.ct0156).bytes);
  d.ct0156 = Object.fromEntries(NI_DISTRICTS.map((c) => [c, readSheet(ct, c, LAYOUT_2011, `CT0156NI ${c}`).sheet]));
  d.dc2101 = readSheet(XLSX.read(unzipMember(open(I.dc2101).file, "DC2101NI (a)/NI/DC2101NI.xls")), "DC2101NI", LAYOUT_2011, "DC2101NI").sheet;
  const s303 = readSheet(XLSX.read(unzipMember(open(I.s303).file, "s303_ni_level.xls")), "S303", LAYOUT_2001, "S303");
  d.s303 = s303.sheet;
  d.s303Gap = s303.largestGap;
  d.npp = readPrincipal(open(I.npp).file, "Northern Ireland");
  return { d, sources };
}

/** Compare two published totals; stop past the limit, otherwise add the difference to a tally. */
function tally(limit, where) {
  const t = { cells: 0, equal: 0, largestGap: 0, limit };
  return {
    t,
    check(got, want, what) {
      const gap = Math.abs(got - want);
      if (!(gap <= limit)) throw new Error(`${where}: ${what}: ${got} against ${want}, more than ${limit} apart`);
      t.cells += 1;
      if (gap === 0) t.equal += 1;
      t.largestGap = Math.max(t.largestGap, gap);
    },
  };
}

export function build2021(d) {
  const { counts, names } = d.dt0035;
  const sexCodes = { M: "2", F: "1" };
  const opts = { ageDim: "AGE_SYOA", sexDim: "UR_SEX", sexCodes };
  if (d.ages2021.label("UR_SEX", "1") !== "Female") throw new Error("C21002LGD: sex code 1 is not Female");
  const ages = Object.fromEntries(NI_DISTRICTS.map((c) => [c, peopleByAge(d.ages2021, { LGD2014: c }, opts)]));
  const nation = peopleByAge(d.ages2021ni, { NI: NI_CODE }, opts);

  const groupTotals = tally(PERTURBATION_LIMIT, "DT-0035 against C21005LGD");
  const groupNation = tally(PERTURBATION_LIMIT, "C21005LGD against C21005NI");
  CATEGORIES_2021.forEach((cat, i) => {
    const eth = String(i + 1);
    if (d.groups2021.label("ETHNIC_GROUP_INTERMEDIATE", eth) !== cat.label) throw new Error(`C21005LGD: category ${eth} is not ${cat.label}`);
    const at = (c) => d.groups2021.get({ LGD2014: c, ETHNIC_GROUP_INTERMEDIATE: eth });
    for (const c of NI_DISTRICTS) groupTotals.check(sum(counts[c][cat.code].M) + sum(counts[c][cat.code].F), at(c), `${c} ${cat.label}`);
    groupNation.check(sum(NI_DISTRICTS.map(at)), d.groups2021ni.get({ ETHNIC_GROUP_INTERMEDIATE: eth }), cat.label);
  });

  const everyone = { M: add(NI_DISTRICTS.map((c) => ages[c].M)), F: add(NI_DISTRICTS.map((c) => ages[c].F)) };
  const shapes = nationShapes(counts, BANDS_2021, everyone);
  const byCategory = {}, areas = {}, fit = {};
  let largestScale = 0;
  for (const c of NI_DISTRICTS) {
    const totals = Object.fromEntries(SEXES.map((s) => [s, bandTotals(ages[c][s], BANDS_2021)]));
    const { scaled, largest } = scaleToTotals(counts[c], totals, BANDS_2021, { limit: PERTURBATION_LIMIT, where: `DT-0035 ${c}` });
    largestScale = Math.max(largestScale, largest);
    const { cells, largestAgeGap } = fitArea({ counts: scaled, ages: ages[c], nationShapes: shapes, bands: BANDS_2021 });
    byCategory[c] = toBaseShape(cells);
    areas[c] = toBaseShape(toTenGroups(cells, CATEGORIES_2021));
    fit[c] = { largestBandScaling: largest, largestAgeGap };
  }
  const where = "2021 base";
  const opt = { codes: NI_DISTRICTS, published: ages, bands: BANDS_2021, nation, nationLimit: PERTURBATION_LIMIT, where };
  const finished = assertBase(areas, { ...opt, groups: [...GROUP_CODES] });
  assertBase(byCategory, { ...opt, groups: CATEGORIES_2021.map((c) => c.code) });
  return {
    names, areas, byCategory, fit, ages, nation,
    checks: {
      dt0035AgainstC21002: { largestGap: largestScale, limit: PERTURBATION_LIMIT, cells: NI_DISTRICTS.length * BANDS_2021.length * 2 },
      dt0035AgainstC21005: groupTotals.t,
      districtGroupsAgainstC21005NI: groupNation.t,
      finishedBase: finished,
    },
  };
}

export function build2011(d) {
  const ages = {}, areas = {}, byCategory = {}, fit = {};
  const bandCheck = tally(0, "CT0156NI against QS103NILGD");
  const groupCheck = tally(0, "CT0156NI against KS201NILGD");
  const nationCheck = tally(0, "CT0156NI districts against DC2101NI");
  const ageNation = tally(0, "QS103NILGD districts against Northern Ireland");
  const persons = (code) => peopleByAge(d.ages2011, { LGD2014: code }, { ageDim: "AGE_SYOA_102" }).M;
  const ksLabels = { BCA: "Black Caribbean", BAF: "Black African", BLO: "Black other" };
  const ksCodes = Object.fromEntries(d.groups2011.codes("ETHNIC_GROUP_AGG13").map((k) => [d.groups2011.label("ETHNIC_GROUP_AGG13", k), k]));

  for (const c of NI_DISTRICTS) {
    const sheet = d.ct0156[c];
    const p = persons(c);
    bandTotals(p, BANDS_2011).forEach((v, i) => bandCheck.check(sheet.P.all[i], v, `${c} band ${i + 1}`));
    for (const cat of CATEGORIES_2011) {
      const k = ksCodes[ksLabels[cat.code] ?? cat.label];
      groupCheck.check(sheet.P.total.byCode[cat.code], d.groups2011.get({ LGD2014: c, ETHNIC_GROUP_AGG13: k }), `${c} ${cat.label}`);
    }
    // QS103NILGD gives both sexes together. The mid-2011 estimates give the split by age to start from.
    const shape = peopleByAge(d.mye, { "TLIST(A1)": "2011", LGD2014: c }, { ageDim: "Age", sexDim: "Sex", sexCodes: { M: "2", F: "1" } });
    ages[c] = fitSexByAge(p, { M: sheet.M.all, F: sheet.F.all }, shape, BANDS_2011);
  }
  for (const key of ["M", "F"]) for (const cat of CATEGORIES_2011) BANDS_2011.forEach((_, i) => {
    nationCheck.check(sum(NI_DISTRICTS.map((c) => d.ct0156[c][key].counts[cat.code][i])), d.dc2101[key].counts[cat.code][i], `${key} ${cat.label} band ${i + 1}`);
  });
  const nationPersons = persons(NI_CODE);
  add(NI_DISTRICTS.map(persons)).forEach((v, a) => ageNation.check(v, nationPersons[a], `age ${a}`));

  const counts = Object.fromEntries(NI_DISTRICTS.map((c) => [c, Object.fromEntries(CATEGORIES_2011.map((k) => [k.code, { M: d.ct0156[c].M.counts[k.code], F: d.ct0156[c].F.counts[k.code] }]))]));
  const everyone = { M: add(NI_DISTRICTS.map((c) => ages[c].M)), F: add(NI_DISTRICTS.map((c) => ages[c].F)) };
  const shapes = nationShapes(counts, BANDS_2011, everyone);
  for (const c of NI_DISTRICTS) {
    const { cells, largestAgeGap } = fitArea({ counts: counts[c], ages: ages[c], nationShapes: shapes, bands: BANDS_2011 });
    byCategory[c] = toBaseShape(cells);
    areas[c] = toBaseShape(toTenGroups(cells, CATEGORIES_2011));
    fit[c] = { largestSexSplitGap: ages[c].largestAgeGap, largestAgeGap };
  }
  // Northern Ireland's published row by sex and band is DC2101NI's; put on single years only to share assertBase.
  const nation = Object.fromEntries(SEXES.map((s) => [s, AGES.map((a) => {
    const i = BANDS_2011.findIndex((b) => b.from === a);
    return i >= 0 ? d.dc2101[s].all[i] : 0;
  })]));
  const opt = { codes: NI_DISTRICTS, published: ages, bands: BANDS_2011, nation, nationLimit: 0, where: "2011 base" };
  const finished = assertBase(areas, { ...opt, groups: [...GROUP_CODES] });
  assertBase(byCategory, { ...opt, groups: CATEGORIES_2011.map((c) => c.code) });
  // The sex split is fitted, so also hold the finished bands to the counts CT0156NI prints.
  const printed = tally(0.01, "2011 base against CT0156NI");
  for (const c of NI_DISTRICTS) for (const s of SEXES) BANDS_2011.forEach((b, i) => {
    for (const k of CATEGORIES_2011) {
      let v = 0;
      for (let a = b.from; a <= b.to; a++) v += byCategory[c][k.code][s][a];
      printed.check(v, counts[c][k.code][s][i], `${c} ${k.label} ${s} band ${i + 1}`);
    }
  });
  return {
    areas, byCategory, fit, ages,
    checks: { ct0156AgainstQs103: bandCheck.t, ct0156AgainstKs201: groupCheck.t, ct0156DistrictsAgainstDc2101: nationCheck.t, qs103DistrictsAgainstNation: ageNation.t, finishedBandsAgainstCt0156: { cells: printed.t.cells, largestGap: printed.t.largestGap }, finishedBase: finished },
  };
}

/** Northern Ireland as a whole in 2001, from S303. */
export function buildBacktest(d) {
  const shape = peopleByAge(d.mye, { "TLIST(A1)": "2001", LGD2014: NI_CODE }, { ageDim: "Age", sexDim: "Sex", sexCodes: { M: "2", F: "1" } });
  const counts = Object.fromEntries(CATEGORIES_2011.map((k) => [k.code, { M: d.s303.M.counts[k.code], F: d.s303.F.counts[k.code] }]));
  // Everyone's single years: the mid-2001 estimate inside each band, held to S303's printed total.
  const ages = Object.fromEntries(SEXES.map((s) => {
    const have = bandTotals(shape[s], BANDS_2001);
    return [s, AGES.map((a) => {
      const i = BANDS_2001.findIndex((b) => a >= b.from && a <= b.to);
      return (shape[s][a] * d.s303[s].all[i]) / have[i];
    })];
  }));
  const { scaled, largest } = scaleToTotals(counts, { M: d.s303.M.all, F: d.s303.F.all }, BANDS_2001, { limit: 0, where: "S303" });
  const shapes = nationShapes({ [NI_CODE]: counts }, BANDS_2001, ages);
  const { cells, largestAgeGap } = fitArea({ counts: scaled, ages, nationShapes: shapes, bands: BANDS_2001 });
  const area2001 = { [NI_CODE]: toBaseShape(toTenGroups(cells, CATEGORIES_2011)) };
  const finished = assertBase(area2001, { codes: [NI_CODE], groups: [...GROUP_CODES], published: { [NI_CODE]: ages }, bands: BANDS_2001, where: "2001 base" });
  return {
    area: area2001,
    checks: { s303PartsAgainstOwnTotals: { largestGap: d.s303Gap, limit: 0 }, largestBandScaling: largest, largestAgeGap, finishedBase: finished },
  };
}

export function buildControlTotals(d) {
  const { years, districts, nation } = readDistrictProjections(d.projections);
  const sums = checkDistrictsSum(districts, nation, years);
  const persons = (rec, y) => sum(rec.M[y]) + sum(rec.F[y]);
  const againstOns = Object.fromEntries(years.filter((y) => d.npp.population.M[y]).map((y) => {
    const own = persons(nation, y), ons = persons(d.npp.population, y);
    return [y, { nisra2022Based: own, ons2024Based: ons, difference: ons - own, differencePercent: Math.round(((ons - own) / own) * 1e4) / 100 }];
  }));
  const lastEstimate = Number(d.mye.codes("TLIST(A1)").at(-1));
  const againstEstimates = Object.fromEntries(years.filter((y) => y <= lastEstimate).map((y) => {
    const est = d.mye.get({ "TLIST(A1)": String(y), LGD2014: NI_CODE, Age: "All", Sex: "All" });
    return [y, { projection: persons(nation, y), estimate: est, difference: persons(nation, y) - est }];
  }));
  return { years, districts, nation, checks: { districtsSumToNation: sums }, againstOns, againstEstimates };
}

/**
 * Northern Ireland as one area: the district bases added up, then held to NISRA's own
 * Northern Ireland row by sex and single year of age. In 2011 the districts already add up
 * to it. In 2021 they do not, because NISRA perturbs C21002LGD and C21002NI separately.
 */
export function buildNational(areas, row, bands, where) {
  const added = Object.fromEntries(GROUP_CODES.map((g) => [g, Object.fromEntries(SEXES.map((s) => [s, AGES.map((a) => sum(Object.values(areas).map((x) => x[g][s][a])))]))]));
  const counts = Object.fromEntries(GROUP_CODES.map((g) => [g, Object.fromEntries(SEXES.map((s) => [s, bandTotals(added[g][s], bands)]))]));
  const totals = Object.fromEntries(SEXES.map((s) => [s, bandTotals(row[s], bands)]));
  const { scaled, largest } = scaleToTotals(counts, totals, bands, { limit: PERTURBATION_LIMIT, where });
  // Every group, White too, starts from the districts' own sum, so only the held gap moves.
  const { cells } = ipfCell(added, scaled, row, [...GROUP_CODES], SEXES, 100, bands);
  const area = { [NI_CODE]: toBaseShape(cells) };
  const finished = assertBase(area, { codes: [NI_CODE], groups: [...GROUP_CODES], published: { [NI_CODE]: row }, bands, where });
  const all = (rec) => sum(rec.M) + sum(rec.F);
  const people = { districts: sum(GROUP_CODES.map((g) => all(added[g]))), row: all(row) };
  const byGroup = Object.fromEntries(GROUP_CODES.map((g) => [g, all(added[g])]));
  const largestShareChange = Math.max(...GROUP_CODES.map((g) => Math.abs((area[NI_CODE][g].M.total + area[NI_CODE][g].F.total) / people.row - byGroup[g] / people.districts) * 100));
  return { area, checks: { people, largestBandScaling: largest, largestShareChangePoints: largestShareChange, finishedBase: finished } };
}

/** How many district groups are small, from DT-0035 as published. */
export function smallGroups(d) {
  const out = {};
  for (const g of TEN_GROUPS) {
    const cats = CATEGORIES_2021.filter((c) => c.group === g.code).map((c) => c.code);
    const sizes = NI_DISTRICTS.map((c) => sum(cats.map((k) => sum(d.dt0035.counts[c][k].M) + sum(d.dt0035.counts[c][k].F))));
    out[g.code] = { districtsUnder500: sizes.filter((n) => n < 500).length, districtsUnder1000: sizes.filter((n) => n < 1000).length, smallest: Math.min(...sizes), largest: Math.max(...sizes) };
  }
  return out;
}

/** National files for the three censuses. 2001 is S303's Northern Ireland sheet already. */
export function buildNationalAll(b21, b11, back) {
  const row2011 = Object.fromEntries(SEXES.map((s) => [s, add(NI_DISTRICTS.map((c) => b11.ages[c][s]))]));
  return {
    2001: { area: back.area, checks: back.checks },
    2011: buildNational(b11.areas, row2011, BANDS_2011, "2011 national base"),
    2021: buildNational(b21.areas, b21.nation, BANDS_2021, "2021 national base"),
  };
}

export const FITTED_NOTE =
  "FITTED. Every figure for a group at a single year of age is modelled by iterative proportional fitting. NISRA publishes groups in age bands only. Never publish one as a count.";

/** The files of the input contract, in memory. */
export function buildFiles(d, sources) {
  const b21 = build2021(d);
  const b11 = build2011(d);
  const back = buildBacktest(d);
  const control = buildControlTotals(d);
  const national = buildNationalAll(b21, b11, back);
  const from = (...keys) => keys.map((k) => sources.find((x) => x.id === INPUT_IDS[k]));
  const census = (year, censusDay, coverage, areas, method, used, extra = {}) => ({
    nation: "northern-ireland",
    year,
    censusDay,
    coverage,
    fitted: true,
    ethnicGroups: [...GROUP_CODES],
    ages: [...AGES],
    areas,
    ageMethod: `${FITTED_NOTE} ${method}`,
    recoded: {},
    ...extra,
    sources: from(...used),
  });
  const SHAPE = "Inside a band White starts from everyone's single years in the district, and each other group from a straight line through its own bands for Northern Ireland; from age 75 all start from everyone's.";
  const c2021 = census(2021, "2021-03-21", "councils", b21.areas,
    `DT-0035 gives nineteen age bands. They are first scaled to C21002LGD in each district, sex and band, because NISRA perturbs each table on its own (${b21.checks.dt0035AgainstC21002.largestGap} persons at most), then fitted to its single years. ${SHAPE}`, ["dt0035", "ages2021"]);
  const c2011 = census(2011, "2011-03-27", "councils", b11.areas,
    `CT0156NI gives sixteen age bands, which are kept exactly. Everyone's single years are QS103NILGD's, which gives both sexes together, split between the sexes with CT0156NI's totals and the shape of the mid-2011 estimates (MYE01T09). ${SHAPE}`, ["ct0156", "ages2011", "mye"]);
  const c2001 = census(2001, "2001-04-29", "nation", back.area,
    `S303 gives fourteen age bands, which are kept exactly. Everyone's single years take the shape of the mid-2001 estimate (MYE01T09) inside each band. ${SHAPE}`, ["s303", "mye"],
    { councilTotals: null, councilTotalsNote: "Not held. NISRA lists ethnic group on the 11 districts for 2001 (KS06) only as an xlsx on nisra.gov.uk, which its robots.txt disallows for all agents, so it has to be downloaded in a browser." });
  const files = {
    "forecast/groups.json": groupsFile([2011, 2021]),
    "forecast/census_2011.json": c2011,
    "forecast/census_2021.json": c2021,
    "backtest/groups.json": groupsFile([2001, 2011, 2021]),
    "backtest/census_2001.json": c2001,
    "backtest/census_2011.json": c2011,
    "backtest/census_2021.json": c2021,
    "council_projections.json": {
      nation: "northern-ireland",
      publisher: "Northern Ireland Statistics and Research Agency",
      title: "Mid-2022 based Population Projections, by Local Government District, single year of age and sex (table PPMY01T06)",
      edition: "2022-based",
      variant: "principal",
      variantNote: "NISRA publishes one set of district projections and the table does not name a variant.",
      years: control.years,
      ages: [...AGES],
      areas: control.districts,
      sources: from("projections"),
    },
    "national/groups.json": groupsFile([2001, 2011, 2021]),
    "national/census_2001.json": c2001,
    "national/census_2011.json": census(2011, "2011-03-27", "nation", national[2011].area,
      `The 11 district bases added up. They already equal NISRA's Northern Ireland row (DC2101NI by sex and band, QS103NILGD by single year). ${c2011.ageMethod.slice(FITTED_NOTE.length + 1)}`, ["ct0156", "dc2101", "ages2011", "mye"]),
    "national/census_2021.json": census(2021, "2021-03-21", "nation", national[2021].area,
      `The 11 district bases added up, then scaled to NISRA's own Northern Ireland row (C21002NI) by sex and band, ${Math.round(national[2021].checks.largestBandScaling)} persons at most, and fitted to its single years. ${c2021.ageMethod.slice(FITTED_NOTE.length + 1)}`, ["dt0035", "ages2021", "ages2021ni"]),
  };
  return { files, b21, b11, back, control, national };
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const outDir = path.resolve(flag("out-dir", "data/model/nations/northern-ireland"));
  const recordPath = path.resolve(flag("record", "docs/model/ni-base-record.json"));

  const { d, sources } = readInputs();
  const { files, b21, b11, back, control, national } = buildFiles(d, sources);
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
  const byGroup = (areas) => Object.fromEntries(GROUP_CODES.map((g) => [g, Math.round(sum(Object.values(areas).map((x) => x[g].M.total + x[g].F.total)))]));
  const record = {
    script: "scripts/model/build_ni_base.mjs",
    note: "Written by the build after every check passed. The outputs (data/model/nations/northern-ireland/) are gitignored; this record is what is committed. Group figures by single year of age are fitted, not counted.",
    sources,
    outputs,
    groups: TEN_GROUPS,
    checks: { census2021: b21.checks, census2011: b11.checks, census2001: back.checks, controlTotals: control.checks, national2011: national[2011].checks, national2021: national[2021].checks },
    northernIrelandByGroup: { 2001: byGroup(back.area), 2011: byGroup(b11.areas), 2021: byGroup(b21.areas) },
    smallGroups2021: smallGroups(d),
    controlTotals: { againstOns2024Based: control.againstOns, againstEstimates: control.againstEstimates },
  };
  mkdirSync(path.dirname(recordPath), { recursive: true });
  writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
  for (const [name, o] of Object.entries(outputs)) console.log(`${name}  ${o.sha256}  ${o.bytes} bytes`);
  console.log(JSON.stringify(record.checks, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
