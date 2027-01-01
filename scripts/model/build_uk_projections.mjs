#!/usr/bin/env node
/**
 * Joins the nations of a UK run into the three files of the release
 * (docs/model/UK_RELEASE_CONTRACT.md, section 2), in the run folder and nowhere else.
 *
 *   node scripts/model/build_uk_projections.mjs [--dir data/model/uk] [--with-scotland]
 *
 *   release/ethnic-projections.json   the 318 councils, the published figure
 *   release/projections-second.json   the second figure for every area that has a forecast
 *   release/uk-projections.json       Scottish councils, Northern Ireland, totals, weights
 *   release/build-record.json         the sha256 of the three, and of the run's own file
 *
 * It makes no projection. From the run's own people it works out shares, once, and applies:
 *   the floor    a group under 1,000 people at the latest census has no figure and is in one
 *                line, all_other. One group alone is never that line: the next smallest joins.
 *   the limits   stopped() in annotate_withheld_years.mjs, on every group the run has,
 *                folded or not, on the mid-2021 base.
 *   the totals   persons added up, never shares. A stopped published figure is filled from the
 *                second; an area stopped on both is left out and the total is not complete.
 *
 * run_uk.mjs passes --with-scotland once Scotland's steps are no longer held. Without it a
 * Scottish forecast left in the folder is not read. The files are still built, so that a dry
 * run can be read: Scotland has no records, and Great Britain and the UK are incomplete.
 * publish_uk.mjs refuses them. It works every stop and total out again with code of its own.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { annotateData, stopped, strip } from "./annotate_withheld_years.mjs";
import { ALL_OTHER, belowFloor, FLOOR } from "./lib/figure-floor.mjs";
import { FURTHER, withoutFurther } from "./lib/further-year.mjs";
import { LIMITS_THROUGH } from "./lib/horizon-design.mjs";
import { LAST_YEAR, projectionYears, yearBasis, yearsIn } from "./lib/projection-years.mjs";
import { ENGLAND_AND_WALES_SCHEME, SCHEMES, sumUk, withScheme } from "./lib/group-schemes.mjs";
import { SCHEME_INPUT_2021 } from "./lib/ni-base.mjs";
import { TABLES } from "./lib/scotland-census.mjs";
import { SCORED, UK_OUT, UK_VERSION, ukPaths } from "./lib/uk-steps.mjs";

export const SIX = Object.freeze(["white_british", "white_other", "asian", "black", "mixed", "other"]);
export const FIVE_GROUPS = Object.freeze(["white", "asian", "black", "mixed", "other"]);
export const ENGLAND = "E92000001", WALES = "W92000004", SCOTLAND = "S92000003", NI = "N92000002";
const NATION_NAME = { [ENGLAND]: "England", [WALES]: "Wales", [SCOTLAND]: "Scotland", [NI]: "Northern Ireland" };

/** The totals, the nations each is made of, and the groups it may be given in. */
export const TOTALS = Object.freeze({
  K02000001: { name: "United Kingdom", scheme: "five", nations: [ENGLAND, WALES, SCOTLAND, NI] },
  K03000001: { name: "Great Britain", scheme: "five", nations: [ENGLAND, WALES, SCOTLAND] },
  K04000001: { name: "England and Wales", scheme: "six", nations: [ENGLAND, WALES] },
  [ENGLAND]: { name: "England", scheme: "six", nations: [ENGLAND] },
  [WALES]: { name: "Wales", scheme: "six", nations: [WALES] },
  [SCOTLAND]: { name: "Scotland", scheme: "six", nations: [SCOTLAND] },
});

export const floorSentence = (year) => `Fewer than 1,000 people were counted in each of these groups here at the ${year} Census, or the group is the next smallest and is added so that no small group can be read off alone. They are in one line.`;
export const FOLDED_SENTENCE = "No figure is given for these groups anywhere in Scotland. They are in one line, here and in every total that holds Scotland.";
const ONS_SOURCE = "Office for National Statistics, National population projections: 2024-based, principal projection, published 28 April 2026";

