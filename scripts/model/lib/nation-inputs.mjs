/**
 * Reading and checking the files the Scotland and Northern Ireland input builds
 * write. The shapes and rules are docs/model/UK_NATION_INPUT_CONTRACT.md; every
 * rule there is checked here, and a problem is a sentence saying which file and
 * what is wrong. Nothing is repaired.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CENSUS_DAYS, SEXES } from "./census-interval.mjs";
import { defineScheme } from "./group-schemes.mjs";

export const AGES = Array.from({ length: 91 }, (_, i) => i);
export const ESTIMATES = "src/data/live/age-pyramids-uk.json";
export const NATIONAL_TOTALS = "data/model/uk_national_totals.json";
/** The groups the back-test criteria give limits for. */
export const SCORED_GROUPS = ["white", "white_british", "white_other", "asian", "black", "mixed", "other"];

const NATION = {
  scotland: { letter: "S", code: "S92000003", latest: 2022 },
  "northern-ireland": { letter: "N", code: "N92000002", latest: 2021 },
};
export const nationInfo = (id) => {
  if (!Object.hasOwn(NATION, id)) throw new Error(`no input contract for "${id}": expected ${Object.keys(NATION).join(" or ")}`);
  return NATION[id];
};

export function nationPaths(id, root = "data/model/nations") {
  const { latest } = nationInfo(id);
  const at = (...p) => path.join(root, id, ...p);
  return {
    dir: at(),
    forecast: { groups: at("forecast", "groups.json"), 2011: at("forecast", "census_2011.json"), [latest]: at("forecast", `census_${latest}.json`) },
    backtest: {
      groups: at("backtest", "groups.json"), 2001: at("backtest", "census_2001.json"), 2011: at("backtest", "census_2011.json"), [latest]: at("backtest", `census_${latest}.json`),
      ...(id === "scotland" ? { estimates2001: at("backtest", "estimates_2001.json") } : {}),
    },
    projections: at("council_projections.json"),
    controlTotals: at("control_totals.json"),
    run: at("run"),
  };
}

export const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const text = (v) => typeof v === "string" && v.trim() !== "";
const isCount = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** The councils of a nation, from the committed UK estimates. */
export const councilsOf = (id, estimates) => Object.keys(estimates.areas).filter((c) => c.startsWith(nationInfo(id).letter)).sort();

/** One year of the committed estimates as [code][sex][age]. */
export function estimatesFor(id, estimates, year) {
  const i = estimates.years.indexOf(year);
  if (i < 0) throw new Error(`${ESTIMATES} has no mid-${year}`);
  return Object.fromEntries(councilsOf(id, estimates).map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, estimates.areas[c][s][i]]))]));
}

export function checkGroups(doc, id, years, { scored }) {
  const out = [];
  if (doc.nation !== id) out.push(`nation is "${doc.nation}", not "${id}"`);
  if (!Array.isArray(doc.groups) || !doc.groups.length) return [...out, "no groups"];
  try {
    defineScheme({ nation: id, source: doc.source, categories: doc.groups });
  } catch (err) {
    out.push(err.message);
  }
  // A group made of several printed categories hides a Traveller or Roma one inside it.
  for (const g of doc.groups) {
    if (scored && !SCORED_GROUPS.includes(g.broad)) out.push(`${g.code}: broad group "${g.broad}" has no limit in the back-test criteria`);
    for (const y of years) {
      const from = g.from?.[y];
      if (!Array.isArray(from) || !from.length || !from.every(text)) { out.push(`${g.code}: from.${y} does not list the printed categories`); continue; }
      const outside = from.filter((l) => /\b(travell?ers?|gyps(y|ies)|roma|show ?(person|people))\b/i.test(l));
      if (outside.length && g.uk !== "white" && !text(g.ukNote)) out.push(`${g.code}: holds ${outside.join(", ")} (${y}), which counts towards white for the UK, and has no ukNote`);
    }
  }
  for (const y of years) {
    const all = doc.groups.flatMap((g) => g.from?.[y] ?? []);
    for (const l of new Set(all)) if (all.filter((x) => x === l).length > 1) out.push(`"${l}" is in more than one group in ${y}`);
  }
  return out;
}

const nameKey = (v) => String(v).normalize("NFC").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Other printed forms of the same council's name. Add one only after reading it in a table. */
const PRINTED_AS = { "Na h-Eileanan Siar": ["Eilean Siar"], "City of Edinburgh": ["Edinburgh, City of"] };

/**
 * The 2001 tables are on the councils of their day (Scotland's S201 on Council Area
 * 2003), so every code and name as printed has to be one of today's. One that is not
 * is refused, and so is a code changed to fit: whether the area is the same has to be
 * settled with the publisher's code history first, not in the build.
 */
