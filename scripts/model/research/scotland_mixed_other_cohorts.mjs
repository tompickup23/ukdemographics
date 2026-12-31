#!/usr/bin/env node
/**
 * Where the rise in Scotland's Mixed and Other groups sits, by birth cohort, 2001, 2011
 * and 2022. Counts only: it projects nothing, runs no back-test and writes no file.
 * For docs/model/SCOTLAND_FORECAST_PROPOSAL.md. Working figures, not for publication.
 *
 *   node scripts/model/research/scotland_mixed_other_cohorts.mjs [--rows]
 *
 * --rows also lists every printed row used for Mixed and Other: table, line of the file,
 * council, age band, category, count. The tables have no row for Scotland, so every
 * Scotland figure here is the 32 council rows added up ("All people" by sex).
 *
 * Needs the NRS files named in data/model/INPUTS.json (checked by sha256 when read).
 * Tables 1 to 4 are printed counts. Tables 5 and 6 use the base files' single years of
 * age, which are fitted (docs/model/SCOTLAND_INPUTS.md), and say so.
 */
import { buildFiles, openInput, readInputs, INPUT_IDS } from "../build_scotland_base.mjs";
import { loadManifest } from "../lib/inputs.mjs";
import { parseCsvRows } from "../../lib/csv-parser.mjs";
import { moveCensusPair, midYear } from "../lib/census-interval.mjs";
import { scottishCouncils } from "../lib/scotland-councils.mjs";
import { readFileSync } from "node:fs";

const { d, sources } = readInputs();
const T = { 2001: d.s235, 2011: d.dc2101sc, 2022: d.uv201a };
const CODES = {
  "White British": ["WSC", "WOB"], "White Irish": ["WIR"],
  "White Other, all": { 2001: ["WIR", "WOT"], 2011: ["WIR", "WOT", "WPL", "WGT"], 2022: ["WIR", "WOT", "WPL", "WGT", "WRO", "WSH"] },
  Mixed: ["MIX"], Asian: ["PAK", "IND", "BAN", "CHI", "OAS"], "Other Asian": ["OAS"],
  Black: { 2001: ["AFR", "CAR", "BLK"], 2011: ["AFR", "OAF", "CAR", "BLK", "OCB"], 2022: ["AFR", "OAF", "CAR", "BLK", "OCB"] },
  Arab: { 2001: [], 2011: ["ARB"], 2022: ["ARB"] }, "Other, not Arab": ["OTH"], "Other with Arab": { 2001: ["OTH"], 2011: ["ARB", "OTH"], 2022: ["ARB", "OTH"] },
};
const codesOf = (g, y) => (Array.isArray(CODES[g]) ? CODES[g] : CODES[g][y]);
const councils = [...scottishCouncils()];
const bandsIn = (y, lo, hi) => {
  const top = T[y].ageBands.at(-1), b = T[y].ageBands.filter((x) => x.lo >= lo && (hi >= 90 || x.hi <= hi));
  if (b[0]?.lo !== lo || (hi >= 90 ? b.at(-1) !== top : b.at(-1).hi !== hi)) throw new Error(`${y}: no printed bands make ${lo} to ${hi}`);
  return b;
};
/** Printed persons, all people by sex, over councils (all 32 unless one is named). */
const count = (g, y, lo, hi, only) => codesOf(g, y).reduce((t, e) => t + councils.filter(([c]) => !only || c === only)
  .reduce((u, [c]) => u + (lo === null ? T[y].printedTotal(c, "T", "T", e) : bandsIn(y, lo, hi).reduce((v, b) => v + T[y].printedTotal(c, "T", b.key, e), 0)), 0), 0);
// The ages have to add to the printed total: exactly in 2001 and 2011, and in 2022 within the 22 found for each council.
for (const y of [2001, 2011, 2022]) for (const g of ["Mixed", "Other, not Arab", "Asian"]) {
  const off = Math.abs(count(g, y, 0, 200) - count(g, y, null)), allowed = y === 2022 ? 22 * 32 * codesOf(g, y).length : 0;
  if (off > allowed) throw new Error(`${g} ${y}: the ages are ${off} from the printed total`);
}
const f = (n) => Math.round(n).toLocaleString("en-GB"), x2 = (n) => (Number.isFinite(n) ? n.toFixed(2) : "-");
const row = (...c) => console.log(`| ${c.join(" | ")} |`), head = (...c) => { row(...c); row(...c.map(() => "---")); };
const title = (t) => console.log(`\n${t}\n`);

title("1. Persons as printed, the 32 councils added up (S235; DC2101SC; UV201a)");
const AGES = [[0, 9], [10, 19], [20, 29], [30, 39], [40, 49], [50, 64], [65, 200]];
for (const g of ["Mixed", "Other with Arab", "Other, not Arab"]) {
  head(g, "2001", "2011", "2022", "2011 / 2001", "2022 / 2011");
  // S235 prints 0 to 4, 5 to 7, 8 to 9 and 10 to 11, 12 to 14, so these ages exist in all three.
  for (const [lo, hi] of [...AGES, [null, null]]) {
    const v = [2001, 2011, 2022].map((y) => count(g, y, lo, hi));
    row(lo === null ? "All ages (printed total)" : hi > 90 ? `${lo} and over` : `${lo} to ${hi}`, ...v.map(f), x2(v[1] / v[0]), x2(v[2] / v[1]));
  }
  console.log();
}

