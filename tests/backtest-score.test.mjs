import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { EVIDENCE, INSIDE, LABELS, LIMITS, missInPeople, RANGE, reportScore, scoreBackTest } from "../scripts/model/lib/backtest-score.mjs";
import { mulberry32 } from "../scripts/model/lib/error-bands.mjs";

const DOC = "docs/model/UK_BACKTEST_CRITERIA.md";
const doc = readFileSync(DOC, "utf8");
const GROUPS = Object.keys(LABELS);
const SIX = GROUPS.filter((g) => g !== "white");
const FIVE = ["white", "asian", "black", "mixed", "other"];

/** n councils where every group is out by `error`, and moved from 5 to 6 to `actual`. */
const invented = (n, groups, { error = 0, actual = 7 } = {}) => Array.from({ length: n }, (_, i) => {
  const all = (v) => Object.fromEntries(groups.map((g) => [g, typeof v === "function" ? v(g, i) : v]));
  return { code: `C${i}`, predicted: all(actual), actual: all(actual), error: all(error), start: { share2001: all(5), share2011: all(6) } };
});
const score = (rows, extra = {}) => scoreBackTest({ versions: { census: rows }, codes: rows.map((r) => r.code), pooledDefaults: {}, pastTables: true, ...extra });

describe("the limits are the note's", () => {
  it("has every limit in the table, and the counts for test 4", () => {
    for (const g of GROUPS) {
      const cells = [LIMITS[32].miss[g], LIMITS[11].miss[g], LIMITS[32].lean[g], LIMITS[11].lean[g]].map((v) => v.toFixed(2));
      expect(doc).toContain(`| ${LABELS[g]} | ${cells.join(" | ")} |`);
    }
    expect(doc).toContain(`**${INSIDE[32]} of 32** councils, or **${INSIDE[11]} of 11**`);
    expect(doc).toContain(EVIDENCE.sha256);
  });

  it("has the range numbers of the live file while that file rests on the same evidence", () => {
    const same = createHash("sha256").update(readFileSync(EVIDENCE.file)).digest("hex") === EVIDENCE.sha256;
    if (!same) return; // a later run does not move the limits (rule 7)
    const live = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8")).rangesMeta.calibration.rest;
    for (const g of SIX) expect(RANGE[g], g).toEqual({ q: live[g].q, offset: live[g].backTestOffset });
  });
});