const sum = (a) => a.reduce((x, y) => x + y, 0);
const add = (into, from) => { for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v; return into; };
const sha = (text) => createHash("sha256").update(text).digest("hex");
const byKey = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Shares in per cent, to two decimal places, rounded once. */
export function sharesOf(people) {
  const total = sum(Object.values(people));
  if (!(total > 0)) throw new Error("no people to work a share out of");
  return Object.fromEntries(Object.entries(people).map(([g, n]) => [g, Math.round((n / total) * 10000) / 100]));
}

/** The run's own groups added up to a nation's groups ("broad") or the UK's ("uk"). */
export function rollUpRun(eth, groupList, level, where = "") {
  const known = new Set(groupList.map((g) => g.code)), out = {};
  for (const code of Object.keys(eth)) if (!known.has(code)) throw new Error(`${where}: the run holds a group "${code}" its own list does not`);
  for (const g of groupList) {
    if (!Number.isFinite(eth[g.code]) || eth[g.code] < 0) throw new Error(`${where}: no usable count of people for ${g.code}`);
    out[g[level]] = (out[g[level]] ?? 0) + eth[g.code];
  }
  return Object.fromEntries((level === "uk" || "white" in out ? FIVE_GROUPS : SIX).filter((g) => g in out).map((g) => [g, out[g]]));
}

/**
 * The groups that go into one line: those under the floor and any that are given no figure
 * by decision. If that is one group, the line would be that group under another name, so the
 * next smallest joins it.
 */
export function foldedGroups(census, decided = []) {
  const line = new Set([...belowFloor(census), ...decided]);
  for (const g of line) if (!(g in census)) throw new Error(`"${g}" is given no figure and is not a group here`);
  if (line.size === 1) line.add(Object.entries(census).filter(([g]) => !line.has(g)).sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1))[0][0]);
  return Object.keys(census).filter((g) => line.has(g));
}

/** People by group with the folded groups in one line, last. */
export function fold(people, folded) {
  const out = Object.fromEntries(Object.entries(people).filter(([g]) => !folded.includes(g)));
  return folded.length ? { ...out, [ALL_OTHER]: sum(folded.map((g) => people[g])) } : out;
}

/** A nation's published census counts, by the run's own mapping of printed categories to groups. */
export function censusByGroup(counts, labels, groupList, year) {
  const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ""), at = new Map(labels.map((l, i) => [key(l), i])), used = new Set(), out = {};
  for (const g of groupList) for (const label of g.from[year]) {
    const i = at.get(key(label));
    if (i === undefined) throw new Error(`the census table prints no "${label}", which the run puts in ${g.code}`);
    if (used.has(i)) throw new Error(`"${label}" is in two groups`);
    used.add(i);
    out[g.broad] = (out[g.broad] ?? 0) + counts[i];
  }
  if (used.size !== labels.length) throw new Error(`the run's groups leave out ${labels.filter((_, i) => !used.has(i)).join(", ")}`);
  return Object.fromEntries((Object.hasOwn(out, "white") ? FIVE_GROUPS : SIX).map((g) => [g, out[g]]));
}

const controlTotal = (area, year) => sum(["M", "F"].flatMap((s) => Object.values(area[s][year])));
const rounded = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
const countedBase = (year, basis, source, total, people) => ({ year, basis, source, total_population: Math.round(total), groups: sharesOf(people), groups_absolute: rounded(people) });

/** One area's two forecasts as people, ready for its record and for the totals. */
function forecastsOf({ published, second }, groupList, where, name, { years: wanted, through }) {
  const roles = {};
  for (const [role, years] of Object.entries({ published, second })) {
    if (!years) throw new Error(`${where}: no ${role} forecast`);
    const broad = {}, uk = {};
    if (yearsIn(years).join() !== wanted.join()) throw new Error(`${where}: the ${role} forecast is for ${yearsIn(years).join(", ") || "no year"}, not ${wanted.join(", ")}`);
    for (const y of ["2021", ...wanted]) {
      if (!years[y]) throw new Error(`${where}: the ${role} forecast has no ${y}`);
      broad[y] = rollUpRun(years[y].eth, groupList, "broad", `${where} ${y}`);
      uk[y] = rollUpRun(years[y].eth, groupList, "uk", `${where} ${y}`);
    }
    const shares = Object.fromEntries(Object.entries(broad).map(([y, p]) => [y, sharesOf(p)]));
    roles[role] = { eth: Object.fromEntries(wanted.map((y) => [y, years[y].eth])), broad, uk, shares, stops: stopped(shares, broad[2021], name, through) };
  }
  return roles;
}

