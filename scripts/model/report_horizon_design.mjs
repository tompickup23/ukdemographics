#!/usr/bin/env node
/**
 * Dry run of docs/model/UK_HORIZON_DESIGN.md (approved 31 December 2026, not yet used by the site): what it would
 * show and withhold in England and Wales and Northern Ireland, and the numbers in the
 * note. It reads held files, prints, and writes nothing. It never reads Scotland.
 *
 *   node scripts/model/report_horizon_design.mjs [--dir data/model/growth-study]
 *
 * The folder is the one compare_growth_forecasts.mjs and score_growth_study.mjs write.
 * Working figures, not for publication.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { median } from "./lib/error-bands.mjs";
import { FLOOR } from "./lib/figure-floor.mjs";
import { CALIBRATION_GROUPS } from "./lib/hp-core.mjs";
import { FIVE, forecastFails, HORIZON_DESIGN, LIMITS, limitsFrom, observedGrowth, STARTS, whatToShow, YEARS } from "./lib/horizon-design.mjs";

const SIX = ["white_british", ...FIVE], LATER = YEARS.slice(1);
const NAMES = { white: "White", white_british: "White British", white_other: "White Other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other" };
const read = (f) => JSON.parse(readFileSync(f, "utf8")), r2 = (x) => Math.round(x * 100) / 100, f2 = (x) => x.toFixed(2);
const at = (v, p) => [...v].sort((a, b) => a - b)[Math.ceil(p * v.length - 1e-9) - 1];
const london = (c) => c.startsWith("E09");

export const FILES = (dir) => ({
  published: path.join(dir, "forward/RO.json"), second: path.join(dir, "forward/GM.json"),
  testPublished: path.join(dir, "backtest/age-sex-RO.json"), testSecond: path.join(dir, "backtest/age-sex-GM.json"),
  niPublished: path.join(dir, "nations/northern-ireland/run/forecast.json"), niSecond: path.join(dir, "nations/northern-ireland/run/forecast-gain-shared.json"),
});
export const missing = (dir) => Object.values(FILES(dir)).filter((f) => !existsSync(f));

export function design(dir) {
  const F = FILES(dir), live = read("src/data/live/ethnic-projections.json").areas, alias = read("src/data/lookups/area-code-aliases.json").aliases;
  const councils = (file) => Object.fromEntries(Object.entries(read(file).areas).map(([code, t]) => [alias[code] ?? code, Object.fromEntries(YEARS.map((y) => {
    const people = Object.fromEntries(SIX.map((g) => [g, CALIBRATION_GROUPS[g].reduce((n, e) => n + (t[y].eth[e] || 0), 0)]));
    return [y, { total: t[y].total, people, shares: Object.fromEntries(SIX.map((g) => [g, r2((100 * people[g]) / t[y].total)])) }];
  }))]));
  const ew = { published: councils(F.published), second: councils(F.second) }, codes = Object.keys(live);
  const shares = (years) => Object.fromEntries(YEARS.map((y) => [y, years[y].shares]));
  for (const c of codes) for (const y of LATER) for (const g of SIX) if (ew.published[c][y].shares[g] !== live[c].projections[y][g]) throw new Error(`${F.published} is not the live file: ${c} ${y} ${g}`);

  const back = { published: read(F.testPublished).areas, second: new Map(read(F.testSecond).areas.map((r) => [r.code, r])) };
  const observed = observedGrowth([...back.second.values()]), derived = limitsFrom(observed);

  const outcome = Object.fromEntries(codes.map((c) => [c, whatToShow(shares(ew.published[c]), shares(ew.second[c]), live[c].current.groups_absolute)]));

  // The gap between the two rules, and whether the 2021 census fell in it.
  const gap = {}, held = {}, inRange = { 2031: 0, 2041: 0 };
  for (const g of SIX) {
    gap[g] = Object.fromEntries(LATER.map((y) => { const w = codes.map((c) => Math.abs(ew.published[c][y].shares[g] - ew.second[c][y].shares[g])); return [y, { median: median(w), p90: at(w, 0.9), largest: Math.max(...w) }]; }));
    const width = (c) => { const r = live[c].ranges.years[2041][g]; return r.high - r.low; };
    gap[g].range2041 = median(codes.map(width));
    gap[g].narrowerThan2041 = Object.fromEntries([2051, 2061].map((y) => [y, codes.filter((c) => Math.abs(ew.published[c][y].shares[g] - ew.second[c][y].shares[g]) < width(c)).length]));
    for (const y of [2031, 2041]) inRange[y] += codes.filter((c) => { const r = live[c].ranges.years[y][g], x = ew.second[c][y].shares[g]; return x >= r.low && x <= r.high; }).length;
    const rows = back.published.map((r) => { const p = [r.predicted[g], back.second.get(r.code).predicted[g]]; return { code: r.code, low: Math.min(...p), high: Math.max(...p), actual: r.actual[g], mid: (p[0] + p[1]) / 2, p }; });
    const count = (k) => rows.filter((r) => k(r) && r.actual >= r.low && r.actual <= r.high).length, miss = (x) => rows.reduce((t, r) => t + Math.abs(x(r) - r.actual), 0) / rows.length;
    const wide = rows.filter((r) => r.high - r.low >= 0.5);
    held[g] = { all: count(() => true), rest: count((r) => !london(r.code)), london: count((r) => london(r.code)), above: rows.filter((r) => r.actual > r.high).length, below: rows.filter((r) => r.actual < r.low).length, wide: wide.length, wideHeld: wide.filter((r) => r.actual >= r.low && r.actual <= r.high).length, miss: { published: miss((r) => r.p[0]), second: miss((r) => r.p[1]), middle: miss((r) => r.mid) } };
  }

  // National shares of the people projected: as shown today, with the second figure where the published one goes, and the second alone.
  const sum = (pick, y) => { let total = 0, n = 0; const t = Object.fromEntries(SIX.map((g) => [g, 0])); for (const c of codes) { const k = pick(c, y); if (!k) continue; const a = ew[k][c][y]; n++; total += a.total; for (const g of SIX) t[g] += a.people[g]; } return { councils: n, shares: Object.fromEntries(SIX.map((g) => [g, r2((100 * t[g]) / total)])) }; };
  const publishedOpen = (c, y) => /both|published/.test(outcome[c].years[y]);
  const national = Object.fromEntries(LATER.map((y) => [y, {
    today: sum((c) => (live[c].withheldYears.includes(y) ? null : "published"), y),
    published: { ...sum((c) => (publishedOpen(c, y) ? "published" : outcome[c].years[y] === "second only" ? "second" : null), y), filled: codes.filter((c) => outcome[c].years[y] === "second only").length },
    second: sum(() => "second", y),
  }]));
  // The home page weights each council by its 2021 population.
  const home = (pick, y) => { let p = 0, t = 0; for (const c of codes) { const k = pick(c, y); if (!k) continue; const n = live[c].current.total_population; p += n; t += n * ew[k][c][y].shares.white_british; } return r2(t / p); };
  const homePage = Object.fromEntries([2051, 2061].map((y) => [y, { today: home((c) => (live[c].withheldYears.includes(y) ? null : "published"), y), design: home((c) => (publishedOpen(c, y) ? "published" : "second"), y) }]));

  const niShares = (file) => { const n = read(file).nation; return { shares: Object.fromEntries(YEARS.map((y) => [y, Object.fromEntries(Object.entries(n[y].broad).map(([g, x]) => [g, r2((100 * x) / n[y].total)]))])), persons: n[2021].broad }; };
  const p = niShares(F.niPublished), s = niShares(F.niSecond), ni = { published: p.shares, second: s.shares, ...{ outcome: whatToShow(p.shares, s.shares, p.persons) } };

  // England and Wales as one area, on every council's figures under each rule.
  const whole = Object.fromEntries(["published", "second"].map((k) => [k, Object.fromEntries(YEARS.map((y) => [y, sum(() => k, y).shares]))]));
  const nation = whatToShow(whole.published, whole.second, Object.fromEntries(FIVE.map((g) => [g, codes.reduce((t, c) => t + live[c].current.groups_absolute[g], 0)])));

  const councilYears = codes.flatMap((c) => LATER.map((y) => ({ today: !live[c].withheldYears.includes(y), then: outcome[c].years[y] })));
  const change = {
    publishedGoes: councilYears.filter((x) => x.today && x.then === "second only").length,
    yearLost: councilYears.filter((x) => x.today && x.then === "withheld").length,
    yearReturns: councilYears.filter((x) => !x.today && x.then !== "withheld").length,
    underHalf2051: [codes.filter((c) => !live[c].withheldYears.includes(2051) && ew.published[c][2051].shares.white_british < 50).length, codes.filter((c) => publishedOpen(c, 2051) && ew.published[c][2051].shares.white_british < 50).length],
  };

  // Other ways of setting the limits, each over the same two forecasts.
  const settings = {
    "as proposed": {}, "outside London only": { keep: (r) => !london(r.code) }, "500 people at each end": { floor: 500 }, "2,000 people at each end": { floor: 2000 },
    "99th in 100, not the highest": { at: 0.99 }, "10 councils enough, not 20": { minObserved: 10 }, "only the same starting share, not higher ones": { upTo: true }, "all five groups together": { minObserved: Infinity },
  };
  const tried = Object.entries(settings).map(([name, o]) => {
    const l = Object.fromEntries(Object.entries(limitsFrom(observedGrowth([...back.second.values()], o), o)).map(([g, v]) => [g, v.map((x) => x.limit)]));
    const lost = (k) => codes.filter((c) => forecastFails(shares(ew[k][c]), live[c].current.groups_absolute, l).reasons.some((r) => r.limit !== null)).length;
    const from = (x) => forecastFails(x, p.persons, l).from;
    return { name, published: lost("published"), second: lost("second"), niPublished: from(p.shares), niSecond: from(s.shares) };
  });
  // The strict reading: growth since 2021, however long, held to twenty years' growth.
  const strict = (sh, persons) => FIVE.some((g) => sh[2021][g] > 0 && persons[g] >= FLOOR && LATER.slice(1).some((y) => Math.round((1e4 * sh[y][g]) / sh[2021][g]) / 1e4 > LIMITS[g][STARTS.findLastIndex((x) => sh[2021][g] >= x)]));
  const strictly = { published: codes.filter((c) => strict(shares(ew.published[c]), live[c].current.groups_absolute)).length, second: codes.filter((c) => strict(shares(ew.second[c]), live[c].current.groups_absolute)).length, niSecond: strict(s.shares, p.persons) };
  return { live, codes, observed, derived, outcome, gap, held, inRange, national, nation, change, homePage, ni, tried, strictly };
}

/** The tables of the note, in Markdown. The test looks for every row in it. */
export function tables(d) {
  const t = {}, table = (id, title, head, rows) => { t[id] = { title, lines: [`| ${head.join(" | ")} |`, `|${"---|".repeat(head.length)}`, ...rows.map((r) => `| ${r.join(" | ")} |`)] }; };
  table("limits", "Limits: the most a share grew in twenty years, from that starting share or higher", ["Group", "Under 0.5%", ...STARTS.slice(1).map((s) => `${s}% or more`)], FIVE.map((g) => [NAMES[g], ...d.derived[g].map((x) => `${f2(x.limit)}${x.own ? "" : "*"}`)]));
  table("setBy", "Who sets them", ["Group", "Under 0.5%", ...STARTS.slice(1).map((s) => `${s}% or more`)], FIVE.map((g) => [NAMES[g], ...d.derived[g].map((x) => `${x.name}${x.own ? "" : `, ${NAMES[x.group]}`} (${x.councils})`)]));
  table("gap", "Gap between the two rules across the 318 councils, points of share: middle, 9th in 10, largest", ["Group", ...LATER, "2041 range, middle width", "Gap narrower than that range, 2061"], SIX.map((g) => [NAMES[g], ...LATER.map((y) => `${f2(d.gap[g][y].median)}, ${f2(d.gap[g][y].p90)}, ${f2(d.gap[g][y].largest)}`), f2(d.gap[g].range2041), d.gap[g].narrowerThan2041[2061]]));
  table("held", "Did the 2021 census fall between the two?", ["Group", "All 318", "Outside London (285)", "London (33)", "Census above both", "Census below both"], SIX.map((g) => { const h = d.held[g]; return [NAMES[g], `${h.all} (${Math.round((100 * h.all) / 318)}%)`, h.rest, h.london, h.above, h.below]; }));
  table("middle", "Average miss in 2021, points", ["Group", "Published rule", "Second rule", "Halfway between"], SIX.map((g) => [NAMES[g], ...Object.values(d.held[g].miss).map(f2)]));
  table("ni", "Northern Ireland: published rule, second rule", ["Group", ...YEARS], ["white", ...FIVE.filter((g) => d.ni.published[2021][g] !== undefined)].map((g) => [NAMES[g], f2(d.ni.published[2021][g]), ...LATER.map((y) => `${f2(d.ni.published[y][g])}, ${f2(d.ni.second[y][g])}`)]));
  table("national", "England and Wales, White British share", ["Year", "Published figure as shown today", "Published figure under the design", "Second figure"], LATER.map((y) => { const n = d.national[y]; return [y, `${f2(n.today.shares.white_british)} (${n.today.councils} councils)`, `${f2(n.published.shares.white_british)} (all 318, second figure in ${n.published.filled})`, `${f2(n.second.shares.white_british)} (all 318)`]; }));
  table("tried", "Other ways of setting the limits: councils where a forecast is over one", ["Limits", "Published rule", "Second rule", "Northern Ireland, published rule from", "Northern Ireland, second rule from"], d.tried.map((x) => [x.name, x.published, x.second, x.niPublished ?? "none", x.niSecond ?? "none"]));
  return t;
}

