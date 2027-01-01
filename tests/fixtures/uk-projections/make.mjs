#!/usr/bin/env node
/**
 * INVENTED VALUES, NOT A PROJECTION.
 *
 * Makes the fixtures of the UK release (docs/model/UK_RELEASE_CONTRACT.md, section 7,
 * "Session 1"). Each is a complete set of the three projection files:
 *
 *   complete    every area has a figure. Mixed and Other are given in Scotland, with notes.
 *   incomplete  the same, with one Scottish council stopped on both figures from 2041, so
 *               Scotland, Great Britain and the UK are "the areas shown".
 *   folded      Mixed and Other have no figure in Scotland. They are one line there, and in
 *               Great Britain and the UK.
 *   longer      complete, with one more projected year after the live file's last (2071 while
 *               that is 2061), so that nothing fixes the last year. Its extra year repeats
 *               the year before it, in every area, and says nothing about any real one.
 *   further     complete, with 2071 for England and Wales, England, and Wales as totals and
 *               nowhere else (contract, section 13.5). Its White British share is the
 *               year before's less an invented number of points, given to Asian, and one council is named as having neither.
 *
 * Every Scottish and Northern Irish figure, every second figure, every weight and every
 * population is flat and invented here. The published figures of England and Wales are the
 * live file's own 318 records (but for that extra year), with the stops worked out by scripts/model/lib/horizon-design.mjs.
 * So the files are made when they are wanted and not committed: a copy of the live records
 * would be 5 MB a fixture and wrong after the next model run.
 *
 *   import { makeFixture } from "./fixtures/uk-projections/make.mjs"    in a test
 *   UKD_UK_FIXTURE=complete npm run build                              a site build
 *   node tests/fixtures/uk-projections/make.mjs [name]                  to read the files, in .cache/uk-fixtures/
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FIVE, LIMITS, STARTS, SPAN, forecastFails } from "../../../scripts/model/lib/horizon-design.mjs";

export const MARKER = "INVENTED VALUES, NOT A PROJECTION";
export const FIXTURES = Object.freeze(["complete", "incomplete", "folded", "longer", "further"]);
/** The live file each part of a fixture stands in for. */
export const FIXTURE_FILES = Object.freeze({ published: "ethnic-projections.json", second: "projections-second.json", uk: "uk-projections.json" });
/** Scottish councils the fixtures give a part to. The other 29 show both figures in every year. */
export const SCOTTISH = Object.freeze({ both: "S12000005", secondOnly: "S12000006", floorLine: "S12000008", stopped: "S12000010" });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const NI = "N92000002";
const SIX = ["white_british", ...FIVE];
const r2 = (x) => Math.round(x * 100) / 100;
const row = (white_british, white_other, asian, black, mixed, other) => ({ white_british, white_other, asian, black, mixed, other });
const niRow = (white, asian, black, mixed, other) => ({ white, asian, black, mixed, other });
/** Invented rows for 2031, 2041 and so on. */
const byYear = (...rows) => rows;
/** Those rows over the years of a fixture. A year past the last row repeats it. */
const over = (years, rows) => Object.fromEntries(years.map((y, i) => [y, rows[Math.min(i, rows.length - 1)]]));
/** People in every council, and in Northern Ireland, in every fixture. */
const PEOPLE_2021 = 100000;
const people = (year) => PEOPLE_2021 + (year - 2021) * 100;

