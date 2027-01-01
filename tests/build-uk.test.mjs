// Joining the nations into the release's three files, on an invented United Kingdom with 32
// councils standing in for Scotland, both ways the owner's decision could go.
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { annotateData, heldToLimits, stopped, strip, YEAR_BASIS } from "../scripts/model/annotate_withheld_years.mjs";
import { censusByGroup, fold, foldedGroups, notesFor, NOT_TESTED_IN_SCOTLAND, SCOTLAND_WORDS, rollUpRun, SCOTLAND, sharesOf } from "../scripts/model/build_uk_projections.mjs";
import { moves } from "../scripts/model/report_uk_moves.mjs";
import { clone, inventedUk } from "./fixtures/uk-run/invented.mjs";

const SITE = "ethnic-projections.json", SECOND = "projections-second.json", UK = "uk-projections.json";
const given = inventedUk({ noFigure: [] }), folded = inventedUk({ noFigure: ["mixed", "other"] });
let a, b;
beforeAll(() => { a = given.build().files; b = folded.build().files; });

describe("the pieces", () => {
  it("folds a group alone under the floor with the next smallest", () => {
    expect(foldedGroups({ asian: 5000, black: 900, mixed: 2000, other: 1500 })).toEqual(["black", "other"]);
    expect(foldedGroups({ asian: 5000, black: 900, mixed: 2000, other: 999 })).toEqual(["black", "other"]);
    expect(foldedGroups({ asian: 5000, black: 1000 })).toEqual([]);
    expect(foldedGroups({ asian: 5000, black: 900, mixed: 2000, other: 1500 }, ["mixed", "other"])).toEqual(["black", "mixed", "other"]);
    expect(() => foldedGroups({ asian: 5000 }, ["mixed"])).toThrow(/not a group here/);
  });
  it("keeps every person when it folds", () => expect(fold({ asian: 5, black: 2, other: 1 }, ["black", "other"])).toEqual({ asian: 5, all_other: 3 }));
  it("refuses a group its own list does not hold, and one with no count", () => {
    const list = [{ code: "A", broad: "asian", uk: "asian" }];
    expect(() => rollUpRun({ A: 1, B: 1 }, list, "broad")).toThrow(/holds a group "B"/);
    expect(() => rollUpRun({ A: -1 }, list, "broad")).toThrow(/no usable count/);
    expect(() => sharesOf({ a: 0 })).toThrow(/no people/);
  });
  it("refuses a census category that is missing, used twice or left out", () => {
    const g = (from) => [{ code: "A", broad: "asian", from: { 2022: from } }];
    expect(() => censusByGroup([1], ["Asian"], g(["Indian"]), 2022)).toThrow(/prints no "Indian"/);
    expect(() => censusByGroup([1], ["Asian"], g(["Asian", "Asian"]), 2022)).toThrow(/in two groups/);
    expect(() => censusByGroup([1, 2], ["Asian", "Black"], g(["Asian"]), 2022)).toThrow(/leave out Black/);
  });
  it("reads Scotland's note from the scored record", () => {
    const g = JSON.parse(readFileSync("docs/model/scotland-back-test-2026-12-31.json", "utf8")).scores.capped.groups;
    for (const k of ["mixed", "other"]) expect(notesFor(SCOTLAND)[0].text).toContain(Math.abs(g[k].versions.corrected.people.netPct).toFixed(1));
  });
  it("gives the approved words to the letter, and says the treatment was not tested", () => {
    const proposal = readFileSync("docs/model/SCOTLAND_FORECAST_PROPOSAL.md", "utf8"), text = notesFor(SCOTLAND)[0].text;
    expect(proposal).toContain(`> ${SCOTLAND_WORDS}\n`);
    expect(proposal).toContain(`"${NOT_TESTED_IN_SCOTLAND}"`);
    expect(text.startsWith(`${NOT_TESTED_IN_SCOTLAND}. ${SCOTLAND_WORDS}`)).toBe(true);
  });
});

