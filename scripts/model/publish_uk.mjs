#!/usr/bin/env node
/**
 * The publishing step for the UK release: checks a finished `npm run model:uk` run and, with
 * --publish, writes its three files and projection-scenarios.json into src/data/live.
 *
 *   node scripts/model/publish_uk.mjs [--from data/model/uk]            # check only
 *   node scripts/model/publish_uk.mjs [--from data/model/uk] --publish  # check, then write
 *
 * What it refuses is docs/model/UK_RELEASE_CONTRACT.md, section 4.2, and each refusal is set
 * off by a test in tests/publish-uk.test.mjs. Every problem is listed, not the first alone.
 * The run's files are read as they are and never edited. Withheld years, reasons, folded
 * groups, weights and totals are worked out again by lib/uk-recheck.mjs, which shares no code
 * with the script that built them.
 *
 * --publish also needs docs/model/uk-publish-check.json, written by a session that built
 * nothing (section 6.3):
 *   { "files": { "<each of the three names>": "<sha256>" }, "differences": [] }
 * A difference that has been explained carries "explained": "<why it is right>".
 *
 * Writes docs/model/uk-publish-record.json: version, commit, steps, input and output hashes,
 * the two scored records, the proposal, the check record, annotations, and the councils whose
 * published 2051 figure moved or stopped.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { annotate, FILE, NULLED, NULLED_NOTE, REBUILT, statedRecord, valueAt } from "./annotate_withheld_years.mjs";
import { REPLACED } from "./annual_change.mjs";
import { censusFrom } from "./build_uk_projections.mjs";
import { FURTHER } from "./lib/further-year.mjs";
import { LIMITS, LIMITS_THROUGH, STARTS, TODAY } from "./lib/horizon-design.mjs";
import { projectionYears, yearBasis, yearsIn } from "./lib/projection-years.mjs";
import { centralMismatches } from "./lib/projection-scenarios.mjs";
import { treatmentOf } from "./lib/scotland-treatment.mjs";
import { NATIONAL_CONTROL, RELEASE_FILES, SCORED, UK_OUT, UK_VERSION, ukPaths, WALES_CONTROL } from "./lib/uk-steps.mjs";
import { recheck } from "./lib/uk-recheck.mjs";
import { moves, SAME_IN_ENGLAND } from "./report_uk_moves.mjs";
import { forecastApproved, SCOTLAND_FORECAST_PROPOSAL } from "./run_nation.mjs";

export const UK_RECORD = "docs/model/uk-publish-record.json";
export const CHECK_RECORD = "docs/model/uk-publish-check.json";
const [SITE, SECOND_FILE, UK_FILE] = RELEASE_FILES;
/** Published beside the three files: the methodology page stops the build unless it is the same model, years and central shares. */
export const SCENARIOS = "projection-scenarios.json";
const NATIONS = ["E92000001", "W92000004", "S92000003", "N92000002"];
const NATION = { E: "England", W: "Wales", S: "Scotland", N: "Northern Ireland" };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const some = (list, n = 5) => `${list.slice(0, n).join(", ")}${list.length > n ? ` and ${list.length - n} more` : ""}`;