const GENTLE = byYear(row(86, 5, 4, 2, 2, 1), row(83.5, 6, 5, 2.25, 2.25, 1), row(81, 7, 6, 2.5, 2.5, 1), row(78.5, 8, 7, 2.75, 2.75, 1));
const GENTLE_SECOND = byYear(row(87, 4.5, 3.5, 2, 2, 1), row(85, 5.5, 4.5, 2, 2, 1), row(83, 6.5, 5.5, 2, 2, 1), row(81, 7.5, 6.5, 2, 2, 1));
/** Mixed four times its share twenty years before, over the counted limit from 2041. */
const STEEP = byYear(row(85, 5, 4, 2, 3, 1), row(78.75, 6, 5, 2.25, 7, 1), row(71.5, 7, 6, 2.5, 12, 1), row(63.25, 8, 7, 2.75, 18, 1));
const STEEP_SECOND = byYear(row(86, 4.5, 3.5, 2, 3, 1), row(80, 5.5, 4.5, 2, 7, 1), row(73, 6.5, 5.5, 2, 12, 1), row(65, 7.5, 6.5, 2, 18, 1));
const COUNCIL = { census: row(88, 4, 3, 2, 2, 1), base: row(89, 3.5, 3, 1.75, 1.75, 1), published: GENTLE, second: GENTLE_SECOND };
const FLOOR_COUNCIL = {
  census: row(89, 4, 3.5, 0.5, 2.5, 0.5),
  base: row(90, 3.5, 3, 0.5, 2.5, 0.5),
  published: byYear(row(88, 4.5, 4, 0.5, 2.5, 0.5), row(86, 5.5, 5, 0.5, 2.5, 0.5), row(84, 6.5, 6, 0.5, 2.5, 0.5), row(82, 7.5, 7, 0.5, 2.5, 0.5)),
  second: byYear(row(89, 4, 3.5, 0.5, 2.5, 0.5), row(88, 4.5, 4, 0.5, 2.5, 0.5), row(87, 5, 4.5, 0.5, 2.5, 0.5), row(86, 5.5, 5, 0.5, 2.5, 0.5)),
};
const NORTHERN_IRELAND = {
  census: niRow(95, 2, 1, 1, 1),
  published: byYear(niRow(92, 3, 2, 2, 1), niRow(88, 4, 2, 4, 2), niRow(83, 5, 3, 7, 2), niRow(77, 6, 4, 10, 3)),
  second: byYear(niRow(93, 3, 1.5, 1.5, 1), niRow(91, 4, 2, 2, 1), niRow(89, 5, 2.5, 2.5, 1), niRow(87, 6, 3, 3, 1)),
};

const counts = (shares) => Object.fromEntries(Object.entries(shares).map(([g, v]) => [g, Math.round((v * PEOPLE_2021) / 100)]));
const read = (file) => JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
const sha = (file) => createHash("sha256").update(readFileSync(path.join(ROOT, file))).digest("hex");

/** withheldYears and withheldBecause for one forecast, as section 2.2 of the contract sets them out. */
export function stops(base, persons, projections) {
  // The limits are approved to 2061. The fixture called longer carries 2071, so here, and only in these
  // invented files, the limits are taken to hold as far as the forecast runs.
  const { from, reasons } = forecastFails({ 2021: base, ...projections }, persons, undefined, Math.max(...Object.keys(projections).map(Number)));
  if (from === null) return { withheldYears: [] };
  return {
    withheldYears: Object.keys(projections).map(Number).filter((y) => y >= from),
    withheldBecause: {
      firstYear: from,
      groups: [...new Set(reasons.filter((r) => r.year === from).map((r) => r.group))],
      reasons: reasons.map(({ year, group, multiple, limit }) => ({ year, group, test: limit === null ? "quarter" : "counted-growth", multiple: Math.round(multiple * 1e4) / 1e4, limit })),
    },
  };
}

/** Values by group with the groups in `none` added into one line. */
function fold(values, none) {
  const out = {};
  for (const [g, v] of Object.entries(values)) if (!none.includes(g)) out[g] = v;
  if (none.length) out.all_other = r2(none.reduce((t, g) => t + (values[g] ?? 0), 0));
  return out;
}
const foldYears = (projections, none) => Object.fromEntries(Object.entries(projections).map(([y, shares]) => [y, fold(shares, none)]));
const white = ({ white_british, white_other, ...rest }) => ({ white: white_british + white_other, ...rest });

/** An invented second figure for an England and Wales council: its 2021 mix, one point a decade moved from White British to White Other. */
const inventedSecond = (g, years) => Object.fromEntries(years.map((y, i) => [y, { ...Object.fromEntries(SIX.map((k) => [k, g[k]])), white_british: r2(g.white_british - (i + 1)), white_other: r2(g.white_other + (i + 1)) }]));

/**
 * @param {string} name  one of FIXTURES
 * @param {any} [live]   the parsed live ethnic-projections.json, which is not changed
 * @returns {{ published: any, second: any, uk: any }}
 */
