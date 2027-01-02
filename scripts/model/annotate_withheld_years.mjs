#!/usr/bin/env node
/**
 * Writes into src/data/live/ethnic-projections.json, for every council, the projected
 * years the site withholds and why, by the rule in src/lib/projection-plausibility.ts
 * (withheldYearsFor()), and names the carry-forward of the Other group among the
 * file's knownLimitations. Sister sites that sync the file read the flag there.
 *
 *   node scripts/model/annotate_withheld_years.mjs           # check only: exit 1 if the file is not annotated as the rule says
 *   node scripts/model/annotate_withheld_years.mjs --write   # annotate, then record the step in the publish record
 *       [--record docs/model/uk-publish-record.json]        # which record; by default the one of the file's own modelVersion
 *
 * Two rules, and the file's own modelVersion says which. A model 8.1 file is held to the
 * site's 25 per cent rule. From version 8.2 (the UK release) a file is held to that and to
 * growth counted between the censuses: forecastFails() in lib/horizon-design.mjs. It then
 * also carries withheldBecause.reasons, withholding.limits and yearBasis, and strip() takes
 * all of them out again, which is how the check that no figure moved is made.
 *
 * It also recomputes annualChangePp, the one figure it replaces, by the rule in
 * annual_change.mjs: the run carries that field over from an old transform and it no
 * longer matched the file's own 2011 and 2021 shares. The run's values are kept in
 * docs/model/annual-change-replaced.json.
 *
 * And it corrects one count in the methodology text of the v8.1 run published in December
 * 2026. The ONS ethnic group variable has 20 categories, and that run's text called them
 * 20 ethnic groups, but the twentieth is "Does not apply" and holds nobody. The Census and
 * the model have 19. lib/hp-methodology.mjs counts them itself since 31 December 2026, so a
 * later run writes 19 and there is nothing to correct; strip() is told which it was.
 *
 * From version 8.2 it also sets to null the fields in NULLED below: figures the run writes
 * outside projections that this site has stopped or withdrawn, and that a reader of the file
 * alone could print. headlineStat (since 1 January 2027) and modelSpread2051 (since 2 January
 * 2027) state the 2051 White British share, so they go where withheldYears holds 2051. The
 * sentence in impactProjections.housingDemand.implication (since 2 January 2027) states a
 * projection of country of birth, which the site withdrew for every council in December 2026.
 * foreignBornGrowthPp beside it stays: the exposure index is built from it. economicActivity
 * and qualifications (since 2 January 2027) are null for every council: the run added the
 * Asian and Black groups into White British, and the Census tables are not held as committed
 * JSON. The file lists the fields and reasons under setToNull.
 *
 * And it replaces the two fields in REBUILT, housingTenure and health, with rates worked out
 * from the committed Census tables by lib/census-by-group.mjs, for the same reason. The file
 * lists them under rebuiltFromCensus.
 *
 * The run's values of both kinds of field are kept in one docs/model/*-replaced.json for each
 * field, and strip() puts them back.
 *
 * publish_v81.mjs runs annotate() after it writes the run's file, so a new publish
 * carries both. It refuses to write unless the file with the added fields taken out and
 * the run's annualChangePp put back serialises to exactly the bytes the publish record
 * gives for the run's file (the sha256 under published), so no other figure the run
 * wrote can change here. Re-running it is safe: an annotated file is stripped and
 * annotated again.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ANNUAL_CHANGE_NOTE, REPLACED, annualChangeFor } from "./annual_change.mjs";
import { projectionYears, yearBasis, yearsIn } from "./lib/projection-years.mjs";
import { BLOCKS, censusByGroup } from "./lib/census-by-group.mjs";
import { FIVE, forecastFails, HORIZON_DESIGN, LIMITS, SPAN, STARTS, TODAY } from "./lib/horizon-design.mjs";

export const FILE = "src/data/live/ethnic-projections.json";
export const RECORD = "docs/model/v81-publish-record.json";
export const LIMITATION_ID = "other_group_carry_forward";
const STEP = "annotate-withheld-years";
const GROUPS_IN_RUN_TEXT = "20 ethnic groups";
const GROUPS_HELD = "19 ethnic groups";
/** The year headlineStat and modelSpread2051 speak of: both give the 2051 White British share. */
export const STATED_YEAR = 2051;
const yearStopped = (area) => area.withheldYears.includes(STATED_YEAR);
/**
 * The fields set to null, and when. `record` keeps the run's values, so the run's file can be
 * put back; those files are not for publication. `where` and `reason` go into the published file.
 */
