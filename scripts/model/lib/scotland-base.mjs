/**
 * Scotland's census bases for the UK model: which groups, and how the age bands of the
 * ethnic group tables are split into single years. Pure functions; the files are read and
 * written by scripts/model/build_scotland_base.mjs.
 *
 * NRS publishes ethnic group by sex by age for councils in bands only, so every figure for
 * a group at a single year of age made here is FITTED, not counted. The method is the one
 * the repo uses for authorities ONS withholds (iterative proportional fitting, ipfCell in
 * lib/rm032-fallback.mjs): the bands of each group and everyone's single years, by sex, are
 * met together, the bands last.
 *
 * WHERE THE SHAPE INSIDE A BAND COMES FROM
 * White Scottish starts from the council's own single years for everyone. Every other group
 * starts from a straight line through its own bands for Scotland as a whole, never from a
 * council, where most cells are tiny. From age 75 every group starts from everyone's shape,
 * because the top bands are too wide or too thin to draw a line through. This is the rule
 * Northern Ireland's build follows (lib/ni-base.mjs, on its own branch when this was
 * written, which is why the line is drawn in both files).
 *
 * The fit runs on the categories as printed and is then added up to the merged groups.
 */
import { ipfCell } from "./rm032-fallback.mjs";
import { TABLES } from "./scotland-census.mjs";

export const SEXES = Object.freeze(["M", "F"]);
export const AGES = Object.freeze(Array.from({ length: 91 }, (_, i) => i));
/** From this age every group starts from everyone's shape. */
export const EVERYONE_FROM = 75;
/** Persons allowed for where the fit stopped. */
export const FIT_TOLERANCE = 0.01;

const sum = (a) => a.reduce((x, y) => x + y, 0);
export const bandTotals = (row, bands) => bands.map((b) => sum(row.slice(b.from, b.to + 1)));

// --- Groups -------------------------------------------------------------------------------

/** The table each census year's groups come from. */
export const GROUP_TABLE = Object.freeze({ 2001: "s235", 2011: "dc2101sc", 2022: "uv201a" });

const G = (code, label, broad, uk, members, note) => Object.freeze({ code, label, broad, uk, members: Object.freeze(members), ...(note ? { note } : {}) });
const everyYear = (code) => ({ 2001: [code], 2011: [code], 2022: [code] });
const ALL_BLACK = ["AFR", "OAF", "CAR", "BLK", "OCB"];
const BLACK_NOTE = "NRS advises adding up all African, Caribbean and Black categories to compare 2011 with 2022, because the boxes on the form changed.";

/** For the back-test, accepted 31 December 2026 (docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md): the finest groups 2001, 2011 and 2022 all have. members are category codes of TABLES. */
export const BACKTEST_GROUPS = Object.freeze([
  G("WSC", "White Scottish", "white_british", "white", everyYear("WSC")),
  G("WOB", "Other White British", "white_british", "white", everyYear("WOB")),
  G("WIR", "White Irish", "white_other", "white", everyYear("WIR")),
  G("WOT", "Other White, with Polish, Gypsy/Traveller, Roma and Showperson", "white_other", "white",
    { 2001: ["WOT"], 2011: ["WOT", "WPL", "WGT"], 2022: ["WOT", "WPL", "WGT", "WRO", "WSH"] },
    "2001 has no category for Polish or Gypsy/Traveller, and only 2022 has Roma and Showperson."),
  G("MIX", "Mixed", "mixed", "mixed", everyYear("MIX")),
  G("PAK", "Pakistani", "asian", "asian", everyYear("PAK")),
  G("IND", "Indian", "asian", "asian", everyYear("IND")),
  G("BAN", "Bangladeshi", "asian", "asian", everyYear("BAN")),
  G("CHI", "Chinese", "asian", "asian", everyYear("CHI")),
  G("OAS", "Other Asian", "asian", "asian", everyYear("OAS"),
    "The 2001 category is Other South Asian, which is narrower. By the labels, other Asian people had no Asian category in 2001 and may have been counted in Other, so Asian and Other may not hold the same people in 2001 as later."),
  G("BLA", "African, Caribbean and Black", "black", "black", { 2001: ["AFR", "CAR", "BLK"], 2011: ALL_BLACK, 2022: ALL_BLACK }, BLACK_NOTE),
  G("OTH", "Other, with Arab", "other", "other", { 2001: ["OTH"], 2011: ["OTH", "ARB"], 2022: ["OTH", "ARB"] }, "2001 has no Arab category."),
]);