export function makeFixture(name, live = read(`src/data/live/${FIXTURE_FILES.published}`)) {
  if (!FIXTURES.includes(name)) throw new Error(`no UK projection fixture called "${name}": use ${FIXTURES.join(", ")}`);
  const folded = name === "folded";
  const held = Object.keys(Object.values(live.areas)[0].projections).sort();
  const YEARS = name === "longer" ? [...held, String(Number(held.at(-1)) + 10)] : held, extra = YEARS.slice(held.length);
  const registry = read("src/data/lookups/area-registry.json");
  const scottish = Object.keys(registry.councils).filter((c) => c.startsWith("S12")).sort();
  for (const c of Object.values(SCOTTISH)) if (!scottish.includes(c)) throw new Error(`the fixtures name ${c}, which is not a council in the area registry`);

  // England and Wales: the live records, with the stops of this release and an invented second figure.
  const published = { fixture: MARKER, ...structuredClone(live) };
  // The version stays the live file's: its records are that run's, and pages check it.
  const { modelVersion } = published;
  const yearBasis = Object.fromEntries(YEARS.map((y, i) => [y, ["tested", "carried-on"][i] ?? "illustration"]));
  published.yearBasis = yearBasis;
  published.withholding = { ...published.withholding, limits: { source: "scripts/model/lib/horizon-design.mjs", span: SPAN, starts: [...STARTS], byGroup: structuredClone(LIMITS) } };
  const secondAreas = {}, areas = {}, weights = {};
  /** What the totals are made from: shares before any floor, by role, and the years each may show. */
  const parts = [];
  for (const [code, a] of Object.entries(published.areas)) {
    const base = a.current.groups, persons = a.current.groups_absolute, second = inventedSecond(base, YEARS);
    for (const y of extra) a.projections[y] = { ...a.projections[held.at(-1)] };
    delete a.withheldBecause;
    Object.assign(a, stops(base, persons, a.projections));
    secondAreas[code] = { areaName: a.areaName, projections: second, ...stops(base, persons, second) };
    parts.push({ code, nation: code.startsWith("W") ? "W92000004" : "E92000001", published: a.projections, second, stop: { published: a.withheldYears, second: secondAreas[code].withheldYears } });
  }

  for (const code of scottish) {
    const steep = code === SCOTTISH.secondOnly || (code === SCOTTISH.stopped && name === "incomplete");
    const from = code === SCOTTISH.floorLine ? FLOOR_COUNCIL : steep ? { ...COUNCIL, published: STEEP } : COUNCIL;
    const second = code === SCOTTISH.stopped && name === "incomplete" ? STEEP_SECOND : from.second;
    const projections = over(YEARS, from.published), secondProjections = over(YEARS, second);
    const none = [...new Set([...(code === SCOTTISH.floorLine ? ["black", "other"] : []), ...(folded ? ["mixed", "other"] : [])])].sort((x, y) => SIX.indexOf(x) - SIX.indexOf(y));
    const persons = counts(from.base), areaName = registry.councils[code].name;
    const p = stops(from.base, persons, projections), s = stops(from.base, persons, secondProjections);
    const given = ["mixed", "other"].filter((g) => !none.includes(g));
    areas[code] = {
      areaName, nation: "S92000003", level: "council", scheme: "six",
      census: { year: 2022, basis: "census", source: `${MARKER}: Scotland, census`, total_population: PEOPLE_2021, groups: fold(from.census, none), groups_absolute: fold(counts(from.census), none) },
      base2021: { year: 2021, basis: "model-base", source: `${MARKER}: Scotland, the mix the projection starts from`, total_population: PEOPLE_2021, groups: fold(from.base, none), groups_absolute: fold(persons, none) },
      noFigure: none,
      ...(none.length ? { noFigureBecause: `${MARKER}: the reason these groups have no figure of their own` } : {}),
      published: { projections: foldYears(projections, none), ...p },
      notes: given.length ? [{ groups: given, text: `${MARKER}: the note on Mixed and Other in Scotland` }] : [],
    };
    secondAreas[code] = { areaName, projections: foldYears(secondProjections, none), ...s };
    parts.push({ code, nation: "S92000003", published: projections, second: secondProjections, stop: { published: p.withheldYears, second: s.withheldYears } });
  }

  {
    const { census } = NORTHERN_IRELAND, persons = counts(census);
    const projections = over(YEARS, NORTHERN_IRELAND.published), second = over(YEARS, NORTHERN_IRELAND.second);
    const counted = { year: 2021, basis: "census", source: `${MARKER}: Northern Ireland, census`, total_population: PEOPLE_2021, groups: census, groups_absolute: persons };
    const p = stops(census, persons, projections), s = stops(census, persons, second);
    areas[NI] = {
      areaName: "Northern Ireland", nation: NI, level: "nation", scheme: "five", census: counted, base2021: structuredClone(counted), noFigure: [],
      published: { projections: structuredClone(projections), ...p },
      notes: [{ groups: ["black", "other"], text: `${MARKER}: the note on Black and Other in Northern Ireland` }],
    };
    secondAreas[NI] = { areaName: "Northern Ireland", projections: structuredClone(second), ...s };
    parts.push({ code: NI, nation: NI, published: projections, second, stop: { published: p.withheldYears, second: s.withheldYears } });
  }
  for (const { code } of parts) weights[code] = Object.fromEntries(YEARS.map((y) => [y, people(Number(y))]));

  const total = (members, five, foldGroups, role) => ({
    years: Object.fromEntries(YEARS.map((y) => {
      const sum = {}, filled = [];
      let shown = 0, shownPeople = 0, all = 0;
      for (const m of members) {
        const w = weights[m.code][y], open = (r) => !m.stop[r].includes(Number(y));
        all += w;
        const use = role === "published" && open("published") ? "published" : open("second") ? "second" : null;
        if (!use) continue;
        if (use !== role) filled.push(m.code);
        shown++;
        shownPeople += w;
        let shares = m[use][y];
        if (five && "white_british" in shares) shares = white(shares);
        for (const [g, v] of Object.entries(shares)) sum[g] = (sum[g] ?? 0) + (v * w) / 100;
      }
      // People first, rounded once. The live shares can add up to 100.01, so the parts are taken over their own sum.
      const base = Object.values(sum).reduce((t, v) => t + v, 0);
      const line = {};
      for (const [g, v] of Object.entries(sum)) { const k = foldGroups.includes(g) ? "all_other" : g; line[k] = (line[k] ?? 0) + v; }
      const groups = Object.fromEntries(Object.entries(line).map(([g, v]) => [g, r2((100 * v) / base)]));
      return [y, { groups, complete: shown === members.length, areasShown: shown, areasInTotal: members.length, populationShownPct: r2((100 * shownPeople) / all), filledFromSecond: filled.sort() }];
    })),
  });
  const population = (members) => ({ source: `${MARKER}: population`, years: Object.fromEntries(Array.from({ length: Number(YEARS.at(-1)) - 2023 }, (_, i) => [String(2024 + i), members.length * people(2024 + i)])) });
  const totals = {};
  for (const [code, areaName, nations, five] of [
    ["K04000001", "England and Wales", ["E92000001", "W92000004"], false],
    ["E92000001", "England", ["E92000001"], false],
    ["W92000004", "Wales", ["W92000004"], false],
    ["S92000003", "Scotland", ["S92000003"], false],
    ["K03000001", "Great Britain", ["E92000001", "W92000004", "S92000003"], true],
    ["K02000001", "United Kingdom", ["E92000001", "W92000004", "S92000003", NI], true],
  ]) {
    const members = parts.filter((p) => nations.includes(p.nation)), scotland = nations.includes("S92000003");
    const none = folded && scotland ? ["mixed", "other"] : [];
    totals[code] = {
      name: areaName, scheme: five ? "five" : "six", population: population(members),
      published: total(members, five, none, "published"), second: total(members, five, none, "second"),
      ...(none.length ? { noFigure: none, noFigureBecause: `${MARKER}: the reason these groups have no figure of their own` } : {}),
      ...(scotland && !none.length ? { notes: [{ groups: ["mixed", "other"], text: `${MARKER}: the note on Mixed and Other in Scotland` }] } : {}),
    };
  }
  totals[NI] = {
    name: "Northern Ireland", scheme: "five", population: population(parts.filter((p) => p.code === NI)), published: null, second: null,
    noneBecause: `${MARKER}: Northern Ireland is one area, and its figures are in its own record`,
  };

  // The further year, for its three totals only. Invented: points moved from White British to Asian, more on the first figure.
  const more = name === "further" ? String(Number(YEARS.at(-1)) + 10) : null, FURTHER_CODES = ["K04000001", "E92000001", "W92000004"];
  if (more) for (const code of FURTHER_CODES) {
    const t = totals[code], lastYear = YEARS.at(-1), ending = t.population.years[lastYear], one = parts.find((m) => (code === "W92000004" ? m.nation === code : m.nation === "E92000001")).code;
    for (let y = Number(lastYear) + 1; y <= Number(more); y++) t.population.years[y] = ending;
    for (const role of ["published", "second"]) {
      const before = t[role].years[lastYear];
      const moved = role === "published" ? 12 : 3, groups = { ...before.groups, white_british: r2(before.groups.white_british - moved), asian: r2(before.groups.asian + moved) };
      t[role].years[more] = { ...structuredClone(before), groups, filledFromSecond: role === "published" ? [...new Set([...before.filledFromSecond, one])].sort() : [], neitherFigure: [one] };
    }
  }

  const record = (file, result, note) => ({ result, record: file, recordSha256: sha(file), note: `${MARKER}: ${note}` });
  const benchmark = () => record("src/data/live/out-of-sample-validation.json", "benchmark", "the back-test of England and Wales");
  const ew = Object.keys(published.areas);
  const uk = {
    fixture: MARKER, schema: "ukd-uk-projections/1", status: "published", modelVersion, lastUpdated: live.lastUpdated,
    yearBasis: { ...yearBasis }, ...(more ? { furtherTotals: { yearBasis: { [more]: "fifty-years" }, codes: FURTHER_CODES } } : {}), rules: { published: "same-rate", second: "same-number" },
    nations: {
      E92000001: { status: "shown", backTest: benchmark(), areasTested: ew.filter((c) => c.startsWith("E")).length },
      W92000004: { status: "shown", backTest: benchmark(), areasTested: ew.filter((c) => c.startsWith("W")).length },
      S92000003: { status: "central-only", backTest: record("docs/model/scotland-back-test-2026-12-31.json", "pass-without-ranges", "the back-test of Scotland"), areasTested: scottish.length },
      [NI]: { status: "central-only", backTest: record("docs/model/ni-back-test-2026-12-31.json", "pass", "the back-test of Northern Ireland"), areasTested: 1 },
    },
    areas, totals, weights,
  };
  const second = { fixture: MARKER, schema: "ukd-projections-second/1", status: "published", modelVersion, lastUpdated: live.lastUpdated, rule: "same-number", areas: secondAreas };
  return { published, second, uk };
}