const why = (x, y) => x.reasons.filter((r) => r.year === y).map((r) => `${NAMES[r.group]} ${f2(r.multiple)} times${r.limit === null ? " its 2021 share and 25 per cent or more (the site's rule today)" : ` in twenty years, limit ${f2(r.limit)}`}`).join("; ");

export function report(d) {
  const out = [`Dry run of ${HORIZON_DESIGN}, which is proposed and not approved.`, "Nothing is withheld and no file is written. Working figures, not for publication."];
  for (const { title, lines } of Object.values(tables(d))) out.push("", title, "", ...lines);
  out.push("", `* fewer than 20 councils of the group: all five groups together. Second figure inside the published range: ${d.inRange[2031]} of 1908 in 2031, ${d.inRange[2041]} of 1908 in 2041.`);
  out.push(`Growth since 2021 held to twenty years' growth, however long: ${d.strictly.published} councils on the published rule, ${d.strictly.second} on the second, Northern Ireland's second rule ${d.strictly.niSecond ? "over" : "within"}.`);
  out.push(`Home page White British share, councils weighted by 2021 population: ${[2051, 2061].map((y) => `${y} ${f2(d.homePage[y].today)} today, ${f2(d.homePage[y].design)} under the design`).join("; ")}.`);
  out.push("", "England and Wales, 318 councils: what each year would show");
  for (const y of LATER) { const n = {}; for (const c of d.codes) n[d.outcome[c].years[y]] = (n[d.outcome[c].years[y]] ?? 0) + 1; out.push(`  ${y}: ${Object.entries(n).sort().map(([k, v]) => `${k} ${v}`).join(", ")}`); }
  out.push(`  As one area, with every council in: ${LATER.map((y) => `${y} ${d.nation.years[y]}`).join(", ")}.`);
  out.push(`  Council-years against today: ${d.change.yearLost} lost, ${d.change.yearReturns} returned, ${d.change.publishedGoes} where the published figure goes and the second stays.`);
  out.push(`  Councils under 50 per cent White British in 2051 on the published figure: ${d.change.underHalf2051[0]} today, ${d.change.underHalf2051[1]} under the design.`);
  out.push("", "Councils where the published figure goes, and what is shown there today:");
  for (const c of d.codes) { const o = d.outcome[c], from = o.published.from; if (from) out.push(`  ${d.live[c].areaName}: published figure to ${from - 10}, second figure to ${o.second.from ? o.second.from - 10 : 2061}. Today shown to ${d.live[c].withheldYears.length ? d.live[c].withheldYears[0] - 10 : 2061}. ${from}: ${why(o.published, from)}`); }
  out.push("", "Northern Ireland, one area:");
  for (const y of LATER) out.push(`  ${y}: ${d.ni.outcome.years[y]}${why(d.ni.outcome.published, y) ? `. Published rule: ${why(d.ni.outcome.published, y)}` : ""}`);
  out.push("", "Scotland: not read, not run.");
  return out.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--dir"), dir = i > 0 ? process.argv[i + 1] : "data/model/growth-study", gone = missing(dir);
  if (gone.length) { console.error(`no held forecasts to read (${gone.join(", ")}). Make them with score_growth_study.mjs --run and compare_growth_forecasts.mjs --run.`); process.exit(1); }
  console.log(report(design(dir)));
}