const projectionsOf = (role, folded) => Object.fromEntries(Object.keys(role.eth).map((y) => [y, sharesOf(fold(role.broad[y], folded))]));

/** The records of a nation run by run_nation.mjs: Scotland on its councils, or Northern Ireland as one area. */
function nationAreas({ code, runs, census, names, treatment, horizon }) {
  const { published, second } = runs, groupList = published.groups, council = code === SCOTLAND;
  if (JSON.stringify(second.groups) !== JSON.stringify(groupList)) throw new Error(`${NATION_NAME[code]}: the two forecasts are not on the same groups`);
  const decided = treatment?.noFigure ?? [], out = {};
  for (const area of Object.keys(published.workings.areas).sort()) {
    const name = names[area], counted = censusByGroup(census.areas[area].counts, census.labels, groupList, census.year);
    const under = belowFloor(counted);
    if (JSON.stringify(under) !== JSON.stringify([...published.belowFloor[area]].sort())) throw new Error(`${name}: the published census puts ${under.join(", ") || "no group"} under ${FLOOR} people, the run ${published.belowFloor[area].join(", ") || "none"}`);
    const folded = foldedGroups(counted, decided);
    const roles = forecastsOf({ published: published.workings.areas[area], second: second.workings.areas[area] }, groupList, area, name, horizon);
    const line = fold(counted, folded), start = fold(roles.published.broad[2021], folded);
    const notes = notesFor(code).filter((n) => n.groups.some((g) => !folded.includes(g))).map((n) => ({ groups: n.groups.filter((g) => !folded.includes(g)), text: n.text }));
    const source = `${census.source}, table ${census.table}`;
    const record = {
      areaName: name, nation: code, level: council ? "council" : "nation", scheme: council ? "six" : "five",
      census: countedBase(census.year, "census", source, census.areas[area].total, line),
      base2021: council
        ? countedBase(2021, "model-base", "The mix the projection starts from, estimated for mid-2021 by this site from Scotland's Census 2022 and 2011 and the mid-year estimates. Not a count.", sum(Object.values(start)), start)
        : countedBase(2021, "census", source, census.areas[area].total, line),
      noFigure: folded,
      ...(folded.length ? { noFigureBecause: folded.some((g) => !decided.includes(g)) ? floorSentence(census.year) : FOLDED_SENTENCE } : {}),
      published: { projections: projectionsOf(roles.published, folded), ...roles.published.stops },
      notes,
    };
    if (!council && JSON.stringify(record.base2021.groups) !== JSON.stringify(sharesOf(start))) throw new Error(`${name}: the run starts from ${JSON.stringify(sharesOf(start))} and the census is ${JSON.stringify(record.base2021.groups)}`);
    out[area] = { record, roles, second: { areaName: name, projections: projectionsOf(roles.second, folded), ...roles.second.stops } };
  }
  return out;
}

const scored = (code) => JSON.parse(readFileSync(SCORED[code].path, "utf8")).scores.capped.groups;
const tooFew = (people) => { if (!(people.netPct < 0)) throw new Error("the scored run did not project too few people"); return Math.abs(people.netPct).toFixed(1); };

/** The owner's words for Scotland's Mixed group (docs/model/SCOTLAND_FORECAST_PROPOSAL.md, "Words for the page"), to the letter. */
export const SCOTLAND_WORDS = "Scotland's Mixed group tripled between the 2011 and 2022 censuses, and grew among people of every age. Births cannot explain that, and people may have answered the question differently. We do not assume it will happen again. If it does, this figure will be too low.";
/** In place of "Tested step" for Mixed and Other in Scotland: the scored run does not cover how they are treated. */
export const NOT_TESTED_IN_SCOTLAND = "Not tested in Scotland";