export const NULLED = Object.freeze([
  { field: "headlineStat", record: "docs/model/headline-stat-replaced.json", when: yearStopped, where: `withheldYears includes ${STATED_YEAR}`, reason: "year-withheld" },
  { field: "modelSpread2051", record: "docs/model/model-spread-replaced.json", when: yearStopped, where: `withheldYears includes ${STATED_YEAR}`, reason: "year-withheld" },
  { field: "impactProjections.housingDemand.implication", record: "docs/model/housing-implication-replaced.json", when: (_, was) => was.includes(String(STATED_YEAR)), where: `the run's sentence gave a projected foreign-born share for ${STATED_YEAR}`, reason: "country-of-birth-projection-withdrawn" },
  ...[["economicActivity", "economic-activity", "RM018"], ["qualifications", "qualifications", "RM049"]].map(([field, name, table]) => ({ field, record: `docs/model/${name}-replaced.json`, when: () => true, where: `every council: the run's rates counted the Asian and Black groups as White British, and Census 2021 table ${table} is not held as committed JSON`, reason: "census-groups-pooled" })),
]);
/** The fields worked out again from a committed Census table, for every council. `record` keeps the run's values. */
export const REBUILT = Object.freeze([
  { field: "housingTenure", record: "docs/model/housing-tenure-replaced.json", was: "the run's rates counted the Asian and Black groups as White British" },
  { field: "health", record: "docs/model/health-replaced.json", was: "the run's rates read 100% good health in every cell, and counted the Asian and Black groups as White British" },
].map((r) => ({ ...r, reason: "census-groups-pooled", ...BLOCKS.find((b) => b.field === r.field) })));
/** Every field whose run values are kept in docs/model. */
export const KEPT = Object.freeze([...NULLED, ...REBUILT]);

/** The value at a dotted path, or undefined. */
export const valueAt = (area, field) => field.split(".").reduce((at, key) => at?.[key], area);
/** Sets a dotted path on an area, copying each object on the way so the one passed in first is not changed. */
function setAt(area, field, value) {
  const keys = field.split("."), last = keys.pop();
  let at = area;
  for (const key of keys) at = at[key] = { ...at[key] };
  at[last] = value;
}

/** The publish record of the run a file came from: the UK release has its own from version 8.2. */
const recordFor = (data) => (heldToLimits(data) ? "docs/model/uk-publish-record.json" : RECORD);

/** What each projected year rests on (docs/model/UK_RELEASE_CONTRACT.md, section 1.2). */
export const YEAR_BASIS = Object.freeze(yearBasis(projectionYears()));
/** From version 8.2 a file is held to the limits as well as to the 25 per cent rule. */
export const heldToLimits = (data) => { const [major, minor] = String(data.modelVersion).split(".").map(Number); return major > 8 || (major === 8 && minor >= 2); };

/**
 * One forecast's stopped years and why, in the shape the files hold.
 * @param {Record<string, Record<string, number>>} shares  by year, 2021 included
 * @param {Record<string, number>} persons  people by group in 2021
 * @returns {{ withheldYears: number[], withheldBecause?: { firstYear: number, groups: string[], reasons: object[] } }}
 */