/** An unfinished or dirty run, a step that was held or failed, a file that is not the one recorded, a commit that is not on the branch. */
export function runErrors({ summary, records, hashOf, onBranch, dir }) {
  const out = [];
  if (!summary.finished) out.push("the run did not finish");
  if (summary.workingTreeChanged) out.push("the run was made from a working tree with uncommitted changes");
  if (summary.held?.length) out.push(`steps were held and not run: ${summary.held.map((h) => h.step).join(", ")}`);
  if (!onBranch(summary.commit)) out.push(`the run's commit ${summary.commit} is not on this branch`);
  if (JSON.stringify(summary.projectedYears) !== JSON.stringify(projectionYears())) out.push(`the run projected ${summary.projectedYears?.join(", ") || "years it does not name"}, and the setting is ${projectionYears().join(", ")}`);
  if (summary.furtherTotals !== FURTHER.year) out.push(`the run took the three totals to ${summary.furtherTotals ?? "no further year"}, and ${FURTHER.year} is approved`);
  const last = new Map();
  for (const r of records) {
    if (r.exitStatus !== 0) out.push(`step ${r.step} exited ${r.exitStatus}`);
    if (r.commit !== summary.commit || r.workingTreeChanged) out.push(`step ${r.step} was run from another commit or from uncommitted changes`);
    for (const i of r.reads) {
      const made = last.get(i.path);
      if (i.sha256 === null) out.push(`step ${r.step} read ${i.path}, which was not there`);
      else if (made !== undefined && made !== i.sha256) out.push(`step ${r.step} read ${i.path}, which is not the file the step before it wrote`);
      else if (made === undefined && !i.path.startsWith(dir + "/") && hashOf(i.path) !== i.sha256) out.push(`input ${i.path} is not the file the run read`);
    }
    for (const w of r.writes) last.set(w.path, w.sha256);
  }
  for (const [p, h] of last) if (h === null || hashOf(p) !== h) out.push(`output ${p} is not the file the run wrote`);
  if (!records.length) out.push("the run left no records");
  return out;
}

/** The control totals of each nation as the contract settles them. */
export function controlErrors({ walesControl, controls }) {
  const out = [];
  if (walesControl !== WALES_CONTROL) out.push(`Wales was run with the control "${walesControl}", not "${WALES_CONTROL}"`);
  for (const [name, c] of Object.entries(controls)) if (c !== NATIONAL_CONTROL) out.push(`${name} was run with --national-control ${c}, which does not add up to ONS in 2031 and 2041`);
  return out;
}

export const scoredErrors = (hashOf) => Object.values(SCORED).filter((r) => hashOf(r.path) !== r.sha256).map((r) => `${r.path} is not the record of the one scored run`);

/** A Scottish forecast without the approved proposal, or by another treatment than the one it settles. */
export function scotlandErrors({ forecasts, proposal, proposalSha }) {
  if (!forecasts) return ["there is no forecast of Scotland"];
  const out = [];
  if (!forecastApproved(proposal)) out.push(`${SCOTLAND_FORECAST_PROPOSAL} is not there or not approved, and there is a forecast of Scotland`);
  const settled = treatmentOf(proposal);
  if (settled === null) out.push(`${SCOTLAND_FORECAST_PROPOSAL} has no one treatment line`);
  for (const [name, f] of Object.entries(forecasts)) {
    if (f.proposal?.sha256 !== proposalSha) out.push(`Scotland's ${name} forecast was made under another version of the proposal`);
    if (!f.treatment || f.treatment.id !== settled) out.push(`Scotland's ${name} forecast was made by treatment "${f.treatment?.id ?? "none"}", and the proposal settles "${settled}"`);
  }
  if (JSON.stringify(forecasts.published?.treatment) !== JSON.stringify(forecasts.second?.treatment)) out.push("Scotland's two forecasts were made by different treatments");
  return out;
}