/** The sentences that go wherever these groups' figures are shown. Scotland's figures are read from the scored record. */
export function notesFor(code) {
  if (code === NI) return [{ groups: ["black", "other"], text: "Tested on one area over one decade, the model missed about half of the people in the Black and Other groups in Northern Ireland. No range has been tested there, and the rule behind the second figure was not tested there." }];
  const g = scored("scotland"), at = (k) => tooFew(g[k].versions.corrected.people);
  return [{ groups: ["mixed", "other"], text: `${NOT_TESTED_IN_SCOTLAND}. ${SCOTLAND_WORDS} Here Scotland's Mixed group, and its Other group apart from Arab, are carried forward at the rate of everyone of the same sex and age in the same council, and births are added. The one test made in Scotland, from 2011 to 2021, used the rule the other groups are on. That rule projected ${at("mixed")} per cent too few people in the Mixed group and ${at("other")} per cent too few in the Other group.` }];
}

/**
 * One total, one role: people added up over every area that may be counted. An area with
 * neither figure is left out, except in the further year (neitherOnSecond): there it goes in
 * with its second figure and is named (UK_RELEASE_CONTRACT.md, section 13.5).
 */
function totalYears(areas, expected, population, { role, scheme, folded, projected, neitherOnSecond = false }) {
  const level = scheme === "six" ? "broad" : "uk", years = {};
  for (const y of projected) {
    const people = {}, filled = [], neither = [];
    let shown = 0, weight = 0;
    for (const [code, a] of Object.entries(areas)) {
      const open = (r) => !a.roles[r].stops.withheldYears.includes(Number(y));
      let use = open(role) ? role : role === "published" && open("second") ? "second" : null;
      if (!use && neitherOnSecond) { use = "second"; neither.push(code); }
      if (!use) continue;
      if (use !== role) filled.push(code);
      add(people, a.roles[use][level][y]);
      shown++;
      weight += a.weights[y];
    }
    if (!shown) continue;
    const complete = shown === expected;
    years[y] = {
      groups: sharesOf(fold(people, folded)), complete, areasShown: shown, areasInTotal: expected,
      populationShownPct: complete ? 100 : Math.round((weight / population[y]) * 10000) / 100, filledFromSecond: filled.sort(), ...(neitherOnSecond ? { neitherFigure: neither.sort() } : {}),
    };
  }
  return Object.keys(years).length ? { years } : null;
}

/**
 * The further year of the three totals, written into them. `further` is the runs made to that
 * year: { published, second, controls, national }. They must be the run's own to the last
 * projected year, in every count and every stop. Returns the councils stopped in the year.
 */
function addFurther({ further, all, projections, totals, YEARS, ons, populationOf, canonical, groupsEW }) {
  const y = String(FURTHER.year), years = [...YEARS, y], horizon = { years, through: FURTHER.limitsThrough };
  const people = { published: canonical(further.published.areas), second: canonical(further.second.areas) }, controls = canonical(further.controls.areas), parts = {}, stoppedIn = { published: [], second: [] };
  for (const [n, name] of Object.entries(NATION_NAME)) for (const at of Object.keys(ons[n])) if (ons[n][at] !== sum(["M", "F"].flatMap((s) => further.national.nations[name][s][at]))) throw new Error(`${name} ${at}: ONS's figure is not the same in the longer file`);
  for (const [code, area] of Object.entries(projections.areas)) {
    const own = all[code].roles, roles = forecastsOf({ published: people.published[code], second: people.second[code] }, groupsEW, code, area.areaName, horizon);
    for (const r of ["published", "second"]) {
      for (const at of YEARS) if (JSON.stringify(roles[r].eth[at]) !== JSON.stringify(own[r].eth[at])) throw new Error(`${area.areaName} ${at}: the longer ${r} forecast is not the run's`);
      roles[r].stops = stopped({ ...roles[r].shares, 2021: area.current.groups }, area.current.groups_absolute, area.areaName, FURTHER.limitsThrough);
      if (roles[r].stops.withheldYears.filter((at) => at <= FURTHER.after).join() !== own[r].stops.withheldYears.join()) throw new Error(`${area.areaName}: the longer ${r} forecast stops in another year`);
      if (roles[r].stops.withheldYears.length) stoppedIn[r].push({ code, areaName: area.areaName, firstYear: roles[r].stops.withheldBecause.firstYear, reasons: roles[r].stops.withheldBecause.reasons.filter((x) => x.year === FURTHER.year) });
    }
    if (!controls[code]) throw new Error(`${code}: no control totals for ${y}`);
    parts[code] = { nation: all[code].nation, roles, weights: { [y]: controlTotal(controls[code], y) } };
  }
  for (const code of FURTHER.codes) {
    const t = totals[code], mine = Object.fromEntries(Object.entries(parts).filter(([, a]) => TOTALS[code].nations.includes(a.nation)));
    const population = populationOf(TOTALS[code].nations, further.national);
    t.population.years = rounded(population);
    for (const role of ["published", "second"]) Object.assign(t[role].years, totalYears(mine, Object.keys(mine).length, population, { role, scheme: t.scheme, folded: [], projected: [y], neitherOnSecond: true }).years);
  }
  const byCode = (a, b) => (a.code < b.code ? -1 : 1);
  return { year: FURTHER.year, councilsStopped: { published: stoppedIn.published.sort(byCode), second: stoppedIn.second.sort(byCode) } };
}