title("2. The same people eleven years on, from printed counts alone (nothing fitted)");
console.log("Aged 20 to 49 on 27 March 2011 are aged 31 to 60 on 20 March 2022 (30 for a birthday in the last week). No printed bands match.\nBands 35 to 59 hold only such people, so they give the least the ratio can be; bands 30 to 64 hold all of them and more, so they give the most.");
console.log("2001 to 2011 is 9.9 years, so 20 to 49 becomes 30 to 59, which is printed (a month out).\n");
head("Group", "2001, 20 to 49", "2011, 30 to 59", "ratio", "2011, 20 to 49", "2022, 35 to 59", "at least", "2022, 30 to 64", "at most");
for (const g of ["White British", "White Irish", "White Other, all", "Asian", "Black", "Mixed", "Other with Arab", "Arab", "Other, not Arab"]) {
  const a = codesOf(g, 2001).length ? count(g, 2001, 20, 49) : NaN, b = count(g, 2011, 30, 59), c = count(g, 2011, 20, 49), lo = count(g, 2022, 35, 59), hi = count(g, 2022, 30, 64);
  row(g, Number.isNaN(a) ? "no category" : f(a), f(b), x2(b / a), f(c), f(lo), x2(lo / c), f(hi), x2(hi / c));
}

title("2b. The oldest: everyone aged 65 and over in 2022 was 54 or over in 2011");
console.log("So people aged 50 and over in 2011 include all of them. With no deaths and no arrivals the ratio could not pass 1.\n");
head("Group", "2011, 50 and over", "2022, 65 and over", "ratio");
for (const g of ["White British", "White Irish", "Asian", "Black", "Mixed", "Other with Arab", "Arab", "Other, not Arab"]) {
  const a = count(g, 2011, 50, 200), b = count(g, 2022, 65, 200);
  row(g, f(a), f(b), x2(b / a));
}

title("3. People who cannot have been born since the 2011 census: 15 and over in 2022, against everyone of any age in 2011");
head("Group", "All ages 2011", "15 and over 2022", "more, at least");
for (const g of ["Mixed", "Other with Arab", "Arab", "Other, not Arab", "Asian", "Black"]) {
  const a = count(g, 2011, null), b = count(g, 2022, 15, 200);
  row(g, f(a), f(b), f(b - a));
}

title("4. Councils: persons 2022 / persons 2011, printed totals");
head("Group", "councils that rose", "smallest", "middle two", "largest", "councils with 1,000 or more in 2022");
for (const g of ["Mixed", "Other, not Arab", "Other with Arab", "Asian", "Black"]) {
  const r = councils.map(([c, n]) => ({ n, r: count(g, 2022, null, null, c) / count(g, 2011, null, null, c), p: count(g, 2022, null, null, c) })).sort((a, b) => a.r - b.r);
  row(g, r.filter((x) => x.r > 1).length, `${x2(r[0].r)} (${r[0].n})`, `${x2(r[15].r)}, ${x2(r[16].r)}`, `${x2(r[31].r)} (${r[31].n})`, r.filter((x) => x.p >= 1000).length);
}
{
  const both = councils.filter(([c]) => count("Mixed", 2022, null, null, c) + count("Other with Arab", 2022, null, null, c) >= 1000).length;
  console.log(`\nMixed and Other with Arab added together: ${f(count("Mixed", 2001, null) + count("Other with Arab", 2001, null))}, ${f(count("Mixed", 2011, null) + count("Other with Arab", 2011, null))}, ${f(count("Mixed", 2022, null) + count("Other with Arab", 2022, null))}; 1,000 or more in ${both} councils.`);
}