export function check2001Areas(doc, councils, names) {
  const out = [];
  if (!text(doc.geography)) out.push('geography must say which council areas the 2001 table is printed on ("Council Area 2003")');
  if (Object.keys(doc.recoded ?? {}).length) out.push(`2001 codes were changed to today's (${Object.entries(doc.recoded).map(([a, b]) => `${a} to ${b}`).join(", ")}); a 2001 code that is not one of today's is refused`);
  if (!Array.isArray(doc.printedAreas) || !doc.printedAreas.length) return [...out, "printedAreas must list each council's code and name as the 2001 table prints them"];
  const seen = new Set();
  for (const { code, name, council } of doc.printedAreas) {
    const label = [code, name].filter(text).map((v) => `"${v}"`).join(" ") || "an area with no code or name";
    if (!text(name) && !text(code)) out.push(`2001 table: ${label}`);
    if (text(code) && !councils.includes(code)) out.push(`2001 table: ${label} has a code that is not one of today's ${councils.length}`);
    else if (text(code) && code !== council) out.push(`2001 table: ${label} was put under ${council}`);
    if (!councils.includes(council)) out.push(`2001 table: ${label} is under ${council}, which is not one of today's ${councils.length}`);
    else if (text(name) && ![names[council], ...(PRINTED_AS[names[council]] ?? [])].some((n) => nameKey(n) === nameKey(name))) out.push(`2001 table: ${label} is not the name of ${council}, ${names[council]}`);
    if (seen.has(council)) out.push(`2001 table: ${council} is there twice`);
    seen.add(council);
  }
  const absent = councils.filter((c) => !seen.has(c));
  if (absent.length) out.push(`2001 table: no printed area for ${absent.map((c) => names[c]).join(", ")}`);
  return out;
}

export function checkCensus(doc, id, year, groups, councils, names = {}) {
  const { letter, code: whole } = nationInfo(id);
  const out = [];
  if (doc.nation !== id) out.push(`nation is "${doc.nation}", not "${id}"`);
  if (doc.year !== year) out.push(`year is ${doc.year}, not ${year}`);
  if (doc.censusDay !== CENSUS_DAYS[letter][year]) out.push(`censusDay is ${doc.censusDay}, not ${CENSUS_DAYS[letter][year]}`);
  if (JSON.stringify(doc.ethnicGroups) !== JSON.stringify(groups)) out.push("ethnicGroups are not the codes of groups.json in its order");
  if (JSON.stringify(doc.ages) !== JSON.stringify(AGES)) out.push("ages are not 0 to 90");
  if (!text(doc.ageMethod)) out.push("ageMethod is empty");
  if (!Array.isArray(doc.sources) || !doc.sources.length || !doc.sources.every((s) => /^[0-9a-f]{64}$/.test(s.sha256 ?? ""))) out.push("sources must list each file read with its sha256");
  const wholeOk = year === 2001 && doc.coverage === "nation";
  if (doc.coverage !== "councils" && !wholeOk) out.push(`coverage is "${doc.coverage}"; only 2001 may be "nation"`);
  if (year === 2001 && doc.coverage === "councils") out.push(...check2001Areas(doc, councils, names));
  const expected = wholeOk ? [whole] : councils;
  const got = Object.keys(doc.areas ?? {});
  const missing = expected.filter((c) => !got.includes(c)), extra = got.filter((c) => !expected.includes(c));
  if (missing.length) out.push(`areas missing: ${missing.join(", ")}`);
  if (extra.length) out.push(`areas not expected: ${extra.join(", ")}`);
  let bad = 0, first = null;
  const fault = (why) => { bad += 1; first ??= why; };
  for (const c of got) {
    for (const g of Object.keys(doc.areas[c])) if (!groups.includes(g)) fault(`${c} has a group ${g} that is not in groups.json`);
    for (const g of groups) for (const s of SEXES) {
      const row = doc.areas[c][g]?.[s];
      let sum = 0;
      for (const a of AGES) {
        if (!isCount(row?.[a])) fault(`${c} ${g} ${s} age ${a} is not a count of persons`);
        else sum += row[a];
      }
      if (!isCount(row?.total) || Math.abs(row.total - sum) > 0.01) fault(`${c} ${g} ${s} total is ${row?.total}, its ages add to ${sum}`);
    }
  }
  if (bad) out.push(`${bad} bad cells, the first: ${first}`);
  if (wholeOk && doc.councilTotals) {
    for (const c of councils) for (const g of groups) if (!isCount(doc.councilTotals[c]?.[g])) { out.push(`councilTotals lacks ${c} ${g}`); break; }
  }
  return out;
}

export function checkProjections(doc, id, councils) {
  const out = [];
  if (doc.nation !== id) out.push(`nation is "${doc.nation}", not "${id}"`);
  for (const f of ["publisher", "title", "edition", "variant"]) if (!text(doc[f])) out.push(`${f} is empty`);
  const years = AGES.slice(0, 26).map((i) => 2022 + i);
  if (JSON.stringify(doc.years) !== JSON.stringify(years)) out.push("years are not 2022 to 2047");
  if (JSON.stringify(doc.ages) !== JSON.stringify(AGES)) out.push("ages are not 0 to 90");
  if (JSON.stringify(Object.keys(doc.areas ?? {}).sort()) !== JSON.stringify(councils)) out.push("areas are not the nation's councils");
  let bad = 0, first = null;
  for (const [c, a] of Object.entries(doc.areas ?? {})) for (const s of SEXES) for (const y of years) {
    const row = a[s]?.[y];
    if (!Array.isArray(row) || row.length !== 91 || !row.every(isCount)) { bad += 1; first ??= `${c} ${s} ${y}`; }
  }
  if (bad) out.push(`${bad} rows without 91 counts, the first: ${first}`);
  return out;
}