describe("the assembled files", () => {
  it("cover every area, with Mixed and Other given", () => {
    expect([Object.keys(a[SITE].areas).length, Object.keys(a[UK].areas).length, Object.keys(a[SECOND].areas).length]).toEqual([318, 33, 351]);
    const uk = a[UK].totals.K02000001;
    expect(Object.keys(uk.published.years[2031].groups)).toEqual(["white", "asian", "black", "mixed", "other"]);
    expect(uk.published.years[2061]).toMatchObject({ complete: true, areasShown: 351, areasInTotal: 351, populationShownPct: 100 });
    expect(uk.notes.map((n) => n.groups)).toEqual([["mixed", "other"], ["black", "other"]]);
  });
  it("put Mixed and Other in one line in Scotland, Great Britain and the UK when that is decided, and nowhere else", () => {
    for (const c of [SCOTLAND, "K03000001", "K02000001"]) { expect(b[UK].totals[c].noFigure, c).toEqual(["mixed", "other"]); expect(b[UK].totals[c].second.years[2061].groups).not.toHaveProperty("mixed"); }
    for (const c of ["K04000001", "E92000001", "W92000004"]) expect(b[UK].totals[c]).toEqual(a[UK].totals[c]);
    expect(b[UK].areas.N92000002.noFigure).toEqual([]);
    expect(b[UK].areas[folded.scottish[4]].notes).toEqual([]);
  });
  it("leave England and Wales the same whichever way it goes", () => expect(b[SITE]).toEqual(a[SITE]));
  it("name the reason a line is folded", () => {
    const [, alone, small, , large] = given.scottish;
    expect(a[UK].areas[alone].noFigure).toHaveLength(2);
    expect(a[UK].areas[alone].noFigureBecause).toContain("the group is the next smallest");
    expect(a[UK].areas[small].noFigure.length).toBeGreaterThan(2);
    expect(a[UK].areas[large]).not.toHaveProperty("noFigureBecause");
    expect(b[UK].areas[large].noFigureBecause).toContain("anywhere in Scotland");
  });
  it("fill a stopped area from the second figure and say so", () => {
    const t = a[UK].totals[SCOTLAND].published.years[2061];
    expect(t).toMatchObject({ complete: true, filledFromSecond: [given.scottish[0]] });
  });
  it("are not complete where both figures of an area are stopped", () => {
    const code = given.scottish[5], u = inventedUk({ noFigure: [], bothStopped: [code] }).build().files[UK].totals.K02000001;
    expect(u.published.years[2031].complete).toBe(true);
    expect(u.published.years[2061]).toMatchObject({ complete: false, areasShown: 350 });
    expect(u.published.years[2061].populationShownPct).toBeLessThan(100);
  });
  it("give no Scottish total, and no complete one that holds Scotland, without a Scottish forecast", () => {
    const f = inventedUk({ noFigure: null }).build().files[UK];
    expect(f.totals[SCOTLAND]).toMatchObject({ published: null, second: null });
    expect(f.totals.K02000001.published.years[2031].complete).toBe(false);
  });
  it("carry no range", () => { for (const f of [a[UK], a[SECOND]]) expect(JSON.stringify(f)).not.toMatch(/"ranges"|"low"|"high"/); });
  it("refuse a run of another version, and a projection file that is not the run's people", () => {
    const other = inventedUk(); other.parts.candidate.modelVersion = "8.1";
    expect(() => other.build()).toThrow(/is model 8\.1/);
    const moved = inventedUk(); moved.parts.candidate.areas.E07000117.projections[2051].asian += 0.01;
    expect(() => moved.build()).toThrow(/not the run's people/);
  });
});

describe("withheld years from version 8.2", () => {
  it("writes reasons and the basis of each year, and takes them off again", () => {
    expect(heldToLimits({ modelVersion: "8.1" })).toBe(false);
    expect(heldToLimits({ modelVersion: "8.2" })).toBe(true);
    const made = annotateData(clone(given.parts.candidate), null).data, stops = Object.values(made.areas).filter((x) => x.withheldYears.length);
    expect(made.yearBasis).toEqual(YEAR_BASIS);
    expect(stops.length).toBeGreaterThan(0);
    for (const s of stops) expect(s.withheldBecause.reasons.length).toBeGreaterThan(0);
    const back = strip(made, null, { runSaid20: false });
    expect(JSON.stringify(back)).not.toMatch(/withheld|yearBasis/);
    for (const [c, x] of Object.entries(back.areas)) expect(x.projections).toEqual(given.parts.candidate.areas[c].projections);
  });
  it("refuses growth from nought, which has no multiple", () => {
    const s = (other) => ({ white_british: 100 - other, white_other: 0, asian: 0, black: 0, mixed: 0, other });
    expect(() => stopped({ 2021: s(0), 2031: s(1), 2041: s(30), 2051: s(40), 2061: s(50) }, { ...s(0), other: 5000 }, "X")).toThrow(/X: other starts from nought/);
  });
});

describe("the report of what moves", () => {
  it("lists Wales by council and field, and any English field that must not move", () => {
    const live = clone(given.live);
    live.areas.W06000015.projections[2051].asian += 1; live.areas.E07000117.headlineStat = "old";
    const m = moves(live, a[SITE]);
    expect(m.englishDifferences).toEqual([expect.stringContaining("headlineStat")]);
    expect(m.councils.W06000015.fields.projections).toHaveLength(1);
    expect(m.moved2051).toEqual(["W06000015"]);
    expect(m.stops).toEqual([]);
  });
});