describe("each test, on invented councils", () => {
  it("passes a run with small errors that cancel", () => {
    for (const [n, groups] of [[32, SIX], [11, FIVE]]) {
      const s = score(invented(n, groups, { error: (_g, i) => (i % 2 ? 0.1 : -0.1) }));
      expect(s.outcome).toBe("pass");
      expect(s.groups.asian.inside).toBe(n);
    }
  });

  it("applies test 1 at its limit and not beyond it", () => {
    const at = (e) => score(invented(32, ["asian"], { error: (_g, i) => (i % 2 ? e : -e), actual: 20 })).groups.asian.tests;
    expect(at(0.78)).toMatchObject({ test1: true, test2: true });
    expect(at(0.781)).toMatchObject({ test1: false, test2: true });
  });

  it("applies test 2 in both directions", () => {
    for (const e of [0.56, -0.56]) expect(score(invented(32, ["asian"], { error: e })).groups.asian.tests).toMatchObject({ test1: true, test2: false });
    expect(score(invented(32, ["asian"], { error: -0.55 })).groups.asian.tests.test2).toBe(true);
  });

  it("fails test 3 where repeating 2011 does as well", () => {
    const rows = invented(32, ["asian"], { error: (_g, i) => (i % 2 ? 0.2 : -0.2), actual: 6.2 });
    const s = score(rows);
    expect(s.groups.asian.tests).toMatchObject({ test1: true, test2: true, test3: false });
    expect(s.outcome).toBe("fail");
  });

  it("counts councils inside the range for test 4, 22 of 32 and 7 of 11", () => {
    // Half-width for Black: 0.55 x (1 + 0.29) = 0.7095.
    const rows = (n, out) => invented(n, ["black"], { error: (_g, i) => (i < out ? (i % 2 ? 0.72 : -0.72) : 0) });
    expect(score(rows(32, 10))).toMatchObject({ outcome: "pass", test4: true });
    expect(score(rows(32, 11))).toMatchObject({ outcome: "pass 1 to 3, fail 4", test4: false });
    expect(score(rows(11, 4)).groups.black.inside).toBe(7);
    expect(score(rows(11, 5)).test4).toBe(false);
  });

  it("lets one failing group stop the nation", () => {
    expect(score(invented(32, SIX, { error: (g, i) => (g === "black" ? 0.9 : 0.1) * (i % 2 ? 1 : -1) })).outcome).toBe("fail");
  });

  it("never reports a pass when a rule is not met", () => {
    const good = invented(11, FIVE);
    expect(score(good, { pastTables: false })).toMatchObject({ outcome: "not tested", tests1to3: true });
    expect(score(good, { pastTables: false }).why[0]).toMatch(/Rule 5 is not met/);
    expect(score(good.slice(1), { codes: good.map((r) => r.code) })).toMatchObject({ outcome: "not tested", gaps: ["C0"] });
    const unknown = good.map((r) => ({ ...r, start: { ...r.start, share2001: null } }));
    expect(score(unknown)).toMatchObject({ outcome: "not tested", test4: null });
    expect(() => score(invented(12, FIVE))).toThrow(/32 and 11/);
  });

  it("takes the result from the corrected 2021 mix alone, and prints the plain one beside it", () => {
    const good = invented(32, ["black"]), codes = good.map((r) => r.code);
    const off = (from) => invented(32, ["black"], { error: (_g, i) => (i >= from && i < from + 6 ? (i % 2 ? 0.72 : -0.72) : 0) });
    const poor = invented(32, ["black"], { error: 0.7 });
    const both = (a, b, more = { scoredOn: "corrected" }) => scoreBackTest({ versions: { corrected: a, plain: b }, codes, pooledDefaults: {}, pastTables: true, ...more });
    // A fail on the plain version alone leaves the result as it was, test by test.
    const alone = both(good, good), s = both(good, poor);
    expect(s.groups.black.versions.plain.test1.pass).toBe(false);
    expect([s.outcome, s.tests1to3, s.test4, s.groups.black.tests, s.groups.black.inside]).toEqual(["pass", true, true, alone.groups.black.tests, 32]);
    // The other way round it fails, and test 4 counts the corrected version's councils only.
    expect(both(poor, good).outcome).toBe("fail");
    expect(both(off(0), off(6)).groups.black.inside).toBe(26);
    const text = reportScore(s, "Test nation"), plain = text.split("against the plain 2021 mix (not scored)")[1].split("pooled cells")[0];
    expect(plain).toMatch(/size of the miss .*: not within/);
    expect(plain).not.toMatch(/pass|FAIL/);
    expect(text).toMatch(/^Scored on the corrected 2021 mix only\./m);
    expect(text).toMatch(/^Result: pass$/m);
    expect(() => both(good, good, {})).toThrow(/which version is scored/);
  });

  it("prints how the councils with a figure did, and changes no test for it", () => {
    // Black is under 1,000 in eight councils of 32, and out by more in the rest.
    const rows = invented(32, ["black", "asian"], { error: (g, i) => (g === "black" ? (i < 8 ? 0.02 : 0.2) : 0.1) * (i % 2 ? 1 : -1) });
    const persons = Object.fromEntries(rows.map((r, i) => [r.code, { black: i < 8 ? 999 : 1000, asian: 5000 }]));
    const plain = score(rows), s = score(rows, { persons });
    expect(s.groups).toEqual(plain.groups);
    expect([s.outcome, plain.figures]).toEqual([plain.outcome, null]);
    const f = s.figures.census;
    expect(f.groups.black).toMatchObject({ councils: 24, noFigure: rows.slice(0, 8).map((r) => r.code) });
    expect(f.groups.black.miss).toBeCloseTo(0.2, 9);
    expect(f.groups.asian).toMatchObject({ councils: 32, noFigure: [] });
    expect(f.allOther.councils).toBe(8);
    expect(f.allOther.miss).toBeCloseTo(0.02, 9);
    const text = reportScore(s, "Test nation");
    expect(text).toContain("councils with a figure: 24 of 32, miss 0.20");
    expect(text).toContain("All other groups (under 1,000 people at the latest census): in 8 of 32 councils, miss 0.02");
    expect(text).not.toMatch(/[–—]| - /);
  });

  it("prints each group's miss in people and as a per cent of the group, and changes no test for it", () => {
    // Asian: 20 too many in the first council, 10 too few in the second, none out in the rest. 32 x 100 counted.
    const rows = invented(32, ["asian"]), out = [20, -10];
    const withPeople = rows.map((r, i) => ({ ...r, people: { actual: { asian: 100 }, predicted: { asian: 100 + (out[i] ?? 0) } } }));
    const plain = score(rows), s = score(withPeople);
    expect(s.groups.asian.versions.census.people).toEqual({ actual: 3200, predicted: 3210, net: 10, netPct: 0.3125, gross: 30, grossPct: 0.9375 });
    expect(s.groups.asian.tests).toEqual(plain.groups.asian.tests);
    expect(s.outcome).toBe(plain.outcome);
    const text = reportScore(s, "Test nation");
    expect(text).toContain("in people           3,210 projected, 3,200 counted: 10 too many, 0.3 per cent of the group; councils' misses added up either way 30, 0.9 per cent of the group (not a test)");
    expect(text).not.toMatch(/[–—]| - /);
    expect(reportScore(plain, "Test nation")).not.toContain("in people");
    expect(missInPeople([{ people: { actual: { asian: 0 }, predicted: { asian: 5 } } }], "asian")).toMatchObject({ net: 5, netPct: null });
  });

  it("prints every group's result and the cells set to 1.0", () => {
    const text = reportScore(score(invented(11, FIVE), { pooledDefaults: { black: 37 }, pastTables: false }), "Test nation");
    for (const g of FIVE) expect(text).toContain(`\n${LABELS[g]}\n`);
    expect(text).toContain("pooled cells set to 1.0: 37");
    expect(text).toContain("Result: not tested");
    expect(text).not.toMatch(/[–—]| - /);
  });
});