export function checkEstimates2001(doc, councils) {
  const out = [];
  if (doc.year !== 2001) out.push(`year is ${doc.year}, not 2001`);
  const extra = Object.keys(doc.areas ?? {}).filter((c) => !councils.includes(c));
  if (extra.length) out.push(`areas that are not today's councils: ${extra.join(", ")}`);
  for (const c of councils) for (const s of SEXES) {
    const row = doc.areas?.[c]?.[s];
    if (!Array.isArray(row) || row.length !== 91 || !row.every(isCount)) { out.push(`${c} ${s} is not 91 counts`); return out; }
  }
  return out;
}

/**
 * How far a Scottish census may be from the mid-year estimate for the same council and
 * sex, in per cent: the total, and the ages (the differences at each single year added up
 * whichever way they go). Set from the files held on 31 December 2026, where the largest
 * are 3.89 (Argyll and Bute, males, 2022: 2.28 for both sexes together) and 6.38 (Shetland
 * Islands, females, 2022). The total alone does not find two councils of one size that have
 * changed places. The ages do: with any two councils, or the sexes of any one council,
 * swapped in those files the larger of these gaps is never under 6.87.
 */
export const ESTIMATE_GAPS = Object.freeze({ total: 4, ages: 6.5 });

/** Census totals held against the estimates of the same year, by council and sex. */
export function checkAgainstEstimates(doc, estimates, limits = ESTIMATE_GAPS) {
  const out = [];
  for (const [c, area] of Object.entries(doc.areas ?? {})) for (const s of SEXES) {
    const est = estimates[c]?.[s];
    if (!est) { out.push(`${c} ${s}: no estimate to hold it against`); continue; }
    const counted = AGES.map((a) => Object.values(area).reduce((t, g) => t + (g[s]?.[a] ?? 0), 0)), size = est.reduce((a, b) => a + b, 0);
    const total = (100 * Math.abs(counted.reduce((a, b) => a + b, 0) - size)) / size, ages = (100 * counted.reduce((t, v, a) => t + Math.abs(v - est[a]), 0)) / size;
    if (!(total <= limits.total) || !(ages <= limits.ages)) out.push(`${c} ${s}: ${total.toFixed(2)} per cent from the ${doc.year} estimate in total and ${ages.toFixed(2)} by age, over ${limits.total} or ${limits.ages}. Are two councils, or the sexes, the wrong way round?`);
  }
  return out;
}

const load = (file) => JSON.parse(readFileSync(file, "utf8"));

/**
 * Read one stage ("forecast" or "backtest") and check it.
 * @returns {{ problems: string[], docs: object, files: string[] }}
 */
export function readStage(id, stage, { root, estimates = load(ESTIMATES) } = {}) {
  const { latest } = nationInfo(id);
  const p = nationPaths(id, root)[stage];
  const councils = councilsOf(id, estimates), names = Object.fromEntries(councils.map((c) => [c, estimates.areas[c].name]));
  const years = stage === "forecast" ? [2011, latest] : [2001, 2011, latest];
  const problems = [], docs = {}, files = [];
  const read = (key, file, check) => {
    if (!existsSync(file)) { problems.push(`${file}: missing`); return; }
    try {
      docs[key] = load(file);
    } catch (err) {
      problems.push(`${file}: not JSON (${err.message})`);
      return;
    }
    files.push(file);
    problems.push(...check(docs[key]).map((m) => `${file}: ${m}`));
  };
  read("groups", p.groups, (d) => checkGroups(d, id, years, { scored: stage === "backtest" }));
  const codes = docs.groups?.groups?.map((g) => g.code) ?? [];
  for (const y of years) read(y, p[y], (d) => checkCensus(d, id, y, codes, councils, names));
  if (p.estimates2001) read("estimates2001", p.estimates2001, (d) => checkEstimates2001(d, councils));
  if (id === "scotland" && !problems.length) for (const y of years) problems.push(...checkAgainstEstimates(docs[y], y === 2001 ? docs.estimates2001.areas : estimatesFor(id, estimates, y)).map((m) => `${p[y]}: ${m}`));
  return { problems, docs, files, councils };
}

export function readProjections(id, { root, estimates = load(ESTIMATES) } = {}) {
  const file = nationPaths(id, root).projections;
  if (!existsSync(file)) return { problems: [`${file}: missing`], doc: null, file };
  const doc = load(file);
  return { problems: checkProjections(doc, id, councilsOf(id, estimates)).map((m) => `${file}: ${m}`), doc, file };
}