export function stopped(shares, persons, where = "an area", through = undefined) {
  const { from, reasons } = forecastFails(shares, persons, undefined, through);
  if (from === null) return { withheldYears: [] };
  const kept = reasons.map(({ year, group, multiple, limit }) => {
    if (!Number.isFinite(multiple)) throw new Error(`${where}: ${group} starts from nought in 2021, so its growth to ${year} is not a number and cannot be written`);
    return { year, group, test: limit === null ? "quarter" : "counted-growth", multiple: Math.round(multiple * 1e4) / 1e4, limit };
  });
  const first = kept.filter((r) => r.year === from).map((r) => r.group);
  return {
    withheldYears: yearsIn(shares).filter((y) => y >= from),
    withheldBecause: { firstYear: from, groups: FIVE.filter((g) => first.includes(g)), reasons: kept },
  };
}

const sha = (text) => createHash("sha256").update(text).digest("hex");

async function rule(root) {
  const { runnerImport } = await import(pathToFileURL(path.join(root, "node_modules/vite/dist/node/index.js")).href);
  const { module } = await runnerImport(path.join(root, "src/lib/projection-plausibility.ts"));
  return module;
}

/**
 * The file with every field this step adds taken out, and the run's own methodology text put
 * back. Given the run's annualChangePp values (docs/model/annual-change-replaced.json), it is
 * the file as the run wrote it. runSaid20 is false for a run whose own text says 19. `stated`
 * holds the run's values of the fields in KEPT, by field and council.
 * @param {any} data
 * @param {any} [replaced]
 * @param {{ runSaid20?: boolean, stated?: Record<string, Record<string, any>> | null }} [options]
 */
export function strip(data, replaced = null, { runSaid20 = true, stated = null } = {}) {
  const out = { ...data };
  delete out.withholding;
  delete out.annualChange;
  delete out.yearBasis;
  delete out.setToNull;
  delete out.rebuiltFromCensus;
  if (runSaid20) out.methodology = String(out.methodology).replaceAll(GROUPS_HELD, GROUPS_IN_RUN_TEXT);
  if (Array.isArray(out.knownLimitations)) out.knownLimitations = out.knownLimitations.filter((l) => l.id !== LIMITATION_ID);
  out.areas = {};
  for (const [code, area] of Object.entries(data.areas)) {
    const a = { ...area };
    delete a.withheldYears;
    delete a.withheldBecause;
    if (replaced?.[code]) a.annualChangePp = replaced[code];
    for (const { field } of KEPT) if (stated?.[field]?.[code]) setAt(a, field, stated[field][code]);
    out.areas[code] = a;
  }
  return out;
}

const LIMITATION = {
  id: LIMITATION_ID,
  severity: "serious",
  description:
    "The six-group Other share is driven by the detailed group Any other ethnic group (OOT), a write-in category that grew fast between the 2011 and 2021 Censuses. Hamilton-Perry carries that growth forward every decade with no envelope, so in some London boroughs the Other share reaches levels that are arithmetic, not demography: Enfield goes from 12.14% in 2021 to 48.77% in 2061. The figures are left as the model wrote them. The site withholds a year, and every later year, for a council where any group other than White British reaches 25% at three times or more its 2021 share. The Other group trips the rule in most councils that withhold a year; in a few another group does. Each area's withheldYears lists the years withheld and withheldBecause names the group that tripped the rule.",
  status:
    "Not corrected: a cap or damping would replace the model's figure with an invented one. Honour withheldYears when publishing: show no figure for those years and say they are withheld.",
  reference: "src/lib/projection-plausibility.ts (withheldYearsFor); docs/projection-withheld-years.md",
};

