import { afterAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HORIZON_RULE, horizonFor, horizonOfForecast, LATER_YEARS, LIMITS, reportHorizon, TESTED_YEAR, TODAY } from "../scripts/model/lib/horizon-rule.mjs";
import { LABELS } from "../scripts/model/lib/backtest-score.mjs";
import { FLOOR } from "../scripts/model/lib/figure-floor.mjs";
import { RUNAWAY_CEILING_PCT, RUNAWAY_MULTIPLE, WITHHOLDING_CHECKED_GROUPS } from "../src/lib/projection-plausibility";

const doc = readFileSync(HORIZON_RULE, "utf8");
const live = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8"));
const FIVE = Object.keys(LIMITS), YEARS = [TESTED_YEAR, ...LATER_YEARS];
const sharesOf = (a) => ({ 2021: a.current.groups, ...a.projections });
const at = (v, p) => v[Math.ceil(p * v.length - 1e-9) - 1];

describe("the note", () => {
  it("is marked as proposed, has every limit and no dash", () => {
    expect(doc).toMatch(/^\*\*Status: proposed, not approved\.\*\*/m);
    for (const g of FIVE) expect(doc).toContain(`| ${LABELS[g]} | ${LATER_YEARS.map((y) => LIMITS[g][y].toFixed(2)).join(" | ")} |`);
    expect(doc).not.toMatch(/[–—]| - /);
  });
  it("keeps the site's rule today as it is", () => {
    expect(TODAY).toEqual({ ceilingPct: RUNAWAY_CEILING_PCT, multiple: RUNAWAY_MULTIPLE });
    expect([...WITHHOLDING_CHECKED_GROUPS].sort()).toEqual([...FIVE].sort());
  });
});

/** Every England and Wales number, worked out again. Frozen at v8.1: a later run does not move the limits. */
describe.skipIf(live.modelVersion !== "8.1" && live.modelVersion !== "v8.1")("the limits, from the published file", () => {
  const areas = Object.entries(live.areas).map(([code, a]) => ({ code, name: a.areaName, a }));
  const has = (r, g) => r.a.current.groups_absolute[g] >= FLOOR;
  const multiple = (r, g, y) => r.a.projections[y][g] / r.a.current.groups[g];
  const shown = (g, y) => areas.filter((r) => has(r, g) && !r.a.withheldYears.includes(y)).map((r) => ({ m: multiple(r, g, y), name: r.name, code: r.code })).sort((x, y2) => x.m - y2.m);

  it("are the highest multiple shown, rounded up", () => {
    for (const g of FIVE) for (const y of LATER_YEARS) expect(LIMITS[g][y], `${g} ${y}`).toBeCloseTo(Math.ceil(shown(g, y).at(-1).m * 100) / 100, 9);
  });

  it("and the table beside them is the note's", () => {
    for (const g of FIVE) for (const y of YEARS) {
      const rows = shown(g, y), v = rows.map((r) => r.m), outside = rows.filter((r) => !r.code.startsWith("E09"));
      expect(doc).toContain(`| ${LABELS[g]} | ${y} | ${v.length} | ${at(v, 0.5).toFixed(2)} | ${at(v, 0.99).toFixed(2)} | ${v.at(-1).toFixed(2)} | ${rows.at(-1).name} |`);
      expect(outside.at(-1).name).toBe(rows.at(-1).name);
    }
    const low = areas.filter((r) => r.a.current.groups.mixed <= 1 && r.a.current.groups_absolute.mixed >= 500);
    expect(low).toHaveLength(21);
    expect(Math.max(...low.map((r) => multiple(r, "mixed", 2041))).toFixed(2)).toBe("2.49");
  });

  it("withhold nothing in England and Wales that is not withheld today", () => {
    for (const r of areas) {
      const h = horizonFor(sharesOf(r.a), r.a.current.groups_absolute);
      expect(YEARS.filter((y) => h.from && y >= h.from), r.name).toEqual(r.a.withheldYears);
    }
    // Two figures of under 1,000 people are over a limit, and are not tested.
    const small = areas.flatMap((r) => FIVE.flatMap((g) => LATER_YEARS.filter((y) => !has(r, g) && !r.a.withheldYears.includes(y) && r.a.current.groups[g] > 0 && multiple(r, g, y) > LIMITS[g][y]).map((y) => `${r.name} ${g} ${y} ${r.a.current.groups_absolute[g]}`)));
    expect(small.sort()).toEqual(["Hartlepool black 2061 445", "Merthyr Tydfil other 2061 227"]);
  });

  it("at the 99th in 100 would withhold what the note says", () => {
    for (const [from, years, councils] of [[2041, 34, 14], [2031, 54, 18]]) {
      const cut = Object.fromEntries(FIVE.map((g) => [g, Object.fromEntries(YEARS.map((y) => [y, at(shown(g, y).map((r) => r.m), 0.99)]))]));
      const lost = areas.map((r) => {
        const open = YEARS.filter((y) => !r.a.withheldYears.includes(y));
        const first = open.find((y) => y >= from && FIVE.some((g) => has(r, g) && multiple(r, g, y) > cut[g][y] + 1e-9));
        return first ? open.filter((y) => y >= first).length : 0;
      }).filter(Boolean);
      expect([lost.reduce((a, b) => a + b, 0), lost.length]).toEqual([years, councils]);
      expect(doc).toContain(`from ${from} | ${years} council-years in ${councils} councils |`);
    }
    const later = (y) => areas.filter((r) => !r.a.withheldYears.includes(y)).length;
    expect(doc).toContain(`${later(2051) + later(2061)} council-years in ${later(2051)} councils`);
  });
});