/**
 * The three files, from what the run made. Everything is passed in, so that an invented
 * nation can stand in for Scotland in a test.
 */
export function assemble({ candidate, englandWales, scotland = null, northernIreland, national, census, registry, aliases, outcomes, version = UK_VERSION, to = LAST_YEAR, through = LIMITS_THROUGH, further = null }) {
  const YEARS = projectionYears(to).map(String), horizon = { years: YEARS, through };
  if (String(candidate.modelVersion) !== version) throw new Error(`the England and Wales file is model ${candidate.modelVersion}, not ${version}`);
  const canon = (c) => aliases[c] ?? c, canonical = (areas) => Object.fromEntries(Object.entries(areas).map(([c, v]) => [canon(c), v]));
  const groupsEW = ENGLAND_AND_WALES_SCHEME.categories;

  const run = strip(candidate, null, { runSaid20: false });
  const { data: projections } = annotateData(candidate, null, { through });
  const people = { published: canonical(englandWales.published.areas), second: canonical(englandWales.second.areas) }, controls = canonical(englandWales.controls.areas);
  const all = {}, secondAreas = {}, uk = {};
  for (const [code, area] of Object.entries(projections.areas)) {
    const roles = forecastsOf({ published: people.published[code], second: people.second[code] }, groupsEW, code, area.areaName, horizon);
    if (yearsIn(area.projections).join() !== YEARS.join()) throw new Error(`${area.areaName}: the projection file holds ${yearsIn(area.projections).join(", ")}, not ${YEARS.join(", ")}`);
    for (const y of YEARS) if (JSON.stringify(sharesOf(roles.published.broad[y])) !== JSON.stringify(Object.fromEntries(SIX.map((g) => [g, area.projections[y][g]])))) throw new Error(`${area.areaName} ${y}: the projection file is not the run's people`);
    // Both forecasts start from the census shares the file holds, as every reader sees them.
    const from2021 = (r) => stopped({ ...roles[r].shares, 2021: area.current.groups }, area.current.groups_absolute, area.areaName, through);
    for (const r of ["published", "second"]) roles[r].stops = from2021(r);
    all[code] = { nation: code.startsWith("W") ? WALES : ENGLAND, roles, control: controls[code] };
    secondAreas[code] = { areaName: area.areaName, projections: Object.fromEntries(YEARS.map((y) => [y, roles.second.shares[y]])), ...roles.second.stops };
  }
  const nations = [[NI, northernIreland, null], ...(scotland ? [[SCOTLAND, scotland, scotland.published.treatment ?? null]] : [])];
  for (const [code, runs, treatment] of nations) {
    const names = Object.fromEntries([...Object.values(registry.councils).map((c) => [c.code, c.name]), [NI, NATION_NAME[NI]]]);
    for (const [area, made] of Object.entries(nationAreas({ code, runs, census: census[code], names, treatment, horizon }))) {
      all[area] = { nation: code, roles: made.roles, control: runs.controls.areas[area] };
      uk[area] = made.record;
      secondAreas[area] = made.second;
    }
  }
  const weights = {};
  for (const [code, a] of Object.entries(all)) {
    if (!a.control) throw new Error(`${code}: no control totals`);
    a.weights = weights[code] = Object.fromEntries(YEARS.map((y) => [y, Math.round(controlTotal(a.control, y) * 100) / 100]));
  }

  const expected = { [ENGLAND]: 0, [WALES]: 0, [SCOTLAND]: 0, [NI]: 1 };
  for (const c of Object.values(registry.councils)) if (c.country !== NI) expected[c.country]++;
  const onsIn = (d) => Object.fromEntries(Object.entries(NATION_NAME).map(([code, name]) => [code, Object.fromEntries(d.years.map((y) => [y, sum(["M", "F"].flatMap((s) => d.nations[name][s][y]))]))])), ons = onsIn(national);
  const populationOf = (parts, d = national) => { const people = d === national ? ons : onsIn(d); return Object.fromEntries(d.years.map((y) => [y, sum(parts.map((n) => people[n][y]))])); };
  /** Groups a nation gives no figure for anywhere, by decision or because it is one area under the floor. */
  const nationLine = { [SCOTLAND]: scotland?.published.treatment?.noFigure ?? [], [NI]: uk[NI].noFigure };
  const totals = {};
  for (const [code, t] of Object.entries(TOTALS)) {
    const population = populationOf(t.nations), parts = Object.fromEntries(Object.entries(all).filter(([, a]) => t.nations.includes(a.nation)));
    const base = { name: t.name, scheme: t.scheme, population: { source: ONS_SOURCE, years: rounded(population) } };
    if (!Object.keys(parts).length) { totals[code] = { ...base, published: null, second: null, noneBecause: "No forecast of these areas is in this run." }; continue; }
    const start = Object.values(parts).reduce((into, a) => add(into, a.roles.published[t.scheme === "six" ? "broad" : "uk"][2021]), {});
    const decided = [...new Set(t.nations.flatMap((n) => nationLine[n] ?? []))], folded = decided.length ? foldedGroups(start, decided) : [];
    const make = (role) => totalYears(parts, sum(t.nations.map((n) => expected[n])), population, { role, scheme: t.scheme, folded, projected: YEARS });
    const notes = (scotland && t.nations.includes(SCOTLAND) ? notesFor(SCOTLAND) : []).concat(t.nations.includes(NI) ? notesFor(NI) : [])
      .map((n) => ({ ...n, groups: n.groups.filter((g) => !folded.includes(g)) })).filter((n) => n.groups.length);
    totals[code] = { ...base, ...(folded.length ? { noFigure: folded, noFigureBecause: FOLDED_SENTENCE } : {}), published: make("published"), second: make("second"), ...(notes.length ? { notes } : {}) };
  }
  totals[NI] = { name: NATION_NAME[NI], scheme: "five", population: { source: ONS_SOURCE, years: rounded(populationOf([NI])) }, published: null, second: null, noneBecause: "Northern Ireland is projected as one area. Its figures are in its own record, under areas." };

  if (scotland) {
    const apart = checkAgainstScheme({ all, totals, lists: {
      scotland: { source: { publisher: TABLES.uv201a.publisher, title: TABLES.uv201a.title, table: TABLES.uv201a.table, edition: TABLES.uv201a.edition }, groups: scotland.published.groups },
      "northern-ireland": { source: SCHEME_INPUT_2021.source, groups: northernIreland.published.groups },
    } });
    if (apart.length) throw new Error(`the UK groups do not add up a second way: ${apart.join("; ")}`);
  }
  if (further && to !== FURTHER.after) throw new Error(`the further year follows ${FURTHER.after}, and this release ends at ${to}`);
  const beyond = further ? addFurther({ further, all, projections, totals, YEARS, ons, populationOf, canonical, groupsEW }) : null;
  const common = { modelVersion: version, lastUpdated: candidate.lastUpdated };
  return {
    files: {
      "ethnic-projections.json": projections,
      "projections-second.json": { schema: "ukd-projections-second/1", status: "published", ...common, rule: "same-number", areas: byKey(secondAreas) },
      "uk-projections.json": {
        schema: "ukd-uk-projections/1", status: "published", ...common, yearBasis: yearBasis(YEARS),
        ...(further ? { furtherTotals: { yearBasis: { [FURTHER.year]: FURTHER.basis }, codes: [...FURTHER.codes] } } : {}), rules: { published: "same-rate", second: "same-number" },
        nations: outcomes, areas: byKey(uk), totals, weights: byKey(weights),
      },
    },
    run,
    all,
    further: beyond,
  };
}