const LIMITATION_WITH_LIMITS = {
  ...LIMITATION,
  description:
    "The six-group Other share is driven by the detailed group Any other ethnic group (OOT), a write-in category that grew fast between the 2011 and 2021 Censuses. Hamilton-Perry carries that growth forward every decade with no envelope, so in some London boroughs the Other share reaches levels that are arithmetic, not demography. The figures are left as the model wrote them. A forecast stops, for every group and every later year, where a group other than White British reaches 25% at three times or more its 2021 share, or grows more in twenty years than it did in any council of England and Wales from 2001 to 2021 from a like starting share. Each area's withheldYears lists the years withheld, and withheldBecause names the groups and gives each reason.",
  reference: "docs/model/UK_HORIZON_DESIGN.md; scripts/model/lib/horizon-design.mjs (forecastFails); docs/projection-withheld-years.md",
};

/** The withholding block of a file held to both tests. */
function withholdingWithLimits(counts) {
  return {
    rule: `A forecast stops for a council, for every group and every later year, where any of the groups ${FIVE.join(", ")} (1) reaches ${TODAY.ceilingPct}% or more and is at least ${TODAY.multiple} times its 2021 share, or (2) from 2041, has a share more times its share ${SPAN} years earlier than limits allows. White British is not tested. A group with under 1,000 people in 2021 is held to the first test only.`,
    ceilingPct: TODAY.ceilingPct,
    multiple: TODAY.multiple,
    checkedGroups: [...FIVE],
    limits: {
      note: `The largest growth in share counted in any council of England and Wales with 1,000 or more people in the group in both years, Census 2001 to Census 2021 (ONS), by the group's share at the start of the ${SPAN} years. Where fewer than 20 councils stand behind a limit, all five groups are used together. Rounded up to two decimal places and frozen on 31 December 2026 (${HORIZON_DESIGN}, section 3).`,
      startingSharePct: [...STARTS],
      byGroup: Object.fromEntries(FIVE.map((g) => [g, [...LIMITS[g]]])),
    },
    function: "scripts/model/lib/horizon-design.mjs forecastFails()",
    fields: "areas.<code>.withheldYears (every council, empty where nothing is withheld) and areas.<code>.withheldBecause (firstYear, groups, reasons) where something is. In reasons, test is quarter for the first rule, which has no limit, and counted-growth for the second; multiple is over the 2021 share for the first and over the share twenty years earlier for the second",
    councilsWithheldByYear: Object.fromEntries(Object.entries(counts).sort()),
    figuresChanged: "none: the withholding flag adds fields, and the fields listed under setToNull are null where it says (scripts/model/annotate_withheld_years.mjs). No projected figure is changed: the fields under rebuiltFromCensus are Census 2021 rates",
  };
}

/** Annotate a parsed projection file in place of a copy; returns the new object and a count by year. */
export function annotateData(data, plaus, { through, stated = null, root = process.cwd() } = {}) {
  const out = strip(data, null, { stated });
  out.methodology = out.methodology.replaceAll(GROUPS_IN_RUN_TEXT, GROUPS_HELD);
  if (heldToLimits(data)) return annotateWithLimits(out, through, censusByGroup(Object.keys(out.areas), root));
  const counts = {};
  for (const [code, area] of Object.entries(out.areas)) {
    area.annualChangePp = annualChangeFor(area);
    const w = plaus.withheldYearsFor(area);
    area.withheldYears = w.years;
    if (w.years.length) {
      area.withheldBecause = { firstYear: w.firstYear, groups: w.groups };
      for (const y of w.years) counts[y] = (counts[y] ?? 0) + 1;
    }
  }
  out.knownLimitations = [...(out.knownLimitations ?? []), LIMITATION];
  out.withholding = {
    rule: `A projected year is withheld for a council where any of the groups ${plaus.WITHHOLDING_CHECKED_GROUPS.join(", ")} reaches ${plaus.RUNAWAY_CEILING_PCT}% or more and is at least ${plaus.RUNAWAY_MULTIPLE} times its 2021 share (any share from a zero base). Once a year is withheld every later year is too. White British is not tested.`,
    ceilingPct: plaus.RUNAWAY_CEILING_PCT,
    multiple: plaus.RUNAWAY_MULTIPLE,
    checkedGroups: [...plaus.WITHHOLDING_CHECKED_GROUPS],
    function: "src/lib/projection-plausibility.ts withheldYearsFor()",
    fields: "areas.<code>.withheldYears (every council, empty where nothing is withheld) and areas.<code>.withheldBecause (firstYear, groups) where something is",
    councilsWithheldByYear: Object.fromEntries(Object.entries(counts).sort()),
    figuresChanged: "none: the withholding flag adds fields only (scripts/model/annotate_withheld_years.mjs)",
  };
  out.annualChange = ANNUAL_CHANGE_NOTE;
  return { data: out, counts };
}