const LOCAL_PATH = /(?:\/Users\/|\/home\/|\/private\/|\/tmp\/|[A-Z]:\\\\)[^"\s]*/;
const WITHDRAWN = new Set(["stochastic", "confidenceBand2051"]);
const walk = (v, visit, at = "") => { if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { visit(k, x, `${at}.${k}`); walk(x, visit, `${at}.${k}`); } };

/** Local paths, dashes, simulation bands and what a fixture leaves behind, in the text of any file. */
export function textErrors(name, text) {
  const out = [], local = text.match(LOCAL_PATH), doc = JSON.parse(text);
  if (local) out.push(`${name} names a path on this machine: ${local[0]}`);
  const dashes = (text.match(/[\u2013\u2014]|&[mn]dash;| - /g) ?? []).length;
  if (dashes) out.push(`${name} holds ${dashes} dashes`);
  if (/INVENTED VALUES|PLACEHOLDER/.test(text) || Object.hasOwn(doc, "fixture")) out.push(`${name} is a fixture or holds a fixture's marker`);
  walk(doc, (k, _, at) => { if (WITHDRAWN.has(k)) out.push(`${name}${at}: a withdrawn simulation band`); });
  return out;
}

function shareErrors(where, shares) {
  const out = [], values = Object.entries(shares ?? {});
  if (!values.length) return [`${where}: no shares`];
  for (const [g, v] of values) if (typeof v !== "number" || !(v >= 0 && v <= 100)) out.push(`${where} ${g}: ${v} is not a share within 0 to 100`);
  const sum = values.reduce((t, [, v]) => t + v, 0);
  if (!(Math.abs(sum - 100) <= 0.03 + 1e-9)) out.push(`${where}: shares add up to ${sum.toFixed(2)}`);
  return out;
}

/**
 * The three files on their own and against the live one, with no reading of the run.
 * `further` is the one year the totals it names hold past the last projected year. Nothing else may hold it.
 */
export function fileErrors({ files, live, registry, ons, years = projectionYears(), through = LIMITS_THROUGH, further = years.at(-1) === FURTHER.after ? FURTHER : null }) {
  const YEARS = years.map(String), out = [], site = files[SITE], second = files[SECOND_FILE], uk = files[UK_FILE];
  const scottish = Object.values(registry.councils).filter((c) => c.country === "S92000003").map((c) => c.code).sort();
  for (const [name, f] of Object.entries(files)) if (String(f.modelVersion) !== UK_VERSION) out.push(`${name}: modelVersion is ${f.modelVersion}, not ${UK_VERSION}`);
  for (const [name, f] of [[SECOND_FILE, second], [UK_FILE, uk]]) if (f.status !== "published") out.push(`${name}: status is ${f.status}`);

  // The years: the same list everywhere, and none the limits are not approved for.
  const late = years.filter((y) => y > through);
  if (late.length) out.push(`${late.join(", ")}: no limit is approved for a year after ${through}`);
  for (const [name, f] of [[SITE, site], [UK_FILE, uk]]) if (JSON.stringify(f.yearBasis) !== JSON.stringify(yearBasis(years))) out.push(`${name}: yearBasis is not ${YEARS.join(", ")}`);
  const held = (where, byYear) => { if (yearsIn(byYear ?? {}).join() !== years.join()) out.push(`${where}: holds ${yearsIn(byYear ?? {}).join(", ") || "no year"}, not ${YEARS.join(", ")}`); };
  for (const [name, areas] of [[SITE, site.areas], [SECOND_FILE, second.areas], [UK_FILE, Object.fromEntries(Object.entries(uk.areas).map(([c, a]) => [c, a.published]))]]) for (const [c, a] of Object.entries(areas)) held(`${name} ${c}`, a?.projections);
  for (const [c, w] of Object.entries(uk.weights)) held(`weights ${c}`, w);
  for (const [c, t] of Object.entries(uk.totals)) for (const role of ["published", "second"]) if (t?.[role]) {
    const own = { ...t[role].years };
    if (further?.codes.includes(c)) { if (!own[further.year]) out.push(`${c} ${role} total: holds no ${further.year}`); delete own[further.year]; }
    held(`${c} ${role} total`, own);
  }
  for (const [c, t] of Object.entries(uk.totals)) {
    const last = further?.codes.includes(c) ? further.year : years.at(-1);
    if (Object.keys(t?.population?.years ?? {}).join() !== Array.from({ length: last - 2023 }, (_, i) => 2024 + i).join()) out.push(`${c}: ONS's population is not given for every year from 2024 to ${last}`);
  }
  if (JSON.stringify(uk.furtherTotals) !== JSON.stringify(further ? { yearBasis: { [further.year]: further.basis }, codes: further.codes } : undefined)) out.push(`${UK_FILE}: furtherTotals is not ${further ? `${further.year} for ${further.codes.join(", ")}` : "left out"}`);

  // The areas: 318, the registry's 32 and Northern Ireland as one.
  const set = (name, got, want) => {
    const missing = want.filter((c) => !got.includes(c)), extra = got.filter((c) => !want.includes(c));
    if (missing.length) out.push(`${name}: missing ${some(missing)}`);
    if (extra.length) out.push(`${name}: not areas of this file: ${some(extra)}`);
  };
  const councils = Object.keys(live.areas), all = [...councils, ...scottish, "N92000002"];
  if (councils.length !== 318) out.push(`the live file holds ${councils.length} councils, not 318`);
  set(SITE, Object.keys(site.areas), councils);
  set(UK_FILE, Object.keys(uk.areas), [...scottish, "N92000002"]);
  set(SECOND_FILE, Object.keys(second.areas), all);
  set("weights", Object.keys(uk.weights), all);
  const districts = [...Object.keys(site.areas), ...Object.keys(uk.areas), ...Object.keys(second.areas), ...Object.keys(uk.weights)].filter((c) => c.startsWith("N09"));
  if (districts.length) out.push(`a Northern Irish district has a figure: ${some([...new Set(districts)])}`);

  const moved = moves(live, site).englishDifferences;
  if (moved.length) out.push(`fields that must be the same for England are not: ${some(moved)}`);

  // Shares, in every forecast, base and total.
  const forecast = (where, f) => { for (const y of YEARS) out.push(...shareErrors(`${where} ${y}`, f?.projections?.[y])); };
  for (const [c, a] of Object.entries(site.areas)) forecast(`${SITE} ${c}`, a);
  for (const [c, a] of Object.entries(second.areas)) forecast(`${SECOND_FILE} ${c}`, a);
  for (const [c, a] of Object.entries(uk.areas)) {
    forecast(`${UK_FILE} ${c}`, a.published);
    const none = a.noFigure ?? [], sets = [["census", a.census?.groups], ["base2021", a.base2021?.groups], ...YEARS.map((y) => [y, a.published?.projections?.[y]]), ...YEARS.map((y) => [`second ${y}`, second.areas[c]?.projections?.[y]])];
    for (const [where, shares] of sets) {
      if (["census", "base2021"].includes(where)) out.push(...shareErrors(`${UK_FILE} ${c} ${where}`, shares));
      const own = none.filter((g) => Object.hasOwn(shares ?? {}, g));
      if (own.length) out.push(`${c} ${where}: ${own.join(", ")} has no figure by the floor or by decision, and has one here`);
      const line = Object.hasOwn(shares ?? {}, "all_other");
      if (line !== none.length > 0) out.push(`${c} ${where}: all_other ${line ? "is there with no group named in it" : "is missing"}`);
    }
    const under = Object.entries(a.census?.groups_absolute ?? {}).filter(([g, n]) => g !== "all_other" && n < 1000).map(([g]) => g);
    if (under.length) out.push(`${c}: ${under.join(", ")} is under the floor of 1,000 people and has its own figure`);
    if (none.length === 1) out.push(`${c}: all_other holds one group, ${none[0]}, under another name`);
    // Notes: Mixed and Other in Scotland, Black and Other in Northern Ireland.
    const need = (c.startsWith("S") ? ["mixed", "other"] : ["black", "other"]).filter((g) => !none.includes(g) && Object.hasOwn(a.published?.projections?.["2031"] ?? {}, g));
    const bare = need.filter((g) => !(a.notes ?? []).some((n) => n.groups.includes(g) && n.text?.trim()));
    if (bare.length) out.push(`${c}: a figure for ${bare.join(" and ")} with no note`);
  }

  // No range or level outside England and Wales, and none there after 2041. A range in a year whose
  // figure is stopped stays in the file: 2.2 holds the English ranges equal to the live file (Enfield's
  // 2041 is the known case), projection-ranges.ts gives none for it, and the built-site gate looks for one.
  const banned = (name, v) => walk(v, (k, x, at) => { if (/^(ranges|rangesMeta|stratum|low|high)$/.test(k) || (k === "level" && !["council", "nation"].includes(x))) out.push(`${name}${at}: a range or a level, and there is none in this file`); });
  banned(UK_FILE, uk);
  banned(SECOND_FILE, second);
  for (const [c, a] of Object.entries(site.areas)) for (const y of Object.keys(a.ranges?.years ?? {})) if (Number(y) > 2041) out.push(`${c}: a range for ${y}`);

  // Totals.
  const contains = { K02000001: "EWSN", K03000001: "EWS", K04000001: "EW", E92000001: "E", W92000004: "W", S92000003: "S" };
  for (const [code, letters] of Object.entries(contains)) {
    const t = uk.totals[code], five = code === "K02000001" || code === "K03000001";
    if (!t?.published || !t?.second) { out.push(`${code}: no total for each figure`); continue; }
    if (t.scheme !== (five ? "five" : "six")) out.push(`${code}: a total in the ${t.scheme} group scheme`);
    const inside = all.filter((c) => letters.includes(c[0]));
    const lacking = new Set(["asian", "black", "mixed", "other"].filter((g) => [...letters].some((l) => { const own = Object.values(uk.areas).filter((a) => a.nation[0] === l); return own.length > 0 && own.every((a) => a.noFigure.includes(g)); })));
    for (const role of ["published", "second"]) for (const y of YEARS) {
      const v = t[role].years[y];
      if (!v) { out.push(`${code} ${y}: no ${role} total`); continue; }
      out.push(...shareErrors(`${code} ${y} ${role}`, v.groups));
      const shown = inside.filter((c) => {
        const first = (site.areas[c] ?? uk.areas[c]?.published)?.withheldYears, other = second.areas[c]?.withheldYears, open = (w) => w !== undefined && !w.includes(Number(y));
        return role === "second" ? open(other) : open(first) || open(other);
      });
      if (v.complete && (shown.length !== inside.length || v.areasShown !== v.areasInTotal || v.areasInTotal !== inside.length)) out.push(`${code} ${y}: the ${role} total is called complete with an area missing`);
      if (five && (Object.hasOwn(v.groups, "white_british") || Object.hasOwn(v.groups, "white_other"))) out.push(`${code} ${y}: White British or White Other in a total for more than England and Wales`);
      const given = Object.keys(v.groups).filter((g) => lacking.has(g));
      if (given.length) out.push(`${code} ${y}: ${given.join(", ")} is given, and one nation has no figure for it`);
      if (letters.includes("S")) for (const g of ["mixed", "other"]) if (Object.hasOwn(v.groups, g) && !(t.notes ?? []).some((n) => n.groups.includes(g) && /Scotland/.test(n.text))) out.push(`${code} ${y}: a figure for ${g} with no note on Scotland's test`);
    }
  }

  // The further year: every council is in it, and one with neither figure is named.
  if (further) for (const code of further.codes) for (const role of ["published", "second"]) {
    const at = `${code} ${further.year} ${role}`, v = uk.totals[code]?.[role]?.years[further.year];
    if (!v) continue; // said above
    const inside = councils.filter((c) => code === "K04000001" || c[0] === code[0]);
    out.push(...shareErrors(at, v.groups));
    if (Object.keys(v.groups).join() !== "white_british,white_other,asian,black,mixed,other") out.push(`${at}: not the six groups`);
    if (!v.complete || v.areasShown !== inside.length || v.areasInTotal !== inside.length || v.populationShownPct !== 100) out.push(`${at}: not every council is in the total`);
    if (!Array.isArray(v.neitherFigure)) out.push(`${at}: does not say which councils have neither figure`);
    else if ([...v.neitherFigure, ...v.filledFromSecond].some((c) => !inside.includes(c)) || (role === "published" && v.neitherFigure.some((c) => !v.filledFromSecond.includes(c)))) out.push(`${at}: names a council wrongly`);
  }

  // Each nation's weights against ONS.
  for (const n of NATIONS) for (const y of YEARS) {
    const got = Object.entries(uk.weights).filter(([c]) => c[0] === n[0]).reduce((s, [, w]) => s + w[y], 0);
    if (!(Math.abs(got - ons[n][y]) <= 1)) out.push(`${NATION[n[0]]} ${y}: the weights add up to ${Math.round(got)} and ONS has ${Math.round(ons[n][y])}`);
  }
  for (const n of NATIONS) if (!uk.nations?.[n]) out.push(`${NATION[n[0]]}: no result is given for its back-test`);
  for (const [n, id] of [["S92000003", "scotland"], ["N92000002", "northern-ireland"]]) if (uk.nations?.[n] && (uk.nations[n].backTest.recordSha256 !== SCORED[id].sha256 || uk.nations[n].backTest.result !== (id === "scotland" ? "pass-without-ranges" : "pass"))) out.push(`${NATION[n[0]]}: the file does not name its one scored record and result`);
  return out;
}

/** The alternatives from the same model: this version, these years, and a central line equal to the projection file. */
export function scenarioErrors(scenarios, site, years = projectionYears()) {
  const out = [];
  if (scenarios.modelVersion !== site.modelVersion) out.push(`${SCENARIOS}: modelVersion is ${scenarios.modelVersion}, and the projection file is ${site.modelVersion}`);
  if (JSON.stringify(scenarios.years) !== JSON.stringify(years.map(String))) out.push(`${SCENARIOS}: years are ${scenarios.years?.join(", ")}, not ${years.join(", ")}`);
  const apart = centralMismatches(scenarios, site);
  if (apart.length) out.push(`${SCENARIOS}: the central line is not the projection file in ${apart.length} places: ${some(apart)}`);
  return out;
}

/** The independent check: there, on these bytes, and with nothing left unexplained. */
export function checkRecordErrors(record, hashes) {
  if (!record) return [`there is no independent check record (${CHECK_RECORD})`];
  const wrong = RELEASE_FILES.filter((f) => record.files?.[f] !== hashes[f]);
  return [
    ...(wrong.length ? [`the independent check was made on other files: ${wrong.join(", ")}`] : []),
    ...(!Array.isArray(record.differences) ? ["the independent check does not list its differences"] : record.differences.some((d) => !d?.explained?.trim?.()) ? ["the independent check found a difference that is not explained"] : []),
  ];
}

/** Every person at a nation and year in ONS's projection, from the run's own copy of ONS's file. */
export const onsPeople = (national, years = projectionYears()) => Object.fromEntries(Object.entries({ E92000001: "England", W92000004: "Wales", S92000003: "Scotland", N92000002: "Northern Ireland" }).map(([code, name]) => [code, Object.fromEntries(years.map((y) => [y, ["M", "F"].reduce((t, s) => t + national.nations[name][s][y].reduce((a, b) => a + b, 0), 0)]))]));

/** What the older check of the v8.1 run says of the England and Wales totals and shares. */
export function totalsReportErrors(text) {
  const beyond = text.match(/Differences larger than the rounding could make \((\d+) people\): \*\*(\d+)\*\*/), outside = text.match(/Six-group shares outside 0 to 100[^*]*\*\*(\d+)\*\*/);
  return [...(beyond?.[2] === "0" ? [] : ["council totals differ from their control totals by more than rounding, or the report does not say"]), ...(outside?.[1] === "0" ? [] : ["the report finds shares outside 0 to 100, or does not say"])];
}

async function rangeErrors(site) {
  const { runnerImport } = await import(pathToFileURL(path.resolve("node_modules/vite/dist/node/index.js")).href);
  const { module } = await runnerImport(path.resolve("src/lib/projection-ranges.ts"));
  return module.validateRangesFile({ rangesMeta: site.rangesMeta, areas: site.areas }, Object.fromEntries(Object.entries(site.areas).map(([c, a]) => [c, a.projections]))).map((e) => `ranges: ${e}`);
}

async function main(argv) {
  const at = argv.indexOf("--from"), dir = path.normalize(at >= 0 ? argv[at + 1] : UK_OUT), publish = argv.includes("--publish"), p = ukPaths(dir);
  const hashOf = (f) => (existsSync(f) ? sha(readFileSync(f)) : null);
  const errs = [], refuse = () => { console.error(`Refusing to publish ${dir}: ${errs.length} reason(s)\n  ${errs.slice(0, 60).join("\n  ")}`); process.exitCode = 1; };
  const summaryFile = path.join(p.runs, "summary.json");
  if (!existsSync(summaryFile)) { errs.push(`${summaryFile}: no run`); return refuse(); }
  const summary = readJson(summaryFile), records = readdirSync(p.runs).filter((f) => f.endsWith(".run.json")).sort().map((f) => readJson(path.join(p.runs, f)));
  const onBranch = (c) => spawnSync("git", ["merge-base", "--is-ancestor", c, "HEAD"]).status === 0;
  errs.push(...runErrors({ summary, records, hashOf, onBranch, dir }), ...scoredErrors(hashOf));
  const needed = [...Object.values(p.release), p.buildRecord, p.detRaw, p.secondRaw, p.controlTotals, p.nationalTotals, ...Object.values(p.further), p.ni.published, p.ni.second, p.ni.controlTotals, p.report, p.scenarios].filter((f) => !existsSync(f));
  if (needed.length) { errs.push(...needed.map((f) => `${f} is missing`)); return refuse(); }

  const texts = Object.fromEntries(RELEASE_FILES.map((f) => [f, readFileSync(p.release[f], "utf8")])), files = Object.fromEntries(Object.entries(texts).map(([f, t]) => [f, JSON.parse(t)]));
  const hashes = Object.fromEntries(Object.entries(texts).map(([f, t]) => [f, sha(t)]));
  const nation = (n) => ({ published: readJson(n.published), second: readJson(n.second), controls: readJson(n.controlTotals) });
  const scotland = existsSync(p.scotland.published) && existsSync(p.scotland.second) ? nation(p.scotland) : null, northernIreland = nation(p.ni);
  const registry = readJson("src/data/lookups/area-registry.json"), ons = onsPeople(readJson(p.nationalTotals)), furtherNational = readJson(p.further.national), controls = readJson(p.controlTotals), live = readJson(FILE);
  const proposal = existsSync(SCOTLAND_FORECAST_PROPOSAL) ? readFileSync(SCOTLAND_FORECAST_PROPOSAL, "utf8") : "";
  errs.push(...scotlandErrors({ forecasts: scotland && { published: scotland.published, second: scotland.second }, proposal, proposalSha: hashOf(SCOTLAND_FORECAST_PROPOSAL) }));
  errs.push(...controlErrors({ walesControl: controls.meta.walesControl, controls: { ...(scotland ? { Scotland: scotland.published.nationalControl, "Scotland's second": scotland.second.nationalControl } : {}), "Northern Ireland": northernIreland.published.nationalControl, "Northern Ireland's second": northernIreland.second.nationalControl } }));
  for (const [f, t] of Object.entries(texts)) errs.push(...textErrors(f, t));
  const scenarioText = readFileSync(p.scenarios, "utf8");
  errs.push(...textErrors(SCENARIOS, scenarioText), ...scenarioErrors(JSON.parse(scenarioText), files[SITE]));
  errs.push(...fileErrors({ files, live, registry, ons }), ...totalsReportErrors(readFileSync(p.report, "utf8")), ...(await rangeErrors(files[SITE])));
  const expected = Object.fromEntries(NATIONS.map((n) => [n, n === "N92000002" ? 1 : Object.values(registry.councils).filter((c) => c.country === n).length]));
  errs.push(...recheck({
    files, runs: { englandWales: { published: readJson(p.detRaw), second: readJson(p.secondRaw), controls }, scotland, northernIreland }, ons, expected,
    census: censusFrom(readJson("src/data/live/ni-census-ethnic-group.json"), readJson("src/data/live/scotland-census-ethnic-group.json")),
    aliases: readJson("src/data/lookups/area-code-aliases.json").aliases, limits: { ...TODAY, startingSharePct: STARTS, byGroup: LIMITS, through: LIMITS_THROUGH }, years: projectionYears(),
    further: { year: FURTHER.year, after: FURTHER.after, codes: FURTHER.codes, published: readJson(p.further.published), second: readJson(p.further.second), controls: readJson(p.further.controls), national: furtherNational, ons: onsPeople(furtherNational, [FURTHER.year]) },
  }).map((e) => `worked out again: ${e}`));
  const check = existsSync(CHECK_RECORD) ? readJson(CHECK_RECORD) : null, checkErrs = checkRecordErrors(check, hashes);
  if (publish) errs.push(...checkErrs);
  if (errs.length) return refuse();

  console.log(`Checked ${dir}: 318 councils, 32 Scottish councils, Northern Ireland and six totals, three of them to ${FURTHER.year}; England equal to the live file in ${SAME_IN_ENGLAND.length} fields; every share, stop, reason and total worked out again.`);
  if (!publish) { console.log(`Check only.${checkErrs.length ? ` Before publishing: ${checkErrs.join("; ")}.` : ""} Pass --publish to write src/data/live.`); return; }

  // ---- Write ----
  const m = moves(live, files[SITE]), build = readJson(p.buildRecord), candidate = readJson(p.candidate), inputs = new Map();
  for (const r of records) for (const i of r.reads) if (!i.path.startsWith(dir + "/") && !inputs.has(i.path)) inputs.set(i.path, i.sha256);
  for (const i of readJson("data/model/INPUTS.json").inputs) if ((i.models ?? []).includes("v8.1")) inputs.set(i.path, i.sha256);
  for (const f of RELEASE_FILES) writeFileSync(path.join("src/data/live", f), texts[f]);
  writeFileSync(path.join("src/data/live", SCENARIOS), scenarioText);
  writeFileSync(REPLACED, JSON.stringify({ about: `annualChangePp as the model v${UK_VERSION} run wrote it, before scripts/model/annual_change.mjs recomputed it. Not for publication.`, run: build.run, areas: Object.fromEntries(Object.entries(candidate.areas).map(([c, a]) => [c, a.annualChangePp])) }, null, 1) + "\n");
  // The run's own values of the fields the built file holds as null.
  for (const n of NULLED) writeFileSync(n.record, statedRecord(n, UK_VERSION, build.run, Object.fromEntries(Object.entries(candidate.areas).filter(([c, a]) => valueAt(a, n.field) && valueAt(files[SITE].areas[c], n.field) === null).map(([c, a]) => [c, valueAt(a, n.field)]))));
  // And of the fields it works out again from the Census, for every council the run gave one.
  for (const n of REBUILT) writeFileSync(n.record, statedRecord(n, UK_VERSION, build.run, Object.fromEntries(Object.entries(candidate.areas).filter(([, a]) => a[n.field]).map(([c, a]) => [c, a[n.field]]))));
  writeFileSync(UK_RECORD, JSON.stringify({
    model: UK_VERSION, commit: summary.commit, runFrom: dir, steps: records.map((r) => r.step),
    inputs: [...inputs].sort(([a], [b]) => a.localeCompare(b)).map(([f, h]) => ({ path: f, sha256: h })),
    // As in the v8.1 record, the sha256 of the projection file here is the run's own file; the annotation below gives the published one.
    published: [
      ...RELEASE_FILES.map((f) => ({ path: path.join("src/data/live", f), from: p.release[f], sha256: f === SITE ? build.run : hashes[f] })),
      { path: path.join("src/data/live", SCENARIOS), from: p.scenarios, sha256: sha(scenarioText) },
    ],
    scored: SCORED, proposal: { path: SCOTLAND_FORECAST_PROPOSAL, sha256: hashOf(SCOTLAND_FORECAST_PROPOSAL), treatment: scotland.published.treatment },
    check: { path: CHECK_RECORD, sha256: hashOf(CHECK_RECORD) },
    annotations: [{ step: "annotate-withheld-years", script: "scripts/model/annotate_withheld_years.mjs", path: FILE, from: build.run, sha256: hashes[SITE], adds: "withheldYears, withheldBecause with reasons, withholding with limits, yearBasis, setToNull, rebuiltFromCensus, knownLimitations entry other_group_carry_forward", replaces: `areas.<code>.annualChangePp; the run's values are in ${REPLACED}. ${NULLED_NOTE}`, councilsWithheldByYear: files[SITE].withholding.councilsWithheldByYear }],
    moved2051: m.moved2051, stops: m.stops, further: build.further,
  }, null, 2) + "\n");
  const again = await annotate({ record: UK_RECORD });
  if (again.changed) throw new Error("the published file is not annotated as the rule says: do not commit it");
  console.log(`Wrote ${RELEASE_FILES.length + 1} files to src/data/live, and ${UK_RECORD}, from commit ${execFileSync("git", ["rev-parse", "--short", summary.commit], { encoding: "utf8" }).trim()}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2)).catch((e) => { console.error(e.stack); process.exitCode = 1; });