/** For the forecast, accepted with it: the finest groups 2011 and 2022 both have. */
export const FORECAST_GROUPS = Object.freeze(BACKTEST_GROUPS.flatMap((g) => {
  const later = ({ 2011: a, 2022: b }) => ({ 2011: a, 2022: b });
  if (g.code === "WOT") return [
    G("WPL", "White Polish", "white_other", "white", later(everyYear("WPL"))),
    G("WOT", "Other White, with Gypsy/Traveller, Roma and Showperson", "white_other", "white",
      { 2011: ["WOT", "WGT"], 2022: ["WOT", "WGT", "WRO", "WSH"] },
      "Only 2022 has Roma and Showperson, and NRS says many Showpeople and some Roma may have ticked Gypsy/Traveller in 2011."),
  ];
  if (g.code === "OTH") return [
    G("ARB", "Arab", "other", "other", later(everyYear("ARB"))),
    G("OTH", "Other", "other", "other", later(everyYear("OTH"))),
  ];
  return [G(g.code, g.label, g.broad, g.uk, later(g.members), g.code === "OAS" ? undefined : g.note)];
}));

/** groups.json for a folder: the merged groups, with the categories of each year word for word. */
export function groupsFile(groups, years) {
  const latest = TABLES[GROUP_TABLE[years.at(-1)]];
  return {
    nation: "scotland",
    status: "Accepted by the manager session on the owner's delegation, 31 December 2026 (docs/model/SCOTLAND_PRE_RUN_CHECKLIST.md).",
    source: { publisher: latest.publisher, title: latest.title, table: latest.table, edition: latest.edition },
    groups: groups.map(({ code, label, broad, uk, members, note }) => ({
      code, label, broad, uk,
      from: Object.fromEntries(years.map((y) => {
        const printed = new Map(TABLES[GROUP_TABLE[y]].categories.map((c) => [c[0], c[1]]));
        return [y, members[y].map((m) => printed.get(m))];
      })),
      ...(note ? { comparability: note } : {}),
    })),
  };
}

/** Stop unless each printed category of a year is in exactly one group, and under the same UK group. */
export function checkMembers(groups, year) {
  const categories = TABLES[GROUP_TABLE[year]].categories;
  const all = groups.flatMap((g) => g.members[year].map((m) => [m, g]));
  for (const [code, label, broad, uk] of categories) {
    const at = all.filter(([m]) => m === code).map(([, g]) => g);
    if (at.length !== 1) throw new Error(`${year}: "${label}" is in ${at.length} groups, not one`);
    if (at[0].broad !== broad || at[0].uk !== uk) throw new Error(`${year}: "${label}" is ${broad} in the census scheme and ${at[0].broad} in the merged list`);
  }
  if (all.length !== categories.length) throw new Error(`${year}: the merged list names a category the table does not print`);
}

// --- Single years -------------------------------------------------------------------------

/** The reader's bands as { from, to }, 90 meaning 90 and over. */
export const toBands = (ageBands) => ageBands.map((b) => ({ from: b.lo, to: Math.min(b.hi, 90) }));

/**
 * Everyone by single year, from a table with single years to some age and bands above it.
 * A band wider than a year is split with the shape of the mid-year estimate for the same
 * council and sex, and keeps its own total. Bands that start at 90 or later go to 90.
 */
export function singleYears(rows, ageBands, estimate, where) {
  const out = new Array(91).fill(0);
  for (const b of ageBands) {
    const n = rows[b.key].all;
    if (b.lo >= 90 || b.lo === b.hi) { out[Math.min(b.lo, 90)] += n; continue; }
    splitBand(out, { from: b.lo, to: Math.min(b.hi, 90) }, n, estimate, where);
  }
  return out;
}

/** Everyone by single year where the census gives bands only: the estimate's shape in every band. */
export function yearsFromBands(bandCounts, bands, estimate, where) {
  const out = new Array(91).fill(0);
  bands.forEach((b, i) => splitBand(out, b, bandCounts[i], estimate, where));
  return out;
}

function splitBand(out, b, n, estimate, where) {
  const shape = estimate.slice(b.from, b.to + 1), have = sum(shape);
  if (!(have > 0) && n > 0) throw new Error(`${where}: ${n} people aged ${b.from} to ${b.to} and nobody in the estimate to take the shape from`);
  shape.forEach((v, i) => { out[b.from + i] += have > 0 ? (n * v) / have : 0; });
}

/**
 * A straight line through a group's own bands, as a shape by single year. Inside each band
 * the yearly figure slopes by the smaller of the two slopes to the neighbouring bands, and
 * is flat where the band is a peak, a trough or the youngest. It never falls below nought
 * and keeps the band's total. From EVERYONE_FROM the shape is everyone's.
 */
