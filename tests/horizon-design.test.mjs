import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { FLOOR } from "../scripts/model/lib/figure-floor.mjs";
import { FIVE, forecastFails, HORIZON_DESIGN, LIMITS, limitsFrom, observedGrowth, STARTS, TODAY, whatToShow, YEARS } from "../scripts/model/lib/horizon-design.mjs";
import { design, missing, report, tables } from "../scripts/model/report_horizon_design.mjs";
import { RUNAWAY_CEILING_PCT, RUNAWAY_MULTIPLE, WITHHOLDING_CHECKED_GROUPS } from "../src/lib/projection-plausibility";

const doc = readFileSync(HORIZON_DESIGN, "utf8"), DIR = "data/model/growth-study";
const live = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8"));
const NAMES = { white_other: "White Other", asian: "Asian", black: "Black", mixed: "Mixed", other: "Other" };
const LATER = YEARS.slice(1);

describe("the note", () => {
  it("is marked as approved, has every limit and no dash, and the first rule points to it", () => {
    expect(doc).toMatch(/^\*\*Status: approved\.\*\*/m);
    expect(doc).not.toMatch(/[–—]| - |&[mn]dash;/);
    for (const g of FIVE) {
      expect(LIMITS[g]).toHaveLength(STARTS.length);
      const row = doc.split("\n").find((l) => l.startsWith(`| ${NAMES[g]} | ${LIMITS[g][0].toFixed(2)} |`));
      expect(row?.replaceAll("*", "")).toBe(`| ${NAMES[g]} | ${LIMITS[g].map((x) => x.toFixed(2)).join(" | ")} |`);
    }
    expect(readFileSync("docs/model/UK_HORIZON_RULE.md", "utf8")).toMatch(/Superseded as a recommendation.*UK_HORIZON_DESIGN\.md/);
  });
  it("keeps the site's rule today as it is", () => {
    expect(TODAY).toEqual({ ceilingPct: RUNAWAY_CEILING_PCT, multiple: RUNAWAY_MULTIPLE });
    expect([...WITHHOLDING_CHECKED_GROUPS].sort()).toEqual([...FIVE].sort());
  });
});

/** Frozen at v8.1: a later run is held to the limits and gets its own answer. */
describe.skipIf(!/^v?8\.1\b/.test(live.modelVersion))("the published figures in the live file", () => {
  const councils = Object.values(live.areas).map((a) => ({ name: a.areaName, today: a.withheldYears, fails: forecastFails({ 2021: a.current.groups, ...a.projections }, a.current.groups_absolute) }));
  it("are all council years shown today but the seven the note names", () => {
    const goes = councils.flatMap((c) => LATER.filter((y) => c.fails.from !== null && y >= c.fails.from && !c.today.includes(y)).map((y) => `${c.name} ${y}`));
    expect(goes.sort()).toEqual(["Ashfield 2051", "Ashfield 2061", "Caerphilly 2061", "Enfield 2041", "North Warwickshire 2061", "Rhondda Cynon Taf 2061", "Sunderland 2061"]);
    for (const c of councils) expect(LATER.filter((y) => c.today.includes(y) && !(y >= c.fails.from)), c.name).toEqual([]); // nothing withheld today passes
    expect(LATER.map((y) => councils.filter((c) => c.fails.from === null || y < c.fails.from).length)).toEqual([318, 317, 313, 299]);
  });
});