// --- Fitted single years from here -------------------------------------------------------
const { files } = buildFiles(d, sources);
const doc = (y) => files[`backtest/census_${y}.json`], groupList = files["backtest/groups.json"].groups, groups = groupList.map((g) => g.code), ages = doc(2011).ages;
const uk = JSON.parse(readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const est = (y) => (y === 2001 ? Object.fromEntries([...d.estimates[2001]].map(([c, r]) => [c, { M: r.M[2001], F: r.F[2001] }]))
  : Object.fromEntries(councils.map(([c]) => [c, { M: uk.areas[c].M[uk.years.indexOf(y)], F: uk.areas[c].F[uk.years.indexOf(y)] }])));
const side = (cy, by) => ({ census: doc(cy).areas, estimates: est(by), baseDate: midYear(by), censusDay: doc(cy).censusDay });
const first = moveCensusPair({ start: side(2001, 2001), end: side(2011, 2011), groups, ages });
const second = moveCensusPair({ start: side(2011, 2011), end: side(2022, 2021), groups, ages });
const inBroad = (b) => groupList.filter((g) => g.broad === b).map((g) => g.code);
const sumOf = (areas, gs, sexes, lo, hi) => Object.values(areas).reduce((t, a) => t + gs.reduce((u, g) => u + sexes.reduce((v, s) => { for (let i = lo; i <= hi; i++) v += a[g][s][i]; return v; }, 0), 0), 0);
const ratio = (p, gs, lo, hi) => sumOf(p.end, gs, ["M", "F"], lo + 10, Math.min(90, hi + 10)) / sumOf(p.start, gs, ["M", "F"], lo, hi);

title("5. FITTED ages, moved to mid-year: the same cohort ten years on, by age at the start");
head("Group", "Decade", "0 to 9", "10 to 19", "20 to 29", "30 to 39", "40 to 54", "55 to 90", "All");
for (const [name, b] of [["Mixed", "mixed"], ["Other with Arab", "other"], ["Asian", "asian"], ["Black", "black"], ["White Other", "white_other"], ["White British", "white_british"], ["Everyone", null]])
  for (const [dec, p] of [["2001 to 2011", first], ["2011 to 2021", second]]) {
    const gs = b ? inBroad(b) : groups;
    row(name, dec, ...[[0, 9], [10, 19], [20, 29], [30, 39], [40, 54], [55, 90], [0, 90]].map(([lo, hi]) => x2(ratio(p, gs, lo, hi))));
  }
{
  // Arab and Other apart, from the forecast's list of groups. Counts only: the two censuses moved to mid-year.
  const fg = files["forecast/groups.json"].groups.map((g) => g.code), fdoc = (y) => files[`forecast/census_${y}.json`];
  const apart = moveCensusPair({ start: { ...side(2011, 2011), census: fdoc(2011).areas }, end: { ...side(2022, 2021), census: fdoc(2022).areas }, groups: fg, ages });
  for (const [n, g] of [["Arab", "ARB"], ["Other, not Arab", "OTH"]]) row(n, "2011 to 2021", ...[[0, 9], [10, 19], [20, 29], [30, 39], [40, 54], [55, 90], [0, 90]].map(([lo, hi]) => x2(ratio(apart, [g], lo, hi))));
}
{
  let over = 0;
  for (const s of ["M", "F"]) for (let a = 0; a <= 80; a++) if (sumOf(second.end, ["MIX"], [s], a + 10, a + 10) / sumOf(second.start, ["MIX"], [s], a, a) > 1.65) over++;
  let o2 = 0; for (const s of ["M", "F"]) for (let a = 0; a <= 80; a++) if (sumOf(second.end, ["OTH"], [s], a + 10, a + 10) / sumOf(second.start, ["OTH"], [s], a, a) > 1.65) o2++;
  console.log(`\nCells by sex and single year (162) where the ratio for Scotland is over the 1.65 ceiling, 2011 to 2021: Mixed ${over}, Other with Arab ${o2}.`);
  title("6. FITTED ages, mid-year: children aged 0 to 9 for each woman aged 15 to 44");
  head("Measure", "2001", "2011", "2021");
  const pops = [first.start, second.start, second.end], nw = groupList.filter((g) => !g.broad.startsWith("white")).map((g) => g.code);
  row("Mixed children for each Mixed woman", ...pops.map((p) => x2(sumOf(p, ["MIX"], ["M", "F"], 0, 9) / sumOf(p, ["MIX"], ["F"], 15, 44))));
  row("Mixed children for each Asian, Black, Mixed or Other woman", ...pops.map((p) => (sumOf(p, ["MIX"], ["M", "F"], 0, 9) / sumOf(p, nw, ["F"], 15, 44)).toFixed(3)));
  row("Other children for each Other woman", ...pops.map((p) => x2(sumOf(p, ["OTH"], ["M", "F"], 0, 9) / sumOf(p, ["OTH"], ["F"], 15, 44))));
}

if (process.argv.includes("--rows")) {
  title("Rows used for Mixed and Other: table, line in the file, council, age, category, count");
  const manifest = loadManifest();
  for (const [key, re] of [["s235", /^(Any Mixed Background|Other Ethnic Group)$/], ["dc2101sc", /^(Mixed or multiple ethnic groups|Other ethnic groups: (Arab|Other ethnic group).*)$/], ["uv201a", /^(Mixed or multiple ethnic group|Other ethnic groups: (Arab|Other ethnic group).*)$/]]) {
    openInput(manifest, INPUT_IDS[key]).bytes.toString("utf8").split(/\r?\n/).forEach((line, i) => {
      if (!line.startsWith('"Person"') && !line.startsWith('"Individuals"')) return;
      const c = parseCsvRows(line)[0].map((v) => String(v).trim()).filter((v, j, all) => !(j === all.length - 1 && v === ""));
      const [council, sex, age, group, n] = c.slice(-5);
      if (/^All people/.test(sex) && re.test(group)) console.log([key.toUpperCase(), i + 1, council, age, group, n].join("\t"));
    });
  }
}