export function shapeThroughBands(bandCounts, bands, everyone) {
  const d = bands.map((b, i) => ({ density: bandCounts[i] / (b.to - b.from + 1), centre: (b.from + b.to) / 2 }));
  const out = new Array(91).fill(0);
  bands.forEach((b, i) => {
    if (b.to >= EVERYONE_FROM) return;
    let slope = 0;
    if (i > 0 && i < bands.length - 1 && bands[i + 1].to < EVERYONE_FROM) {
      const left = (d[i].density - d[i - 1].density) / (d[i].centre - d[i - 1].centre);
      const right = (d[i + 1].density - d[i].density) / (d[i + 1].centre - d[i].centre);
      if (left * right > 0) slope = Math.sign(left) * Math.min(Math.abs(left), Math.abs(right));
    }
    for (let a = b.from; a <= b.to; a++) out[a] = d[i].density + slope * (a - d[i].centre);
  });
  const total = sum(bands.map((b, i) => (b.from >= EVERYONE_FROM ? bandCounts[i] : 0)));
  const old = sum(everyone.slice(EVERYONE_FROM));
  for (let a = EVERYONE_FROM; a <= 90; a++) out[a] = old > 0 ? (total * everyone[a]) / old : 0;
  return out;
}

/**
 * Scale each band's groups to everyone's total for that sex and band, refusing a gap of
 * more than `limit` persons. Returns the scaled counts and every gap met.
 */
export function scaleToTotals(counts, totals, bands, { limit, where }) {
  const codes = Object.keys(counts);
  const scaled = Object.fromEntries(codes.map((c) => [c, { M: [], F: [] }]));
  const gaps = [];
  for (const sex of SEXES) {
    bands.forEach((b, i) => {
      const have = sum(codes.map((c) => counts[c][sex][i])), want = totals[sex][i], gap = Math.abs(have - want);
      const at = `${where}: ${sex} aged ${b.from} to ${b.to}`;
      if (!(gap <= limit)) throw new Error(`${at}: the groups add to ${have} and everyone is ${want}, more than ${limit} apart`);
      if (have === 0 && want > 0) throw new Error(`${at}: no group has anyone and everyone is ${want}`);
      gaps.push({ gap, at });
      for (const c of codes) scaled[c][sex][i] = have > 0 ? (counts[c][sex][i] * want) / have : 0;
    });
  }
  return { scaled, gaps };
}

/** Fit one council: bands of each category, and everyone's single years by sex. */
export function fitCouncil({ counts, ages, scotlandShapes, bands }) {
  const codes = Object.keys(counts);
  const seed = Object.fromEntries(codes.map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, c === "WSC" ? ages[s] : scotlandShapes[c][s]]))]));
  const { cells, maxAgeGap } = ipfCell(seed, counts, ages, codes, SEXES, 100, bands);
  return { cells, largestAgeGap: maxAgeGap };
}

/** Add fitted categories up to merged groups, in the shape of a census file. Not rounded. */
export function toGroups(cells, groups, year) {
  return Object.fromEntries(groups.map((g) => [g.code, Object.fromEntries(SEXES.map((s) => {
    const row = AGES.map((a) => sum(g.members[year].map((m) => cells[m][s][a])));
    return [s, { ...Object.fromEntries(row.map((v, a) => [a, v])), total: sum(row) }];
  }))]));
}

/**
 * Stop unless a finished base has every council, group, sex and age; its groups add to
 * everyone by single year; and each group's bands are the ones given to the fit.
 */
export function assertBase(areas, { councils, groups, year, ages, bandCounts, bands, where }) {
  if (JSON.stringify(Object.keys(areas).sort()) !== JSON.stringify([...councils].sort())) throw new Error(`${where}: the councils are not the ${councils.length} expected`);
  const out = { councils: councils.length, ageCells: 0, largestAgeGap: 0, bandCells: 0, largestBandGap: 0 };
  for (const c of councils) {
    if (JSON.stringify(Object.keys(areas[c])) !== JSON.stringify(groups.map((g) => g.code))) throw new Error(`${where}: ${c} does not have the groups expected`);
    for (const s of SEXES) {
      const rows = groups.map((g) => AGES.map((a) => {
        const v = areas[c][g.code][s][a];
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${where}: ${c} ${g.code} ${s} age ${a} is not a usable figure`);
        return v;
      }));
      for (const a of AGES) {
        const gap = Math.abs(sum(rows.map((r) => r[a])) - ages[c][s][a]);
        if (!(gap <= FIT_TOLERANCE)) throw new Error(`${where}: ${c} ${s} age ${a}: the groups are ${gap} persons from everyone`);
        out.ageCells++;
        out.largestAgeGap = Math.max(out.largestAgeGap, gap);
      }
      groups.forEach((g, k) => bandTotals(rows[k], bands).forEach((v, i) => {
        const gap = Math.abs(v - sum(g.members[year].map((m) => bandCounts[c][m][s][i])));
        if (!(gap <= FIT_TOLERANCE)) throw new Error(`${where}: ${c} ${g.code} ${s} band ${i + 1} is ${gap} persons from the figure it was fitted to`);
        out.bandCells++;
        out.largestBandGap = Math.max(out.largestBandGap, gap);
      }));
    }
  }
  return out;
}