/**
 * The UK groups added up a second way, by sumUk() of group-schemes.mjs, which holds the rule
 * that a UK figure is given only where every nation has the group. Needs all four nations and
 * no filled area, so it is made on the second figure, on people, before any rounding.
 */
export function checkAgainstScheme({ all, totals, lists }) {
  const schemes = Object.entries(lists).reduce((s, [nation, { source, groups }]) => withScheme(s, { nation, source, categories: groups }), SCHEMES), out = [];
  for (const y of Object.keys(totals.K02000001.second?.years ?? {})) {
    const total = totals.K02000001.second.years[y];
    if (!total?.complete || totals.K02000001.noFigure) continue;
    const parts = Object.fromEntries(Object.entries({ "england-wales": [ENGLAND, WALES], scotland: [SCOTLAND], "northern-ireland": [NI] }).map(([nation, codes]) => {
      const counts = {};
      for (const a of Object.values(all)) if (codes.includes(a.nation)) add(counts, a.roles.second.eth[y]);
      return [nation, { year: Number(y), counts }];
    }));
    const shares = sharesOf(Object.fromEntries(FIVE_GROUPS.map((g) => [g, sumUk(g, parts, schemes)])));
    if (JSON.stringify(shares) !== JSON.stringify(total.groups)) out.push(`${y}: ${JSON.stringify(shares)} against ${JSON.stringify(total.groups)}`);
  }
  return out;
}