function annotateWithLimits(out, through, census) {
  const counts = {}, hidden = Object.fromEntries(KEPT.map(({ field }) => [field, {}])), all = Object.values(out.areas), years = yearsIn(all[0].projections);
  for (const a of all) if (yearsIn(a.projections).join() !== years.join()) throw new Error(`${a.areaName}: projected for ${yearsIn(a.projections).join(", ")}, and ${all[0].areaName} for ${years.join(", ")}`);
  for (const [code, area] of Object.entries(out.areas)) {
    area.annualChangePp = annualChangeFor(area);
    Object.assign(area, stopped({ 2021: area.current.groups, ...area.projections }, area.current.groups_absolute, area.areaName, through));
    for (const { field, when } of NULLED) {
      const was = valueAt(area, field);
      if (was && when(area, was)) { hidden[field][code] = was; setAt(area, field, null); }
    }
    for (const { field } of REBUILT) {
      if (area[field]) hidden[field][code] = area[field];
      area[field] = census[field][code];
    }
    for (const y of area.withheldYears) counts[y] = (counts[y] ?? 0) + 1;
  }
  out.knownLimitations = [...(out.knownLimitations ?? []), LIMITATION_WITH_LIMITS];
  out.yearBasis = yearBasis(years);
  out.withholding = withholdingWithLimits(counts);
  out.setToNull = NULLED.map(({ field, where, reason }) => ({ field: `areas.<code>.${field}`, where, reason, councils: Object.keys(hidden[field]).length }));
  out.rebuiltFromCensus = REBUILT.map(({ field, table, file, was, reason }) => ({ field: `areas.<code>.${field}`, source: table, file, was, reason, councils: all.length }));
  out.annualChange = ANNUAL_CHANGE_NOTE;
  return { data: out, counts, hidden };
}

/** The text of the record of one field in KEPT: the run's values, by council. */
export const statedRecord = ({ field, reason, table }, version, run, areas) =>
  JSON.stringify({ about: `${field} as the model v${version} run wrote it, for the councils where scripts/model/annotate_withheld_years.mjs ${table ? "works it out again from the Census" : "sets it to null"} in the published file (reason: ${reason}). Not for publication.`, run, areas }, null, 1) + "\n";

/** What the publish record says of the fields set to null and the fields worked out again. */
export const NULLED_NOTE = `Null where setToNull in the file says: ${NULLED.map(({ field, record }) => `areas.<code>.${field} (the run's values are in ${record})`).join("; ")}. Worked out again from committed Census 2021 tables, as rebuiltFromCensus in the file says: ${REBUILT.map(({ field, record }) => `areas.<code>.${field} (the run's values are in ${record})`).join("; ")}.`;

/** The run's values of the fields in KEPT, by field and council. A record of another run is not read. */
export const keptFrom = (root, run) => Object.fromEntries(KEPT.map(({ field, record }) => {
  const file = path.join(root, record), kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  return [field, kept?.run === run ? kept.areas : {}];
}));