describe("the rule, on invented shares", () => {
  const flat = (v) => ({ 2021: { mixed: 1 }, ...Object.fromEntries(YEARS.map((y, i) => [y, { mixed: v[i] }])) });
  const people = { mixed: 5000 };
  it("holds at the limit, trips above it, and takes every later year", () => {
    expect(horizonFor(flat([1, 2.5, 4.22, 7.32]), people)).toEqual({ from: null, reasons: [] });
    expect(horizonFor(flat([1, 2.51, 2.51, 2.51]), people)).toMatchObject({ from: 2041, reasons: [{ year: 2041, group: "mixed", rule: "limit", limit: 2.5 }] });
  });
  it("leaves 2031 to the back-test, but not to nothing: the site's rule still reads it", () => {
    expect(horizonFor(flat([9, 2, 2, 2]), people).from).toBeNull();
    expect(horizonFor(flat([25, 2, 2, 2]), people)).toMatchObject({ from: 2031, reasons: [{ rule: "today" }] });
  });
  it("does not hold a group under the floor to the limits, and stops on a gap", () => {
    expect(horizonFor(flat([1, 9, 9, 9]), { mixed: FLOOR - 1 }).from).toBeNull();
    expect(() => horizonFor(flat([1, 2, 2, undefined]), people)).toThrow(/no 2061 share for mixed/);
    expect(() => horizonFor(flat([1, 2, 2, 2]), {})).toThrow(/number of people in mixed/);
  });
});

describe("--horizon-check", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "horizon-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const row = (mixed) => ({ total: 100000, broad: { white: 100000 - mixed - 50, mixed, all_other: 50 } });
  const years = (v) => Object.fromEntries([2021, ...YEARS].map((y, i) => [y, row(v[i])]));
  const made = { areas: { A: years([1000, 1500, 2000, 3000, 4000]), B: years([1000, 2000, 3000, 4000, 9000]) }, nation: years([1000, 1700, 2500, 3500, 6500]) };
  const run = (...args) => { const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", "northern-ireland", "--horizon-check", "--inputs", dir, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };

  it("reads a forecast, says what would go, and writes nothing", () => {
    expect(run().out).toMatch(/no forecast to read/);
    const folder = path.join(dir, "northern-ireland", "run");
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, "forecast.json"), JSON.stringify(made));
    const r = run();
    expect(r.status).toBe(0);
    expect(r.out).toContain("Dry run of a proposed rule");
    expect(r.out).toContain("Northern Ireland as a whole: nothing withheld");
    expect(r.out).toContain("Councils: 1 of 2 lose a year");
    expect(r.out).toContain("B: 2041 and every later year withheld");
    expect(r.out).not.toMatch(/[–—]| - /);
    expect(readdirSync(folder)).toEqual(["forecast.json"]);
    expect(run("--back-test").out).toMatch(/use it on its own/);
  });

  const NI = "data/model/nations/northern-ireland/run/forecast.json";
  it.skipIf(!existsSync(NI))("gives the Northern Ireland result in the note", () => {
    const h = horizonOfForecast(JSON.parse(readFileSync(NI, "utf8")));
    expect(h.nation.from).toBe(2041);
    expect([...new Set(h.nation.reasons.map((r) => r.group))].sort()).toEqual(["black", "mixed"]);
    for (const r of h.nation.reasons) expect(doc).toMatch(new RegExp(`\\| ${LABELS[r.group]} \\| ${r.year} \\|.*\\*\\*${r.multiple.toFixed(2)}\\*\\* \\|`));
    expect(reportHorizon(h, "Northern Ireland")).not.toContain("Councils:");
  });

  const ROWS = "data/model/v81/raw/out-of-sample.json";
  it.skipIf(!existsSync(ROWS))("the table of two decades is the back-test's own rows", () => {
    const rest = JSON.parse(readFileSync(ROWS, "utf8")).areas.filter((r) => r.type !== "London borough");
    for (const g of FIVE) {
      const x = rest.filter((r) => r.start.share2001[g] > 0 && (r.start.share2011[g] * r.start.total2011) / 100 >= FLOOR && r.actual[g] > 0).map((r) => [Math.log(r.start.share2011[g] / r.start.share2001[g]), Math.log(r.actual[g] / r.start.share2011[g])]);
      const mean = (k) => x.reduce((t, r) => t + r[k], 0) / x.length, a = mean(0), b = mean(1);
      const slope = x.reduce((t, r) => t + (r[0] - a) * (r[1] - b), 0) / x.reduce((t, r) => t + (r[0] - a) ** 2, 0);
      expect(doc).toContain(`| ${LABELS[g]} | ${x.length} | ${Math.exp(a).toFixed(2)} times | ${Math.exp(b).toFixed(2)} times | ${slope.toFixed(2)} |`);
      expect(doc).toContain(`${LABELS[g]} ${(b / a).toFixed(2)}`);
    }
  });
});