/** What each nation's back-test found, with the record it is read from. */
export function outcomesFrom(outOfSample) {
  const live = "src/data/live/out-of-sample-validation.json", file = (p) => ({ record: p, recordSha256: sha(readFileSync(p)) });
  const ew = (n, name) => ({ status: "shown", backTest: { result: "benchmark", ...file(live), note: `The limits the other nations were held to were made from the councils of England and Wales. ${n} councils in ${name} were scored, over one decade.` }, areasTested: n });
  return {
    [ENGLAND]: ew(outOfSample.coverage.byCountry.E, "England"),
    [WALES]: ew(outOfSample.coverage.byCountry.W, "Wales"),
    [SCOTLAND]: { status: "central-only", backTest: { result: "pass-without-ranges", ...file(SCORED.scotland.path), note: "The size of the misses, their lean and the comparison with no change were within the limits in every group. The England and Wales ranges held too few councils for Mixed, so Scotland has no range." }, areasTested: 32 },
    [NI]: { status: "central-only", backTest: { result: "pass", ...file(SCORED["northern-ireland"].path), note: "Tested on one area over one decade. No range has been tested." }, areasTested: 1 },
  };
}

/** The two nations' published census counts in one shape. */
export function censusFrom(ni, scotland) {
  const categories = scotland.categories.map((c, i) => [c, i]).filter(([c]) => c.kind === "category");
  return {
    [NI]: {
      year: 2021, source: `${ni.publisher}, ${ni.title}`, table: ni.sources.northernIreland.table, labels: ni.categories.map((c) => c.label),
      areas: { [NI]: { counts: ni.northernIreland.counts, total: ni.northernIreland.sumOfCategories } },
    },
    [SCOTLAND]: {
      year: 2022, source: `${scotland.publisher}, ${scotland.title}`, table: scotland.source.table, labels: categories.map(([c]) => c.label),
      areas: Object.fromEntries(Object.entries(scotland.areas).map(([c, a]) => [c, { counts: categories.map(([, i]) => a.counts[i]), total: a.publishedTotal }])),
    },
  };
}