describe("on the England and Wales back-test", () => {
  const live = JSON.parse(readFileSync(EVIDENCE.file, "utf8"));
  const site = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8")).areas;
  const merged = JSON.parse(readFileSync("src/data/live/census-2011-successors.json", "utf8")).areas;
  const white = (o) => ({ ...o, white: o.white_british + o.white_other });
  const rows = live.areas.map((r) => {
    const own = site[r.code].baseline;
    const share2011 = merged[r.code]
      ? shareOf(merged[r.code])
      : Object.fromEntries(SIX.map((g) => [g, (100 * own.groups_absolute[g]) / own.total_population]));
    return { code: r.code, type: r.type, predicted: white(r.predicted), actual: white(r.actual), error: white(r.error), start: { share2001: null, share2011: white(share2011) } };
  });
  function shareOf(m) {
    const counts = m.groups_absolute ?? m.groups ?? m;
    const total = m.total_population ?? m.total ?? SIX.reduce((t, g) => t + counts[g], 0);
    return Object.fromEntries(SIX.map((g) => [g, (100 * counts[g]) / total]));
  }
  const london = rows.filter((r) => r.type === "London borough"), rest = rows.filter((r) => r.type !== "London borough");
  const only = (r, groups) => ({ ...r, predicted: Object.fromEntries(groups.map((g) => [g, r.predicted[g]])) });
  const passRate = (pool, n, groups, sets) => {
    const rand = mulberry32(20261231);
    let passed = 0;
    for (let k = 0; k < sets; k++) {
      const left = [...pool];
      const set = Array.from({ length: n }, () => only(left.splice(Math.floor(rand() * left.length), 1)[0], groups));
      if (score(set).tests1to3) passed++;
    }
    return (100 * passed) / sets;
  };

  it("passes random sets outside London at about the note's rates, and no set of boroughs", () => {
    expect(rest).toHaveLength(285);
    // 2,000 sets put the rate within about 3 points of the true one.
    expect(Math.abs(passRate(rest, 32, SIX, 2000) - 89.6)).toBeLessThan(3);
    expect(Math.abs(passRate(rest, 32, FIVE, 2000) - 91.3)).toBeLessThan(3);
    expect(Math.abs(passRate(rest, 11, SIX, 2000) - 77.2)).toBeLessThan(3);
    expect(Math.abs(passRate(rest, 11, FIVE, 2000) - 78.7)).toBeLessThan(3);
    for (const n of [32, 11]) for (const groups of [SIX, FIVE]) expect(passRate(london, n, groups, 500)).toBe(0);
  }, 60_000);
});