/**
 * The table of alternatives (projection-scenarios.json) with the extra year, repeated from the
 * year before it. The methodology page stops the build when that file and the projection do
 * not hold the same years, so a build of `longer` needs both.
 */
function longerScenarios(years) {
  const file = read("src/data/live/projection-scenarios.json"), last = file.years.at(-1);
  for (const y of years.filter((x) => !file.years.includes(x))) {
    file.years.push(y);
    for (const entry of Object.values(file.areas)) for (const alternative of Object.values(entry)) if (alternative?.[last]) alternative[y] = structuredClone(alternative[last]);
  }
  return { fixture: MARKER, ...file };
}

/** Writes one fixture's files, under the live files' names, and gives the path of each. */
export function writeFixture(name, dir = path.join(ROOT, ".cache/uk-fixtures", name)) {
  const files = makeFixture(name);
  mkdirSync(dir, { recursive: true });
  const contents = { ...files, ...(name === "longer" ? { scenarios: longerScenarios(Object.keys(files.uk.yearBasis)) } : {}) };
  return Object.fromEntries(Object.entries(contents).map(([part, content]) => {
    const to = path.join(dir, FIXTURE_FILES[part] ?? "projection-scenarios.json");
    writeFileSync(to, JSON.stringify(content, null, 1));
    return [part, to];
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const name of process.argv[2] ? [process.argv[2]] : FIXTURES) for (const file of Object.values(writeFixture(name))) console.log(path.relative(process.cwd(), file));
}