describe("the rule, on invented shares", () => {
  it("refuses a year with no approved limit, and a forecast that skips a step", () => {
    const flat = (...ys) => Object.fromEntries([2021, ...ys].map((y) => [y, { mixed: 2 }])), few = { mixed: 5000 };
    expect(forecastFails(flat(2031, 2041, 2051, 2061), few).from).toBeNull();
    expect(() => forecastFails(flat(2031, 2041, 2051, 2061, 2071), few)).toThrow(/no limit is approved for 2071/);
    expect(forecastFails(flat(2031, 2041, 2051, 2061, 2071), few, LIMITS, 2071).from).toBeNull();
    expect(() => forecastFails(flat(2031, 2051), few)).toThrow(/no 2041 share/);
    expect(() => forecastFails(flat(), few)).toThrow(/no projected year/);
  });
  const mixed = (...v) => Object.fromEntries(YEARS.map((y, i) => [y, { mixed: v[i] }])), people = { mixed: 5000 };
  it("holds at a limit, stops above it, and reads every twenty years from its own start", () => {
    expect(forecastFails(mixed(1, 2, 3.62, 4.9, 8), people)).toEqual({ from: null, reasons: [] }); // 2 to 4.9 is 2.45, 3.62 to 8 is 2.21
    expect(forecastFails(mixed(1, 1.9, 3.63, 4, 4), people)).toMatchObject({ from: 2041, reasons: [{ year: 2041, group: "mixed", limit: 3.62 }] });
    expect(forecastFails(mixed(1, 2, 3, 4.97, 5), people)).toMatchObject({ from: 2051, reasons: [{ limit: 2.48 }] });
  });
  it("leaves 2031 to the back-test and the site's rule", () => {
    expect(forecastFails(mixed(1, 9, 3, 3, 3), people).from).toBeNull();
    expect(forecastFails(mixed(1, 25, 3, 3, 3), people)).toMatchObject({ from: 2031, reasons: [{ limit: null }] });
  });
  it("does not hold a group under the floor to the limits, and stops on a gap", () => {
    expect(forecastFails(mixed(1, 2, 9, 9, 9), { mixed: FLOOR - 1 }).from).toBeNull();
    expect(() => forecastFails(mixed(1, 2, 3, undefined, 4), people)).toThrow(/no 2051 share for mixed/);
    expect(() => forecastFails(mixed(1, 2, 3, 3, 3), {})).toThrow(/number of people in mixed/);
  });
  it("withholds a year only when neither forecast may be shown", () => {
    const fast = mixed(1, 2, 4, 8, 16), slow = mixed(1, 1.3, 1.6, 1.9, 2.2), late = mixed(1, 1.5, 3, 5.5, 9);
    expect(whatToShow(fast, slow, people).years).toEqual({ 2031: "both", 2041: "second only", 2051: "second only", 2061: "second only" });
    expect(whatToShow(fast, late, people).years).toEqual({ 2031: "both", 2041: "second only", 2051: "withheld", 2061: "withheld" });
    expect(whatToShow(slow, fast, people).years[2061]).toBe("published only");
    expect(whatToShow(fast, null, people).years).toEqual({ 2031: "published only", 2041: "withheld", 2051: "withheld", 2061: "withheld" });
  });
  it("counts growth only where the group has the people at both ends", () => {
    const row = (from, to, n) => ({ code: "E1", areaName: "A", start: { total2001: 100000, share2001: { mixed: from } }, actual: { mixed: to }, growth: { people2021: { mixed: n } } });
    expect(observedGrowth([row(1, 2, 2000), row(0.9, 2, 2000), row(1, 2, 999)]).map((o) => o.multiple)).toEqual([2]);
  });
});

describe("the dry run", () => {
  it("says so when the held forecasts are not there, and writes nothing", () => {
    const r = spawnSync(process.execPath, ["scripts/model/report_horizon_design.mjs", "--dir", "no-such-folder"], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/no held forecasts to read/);
    expect(readFileSync("scripts/model/report_horizon_design.mjs", "utf8")).not.toMatch(/writeFile|mkdir/);
  });

  describe.skipIf(missing(DIR).length > 0)("on the held forecasts", () => {
    const d = missing(DIR).length ? null : design(DIR);
    it("remakes the frozen limits from the censuses", () => {
      expect(Object.fromEntries(FIVE.map((g) => [g, d.derived[g].map((x) => x.limit)]))).toEqual(Object.fromEntries(FIVE.map((g) => [g, [...LIMITS[g]]])));
    });
    it("gives every table in the note, row for row", () => {
      const lines = new Set(doc.split("\n"));
      for (const { title, lines: rows } of Object.values(tables(d))) for (const row of rows) expect(lines.has(row), `${title}: ${row}`).toBe(true);
    });
    it("gives the results in the text", () => {
      const n = (y, k) => d.codes.filter((c) => d.outcome[c].years[y] === k).length;
      expect(LATER.map((y) => [n(y, "both"), n(y, "second only"), n(y, "withheld")])).toEqual([[318, 0, 0], [317, 1, 0], [313, 5, 0], [299, 19, 0]]);
      expect(d.change).toEqual({ publishedGoes: 7, yearLost: 0, yearReturns: 18, underHalf2051: [87, 87] });
      expect(Object.values(d.nation.years)).toEqual(["both", "both", "both", "both"]);
      expect(Object.values(d.ni.outcome.years)).toEqual(["both", "second only", "second only", "second only"]);
      expect(d.ni.outcome.published.reasons.map((r) => [r.year, r.group, r.multiple.toFixed(2)])).toEqual([[2041, "mixed", "4.34"], [2051, "mixed", "4.23"], [2061, "mixed", "3.78"]]);
      expect(d.inRange).toEqual({ 2031: 1885, 2041: 1894 });
      expect(d.strictly).toEqual({ published: 228, second: 67, niSecond: true });
      expect(d.homePage).toEqual({ 2051: { today: 57.75, design: 56.98 }, 2061: { today: 53.02, design: 50.85 } });
      expect(Math.max(...Object.values(d.held).map((h) => h.wideHeld / h.wide))).toBe(26 / 103);
      expect(report(d)).not.toMatch(/[–—]| - /);
    });
  });
});