/** Annotate the file on disk. Refuses unless the stripped file is byte-identical to the run's published file. */
export async function annotate({ root = process.cwd(), write = false, record: named } = {}) {
  const text = readFileSync(path.join(root, FILE), "utf8");
  const parsed = JSON.parse(text);
  const recordFile = named ?? recordFor(parsed);
  const limits = heldToLimits(parsed);
  const plaus = limits ? null : await rule(root);
  // A file fresh from a run holds the run's own annualChangePp; one already corrected says so.
  const replaced = parsed.annualChange
    ? JSON.parse(readFileSync(path.join(root, REPLACED), "utf8")).areas
    : Object.fromEntries(Object.entries(parsed.areas).map(([code, area]) => [code, area.annualChangePp]));
  // Which count the run's own text gave is settled by its recorded sha256, not assumed.
  const record = JSON.parse(readFileSync(path.join(root, recordFile), "utf8"));
  const published = record.published.find((p) => p.path === FILE);
  if (!published) throw new Error(`${recordFile} records no published ${FILE}`);
  const stated = limits ? keptFrom(root, published.sha256) : {};
  const asRun = (runSaid20) => JSON.stringify(strip(parsed, replaced, { runSaid20, stated }), null, 2);
  const runSaid20 = sha(asRun(true)) === published.sha256;
  if (!runSaid20 && sha(asRun(false)) !== published.sha256) {
    throw new Error(`${FILE} with the annotation taken out (sha256 ${sha(asRun(true))}) is not the run's file (${published.sha256}); refusing`);
  }
  const { data, counts, hidden = {} } = annotateData(parsed, plaus, { stated, root });
  const next = JSON.stringify(data, null, 2);
  if (/[\u2013\u2014]/.test(next)) throw new Error("the annotation holds an en or em dash");
  if (!write) return { changed: next !== text, counts, sha256: sha(next) };
  writeFileSync(path.join(root, FILE), next);
  writeFileSync(
    path.join(root, REPLACED),
    JSON.stringify({ about: `annualChangePp as the model v${parsed.modelVersion} run wrote it, before scripts/model/annual_change.mjs recomputed it. Not for publication.`, run: published.sha256, areas: replaced }, null, 1) + "\n",
    "utf8",
  );
  if (limits) for (const n of KEPT) writeFileSync(path.join(root, n.record), statedRecord(n, parsed.modelVersion, published.sha256, hidden[n.field]), "utf8");
  record.annotations = (record.annotations ?? []).filter((a) => a.step !== STEP);
  record.annotations.push({
    step: STEP,
    script: "scripts/model/annotate_withheld_years.mjs",
    path: FILE,
    from: published.sha256,
    sha256: sha(next),
    adds: `areas.<code>.withheldYears, areas.<code>.withheldBecause${limits ? " (with reasons), yearBasis" : ""}, withholding${limits ? " (with limits), setToNull, rebuiltFromCensus" : ""}, knownLimitations entry other_group_carry_forward`,
    replaces: `areas.<code>.annualChangePp, recomputed from the file's own Census counts; the run's values are in ${REPLACED}.${runSaid20 ? ` In methodology, "${GROUPS_IN_RUN_TEXT}" to "${GROUPS_HELD}"` : ""}${limits ? ` ${NULLED_NOTE}` : ""}`,
    councilsWithheldByYear: data.withholding.councilsWithheldByYear,
  });
  writeFileSync(path.join(root, recordFile), JSON.stringify(record, null, 2) + "\n", "utf8");
  return { changed: next !== text, counts, sha256: sha(next) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes("--write"), at = process.argv.indexOf("--record");
  const record = at > 0 ? process.argv[at + 1] : recordFor(JSON.parse(readFileSync(FILE, "utf8")));
  try {
    const r = await annotate({ write, record });
    const summary = Object.entries(r.counts).map(([y, n]) => `${n} at ${y}`).join(", ");
    if (write) console.error(`Annotated ${FILE}: councils withheld ${summary}; recorded in ${record}.`);
    else if (r.changed) {
      console.error(`${FILE} is not annotated as the rule says (would withhold ${summary}). Run with --write.`);
      process.exit(1);
    } else console.error(`${FILE} is annotated as the rule says: ${summary}.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