function main(argv) {
  const at = argv.indexOf("--dir"), p = ukPaths(at >= 0 ? argv[at + 1] : UK_OUT), live = (f) => read(path.join("src/data/live", f));
  const read = (f) => JSON.parse(readFileSync(f, "utf8"));
  const nation = (n) => ({ published: read(n.published), second: read(n.second), controls: read(n.controlTotals) });
  const scotland = argv.includes("--with-scotland") ? nation(p.scotland) : null;
  const totalsTo = argv.includes("--totals-to") ? Number(argv[argv.indexOf("--totals-to") + 1]) : null;
  if (totalsTo !== null && totalsTo !== FURTHER.year) throw new Error(`--totals-to: ${FURTHER.year} is the one further year that is approved`);
  // Read afresh for each assembly, so that neither can leave anything behind for the other.
  const parts = () => ({
    candidate: read(p.candidate), englandWales: { published: read(p.detRaw), second: read(p.secondRaw), controls: read(p.controlTotals) }, scotland: scotland && nation(p.scotland), northernIreland: nation(p.ni),
    national: read(p.nationalTotals), census: censusFrom(live("ni-census-ethnic-group.json"), live("scotland-census-ethnic-group.json")),
    registry: read("src/data/lookups/area-registry.json"), aliases: read("src/data/lookups/area-code-aliases.json").aliases, outcomes: outcomesFrom(live("out-of-sample-validation.json")), to: argv.includes("--to") ? Number(argv[argv.indexOf("--to") + 1]) : LAST_YEAR,
  });
  const texts = (files) => Object.fromEntries(Object.entries(files).map(([name, doc]) => [name, JSON.stringify(doc, null, 2)]));
  const plain = totalsTo === null ? null : texts(assemble(parts()).files);
  const { files, run, all, further } = assemble({ ...parts(), ...(plain ? { further: { published: read(p.further.published), second: read(p.further.second), controls: read(p.further.controls), national: read(p.further.national) } } : {}) });
  if (plain) {
    // With the further year taken out, the files are the ones made without it, byte for byte.
    const cut = texts({ ...files, "uk-projections.json": withoutFurther(files["uk-projections.json"]) });
    for (const name of Object.keys(plain)) if (cut[name] !== plain[name]) throw new Error(`${name}: the step to ${FURTHER.year} changed something else`);
  }
  mkdirSync(path.dirname(p.buildRecord), { recursive: true });
  const outputs = {};
  for (const [name, doc] of Object.entries(files)) {
    const text = JSON.stringify(doc, null, 2);
    if (/[\u2013\u2014]/.test(text)) throw new Error(`${name} holds an en or em dash`);
    writeFileSync(p.release[name], text);
    outputs[name] = sha(text);
  }
  writeFileSync(p.buildRecord, JSON.stringify({
    about: "Written by scripts/model/build_uk_projections.mjs. run is the sha256 of the England and Wales file as the run wrote it, before any flag was added.",
    modelVersion: UK_VERSION, run: sha(JSON.stringify(run, null, 2)), outputs, scotland: scotland ? { proposal: scotland.published.proposal ?? null, treatment: scotland.published.treatment ?? null } : null,
    ...(further ? { further: { ...further, withoutIt: { note: `The sha256 of each file made from the same run with the step to ${FURTHER.year} switched off. With ${FURTHER.year} taken out, the files above are these, byte for byte.`, outputs: Object.fromEntries(Object.entries(plain).map(([n, t]) => [n, sha(t)])) } } } : {}),
  }, null, 2) + "\n");
  const stops = (areas) => areas.filter((a) => a.withheldYears.length).length;
  console.log(`Assembled ${Object.keys(all).length} areas${scotland ? "" : ". NO SCOTTISH FORECAST: Great Britain and the UK are incomplete, and this cannot be published"}.`);
  if (further) console.log(`${further.year}, for three totals only: published figure stopped in ${further.councilsStopped.published.length} councils, second in ${further.councilsStopped.second.length}. Without it the three files are the same, byte for byte.`);
  console.log(`Published figure stopped in ${stops(Object.values(files["ethnic-projections.json"].areas))} of 318 councils; second figure in ${stops(Object.values(files["projections-second.json"].areas))} areas.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2));
