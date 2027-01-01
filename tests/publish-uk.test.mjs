// Every refusal of docs/model/UK_RELEASE_CONTRACT.md, section 4.2, set off one at a time on an
// invented United Kingdom (tests/fixtures/uk-run/invented.mjs). No model runs here.
import { beforeAll, describe, expect, it } from "vitest";
import { checkRecordErrors, controlErrors, fileErrors, onsPeople, runErrors, scenarioErrors, scoredErrors, scotlandErrors, textErrors, totalsReportErrors } from "../scripts/model/publish_uk.mjs";
import { recheck } from "../scripts/model/lib/uk-recheck.mjs";
import { FURTHER, furtherDifferences, withoutFurther } from "../scripts/model/lib/further-year.mjs";
import { projectionYears } from "../scripts/model/lib/projection-years.mjs";
import { RELEASE_FILES, SCORED, UK_VERSION } from "../scripts/model/lib/uk-steps.mjs";
import { assemble } from "../scripts/model/build_uk_projections.mjs";
import { aliases, clone, inventedUk, registry } from "./fixtures/uk-run/invented.mjs";

const [SITE, SECOND, UK] = RELEASE_FILES;
const YEARS = projectionYears().map(String);
const given = inventedUk({ noFigure: [] }), folded = inventedUk({ noFigure: ["mixed", "other"] });
let made, madeFolded, ons;
beforeAll(() => { made = given.build().files; madeFolded = folded.build().files; ons = onsPeople(given.parts.national); });

/** The errors after one change to a copy of the three files. */
function after(change, { base = made, live = given.live } = {}) {
  const files = clone(base), l = clone(live);
  change(files, l);
  return fileErrors({ files, live: l, registry, ons }).join("\n");
}
const furtherOf = (u) => u.parts.further && { ...FURTHER, ...u.parts.further, ons: onsPeople(u.parts.further.national, [FURTHER.year]) };
const again = (change, u = given, base = made) => {
  const files = clone(base);
  change(files);
  return recheck({ files, runs: u.parts, census: u.parts.census, ons: onsPeople(u.parts.national), expected: { E92000001: 296, W92000004: 22, S92000003: 32, N92000002: 1 }, aliases, limits: u.limits, years: u.years, further: furtherOf(u) }).join("\n");
};
const scot = (f, code = given.scottish[4]) => f[UK].areas[code];
const move = (shares, g, by) => { shares[g] = Math.round((shares[g] + by) * 100) / 100; };

describe("a whole release", () => {
  it("is refused for nothing, with Mixed and Other given and folded", () => {
    expect(after(() => {})).toBe("");
    expect(again(() => {})).toBe("");
    expect(after(() => {}, { base: madeFolded, live: folded.live })).toBe("");
    expect(again(() => {}, folded, madeFolded)).toBe("");
  });
});

describe("the run", () => {
  const run = () => ({
    dir: "out", onBranch: (c) => c === "abc", hashOf: (p) => ({ "in.csv": "1", "out/a": "2", "out/b": "3" })[p] ?? null,
    summary: { finished: "now", workingTreeChanged: false, held: [], commit: "abc", projectedYears: projectionYears(), furtherTotals: 2071 },
    records: [
      { step: "one", exitStatus: 0, commit: "abc", workingTreeChanged: false, reads: [{ path: "in.csv", sha256: "1" }], writes: [{ path: "out/a", sha256: "2" }] },
      { step: "two", exitStatus: 0, commit: "abc", workingTreeChanged: false, reads: [{ path: "out/a", sha256: "2" }], writes: [{ path: "out/b", sha256: "3" }] },
    ],
  });
  const errors = (change) => { const r = run(); change(r); return runErrors(r).join("\n"); };
  it("passes when whole", () => expect(errors(() => {})).toBe(""));
  it.each([
    ["unfinished", (r) => { r.summary.finished = null; }, /did not finish/],
    ["dirty", (r) => { r.summary.workingTreeChanged = true; }, /uncommitted changes/],
    ["with a held step", (r) => { r.summary.held = [{ step: "scotland-forecast" }]; }, /held and not run: scotland-forecast/],
    ["from a commit that is not on the branch", (r) => { r.onBranch = () => false; }, /not on this branch/],
    ["with a failed step", (r) => { r.records[1].exitStatus = 1; }, /step two exited 1/],
    ["with a step from another commit", (r) => { r.records[1].commit = "def"; }, /another commit/],
    ["with a changed input", (r) => { r.records[0].reads[0].sha256 = "9"; }, /input in\.csv is not the file/],
    ["with a missing input", (r) => { r.records[0].reads[0].sha256 = null; }, /was not there/],
    ["with a changed output", (r) => { r.records[1].writes[0].sha256 = "9"; }, /output out\/b is not the file/],
    ["with a file changed between steps", (r) => { r.records[1].reads[0].sha256 = "9"; }, /not the file the step before it wrote/],
    ["for other years than the setting", (r) => { r.summary.projectedYears = [2031, 2041]; }, /the run projected 2031, 2041, and the setting is/],
    ["without the further year", (r) => { delete r.summary.furtherTotals; }, /no further year, and 2071 is approved/],
    ["with no records", (r) => { r.records = []; }, /no records/],
  ])("is refused when %s", (_, change, message) => expect(errors(change)).toMatch(message));

  it("is refused under another control than the one settled", () => {
    expect(controlErrors({ walesControl: "npp-level", controls: { Scotland: "from-2026" } })).toEqual([]);
    expect(controlErrors({ walesControl: undefined, controls: { Scotland: "growth" } })).toHaveLength(2);
  });
  it("is refused when the England and Wales report finds a difference, or says nothing", () => {
    const report = (a, b) => `Differences larger than the rounding could make (5 people): **${a}**\nSix-group shares outside 0 to 100: **${b}**`;
    expect(totalsReportErrors(report(0, 0))).toEqual([]);
    expect(totalsReportErrors(report(1, 0))).toHaveLength(1);
    expect(totalsReportErrors(report(0, 1))).toHaveLength(1);
    expect(totalsReportErrors("")).toHaveLength(2);
  });
});

describe("the scored records and the proposal", () => {
  it("holds the two committed records by hash", () => {
    const committed = Object.fromEntries(Object.values(SCORED).map((r) => [r.path, r.sha256]));
    expect(scoredErrors((p) => committed[p])).toEqual([]);
    for (const { path } of Object.values(SCORED)) expect(scoredErrors((p) => (p === path ? "other" : committed[p])).join()).toContain(path);
  });
  const approved = "# Proposal\n\n**Status: approved, 1 January 2027.**\n\n**Treatment: hold**\n", f = { proposal: { sha256: "p" }, treatment: { id: "hold", noFigure: [] } };
  const errors = (o) => scotlandErrors({ forecasts: { published: f, second: f }, proposal: approved, proposalSha: "p", ...o }).join("\n");
  it("passes an approved proposal and its own treatment", () => expect(errors({})).toBe(""));
  it.each([
    ["no Scottish forecast", { forecasts: null }, /no forecast of Scotland/],
    ["no proposal", { proposal: "" }, /not there or not approved/],
    ["a proposal that is not approved", { proposal: approved.replace("approved,", "proposed,") }, /not there or not approved/],
    ["a proposal that settles no treatment", { proposal: approved.replace("**Treatment: hold**", "") }, /no one treatment line/],
    ["another treatment", { proposal: approved.replace("Treatment: hold", "Treatment: fold") }, /made by treatment "hold"/],
    ["another version of the proposal", { proposalSha: "q" }, /another version of the proposal/],
    ["two treatments", { forecasts: { published: f, second: { ...f, treatment: { id: "hold", noFigure: ["mixed"] } } } }, /different treatments/],
  ])("refuses %s", (_, change, message) => expect(errors(change)).toMatch(message));
});

describe("the areas", () => {
  it.each([
    ["a council missing from the 318", (f) => { delete f[SITE].areas.E07000117; }, /ethnic-projections\.json: missing E07000117/],
    ["a council too many", (f) => { f[SITE].areas.S12000005 = clone(f[SITE].areas.E07000117); }, /not areas of this file: S12000005/],
    ["a live file that is not 318", (f, l) => { delete f[SITE].areas.E07000117; delete l.areas.E07000117; }, /holds 317 councils/],
    ["a Scottish council missing", (f) => { delete f[UK].areas[given.scottish[3]]; }, /uk-projections\.json: missing S12/],
    ["a second figure missing", (f) => { delete f[SECOND].areas.E07000117; }, /projections-second\.json: missing E07000117/],
    ["a weight missing", (f) => { delete f[UK].weights.E07000117; }, /weights: missing E07000117/],
    ["a Northern Irish district", (f) => { f[UK].areas.N09000003 = clone(f[UK].areas.N92000002); }, /Northern Irish district has a figure: N09000003/],
    ["another version", (f) => { f[UK].modelVersion = "8.1"; }, new RegExp(`not ${UK_VERSION.replace(".", "\\.")}`)],
    ["a file still awaiting", (f) => { f[UK].status = "awaiting"; }, /status is awaiting/],
    ["a nation with no result", (f) => { delete f[UK].nations.S92000003; }, /Scotland: no result/],
    ["another result than the scored one", (f) => { f[UK].nations.S92000003.backTest.result = "pass"; }, /Scotland: the file does not name its one scored record/],
  ])("refuses %s", (_, change, message) => expect(after(change)).toMatch(message));
});

describe("England as it is live", () => {
  it.each(["areaName", "baseline", "current", "annualChangePp", "projections", "projections_detail", "ranges", "headlineStat", "thresholds"])("refuses a change to %s", (field) => {
    expect(after((_, l) => { l.areas.E07000117[field] = "changed"; })).toMatch(new RegExp(`must be the same for England are not: .*${field}`));
  });
  it("allows the same change in Wales", () => expect(after((_, l) => { l.areas.W06000015.headlineStat = "changed"; })).toBe(""));
});

describe("shares, floor and notes", () => {
  it.each([
    ["a share under 0", (f) => { scot(f).published.projections[2031].mixed = -1; }, /is not a share within 0 to 100/],
    ["a share over 100", (f) => { f[SECOND].areas.E07000117.projections[2051].asian = 101; }, /is not a share within 0 to 100/],
    ["shares that do not add up", (f) => move(f[SITE].areas.W06000015.projections[2061], "white_british", 0.05), /W06000015 2061: shares add up to/],
    ["a total that does not add up", (f) => move(f[UK].totals.K02000001.second.years[2061].groups, "white", 0.05), /K02000001 2061 second: shares add up to/],
    ["a group under the floor with its own figure", (f) => { scot(f).census.groups_absolute.black = 999; }, /black is under the floor/],
    ["a folded group with a figure", (f) => { const a = scot(f, given.scottish[2]); a.published.projections[2031][a.noFigure[0]] = 0; }, /has no figure by the floor or by decision, and has one here/],
    ["an all_other line of one group", (f) => { const a = scot(f, given.scottish[1]); a.noFigure = [a.noFigure[0]]; }, /all_other holds one group/],
    ["an all_other line that names no group", (f) => { scot(f, given.scottish[2]).noFigure = []; }, /with no group named in it/],
    ["no all_other line where groups are folded", (f) => { scot(f).noFigure = ["mixed", "other"]; }, /all_other is missing/],
    ["Mixed and Other in Scotland with no note", (f) => { scot(f).notes = []; }, /a figure for mixed and other with no note/],
    ["an empty note", (f) => { scot(f).notes[0].text = " "; }, /a figure for mixed and other with no note/],
    ["Mixed and Other in a total with no note", (f) => { f[UK].totals.K03000001.notes = []; }, /K03000001 2031: a figure for mixed with no note/],
  ])("refuses %s", (_, change, message) => expect(after(change)).toMatch(message));
});

describe("ranges and levels", () => {
  it.each([
    ["a range on a Scottish council", (f) => { scot(f).ranges = { years: {} }; }],
    ["a level on a Scottish council", (f) => { scot(f).published.level = 80; }],
    ["a range on Northern Ireland", (f) => { f[UK].areas.N92000002.published.ranges = {}; }],
    ["a low and a high beside a total", (f) => { f[UK].totals.K04000001.published.years[2031].low = {}; }],
    ["a level on a total", (f) => { f[UK].totals.E92000001.level = 80; }],
    ["a stated level in place of the kind of area", (f) => { scot(f).level = 80; }],
    ["a range on a second figure", (f) => { f[SECOND].areas.E07000117.ranges = {}; }],
  ])("refuses %s", (_, change) => expect(after(change)).toMatch(/a range or a level, and there is none in this file/));
  it("refuses a range after 2041", () => expect(after((f, l) => { for (const x of [f[SITE], l]) x.areas.E07000117.ranges.years[2051] = {}; })).toMatch(/E07000117: a range for 2051/));
  it("leaves Enfield's 2041 range in the file when its 2041 figure is stopped, and refuses a change to it", () => {
    const ENFIELD = "E09000010", stop = (f) => { f[SITE].areas[ENFIELD].withheldYears = [2041, 2051, 2061]; };
    expect(made[SITE].areas[ENFIELD].areaName).toBe("Enfield");
    expect(after(stop)).not.toMatch(/a range for/);
    expect(after((f) => { stop(f); delete f[SITE].areas[ENFIELD].ranges.years[2041]; })).toMatch(/Enfield \(E09000010\): ranges/);
  });
});

describe("totals", () => {
  const total = (f, code = "K02000001", y = 2031) => f[UK].totals[code].published.years[y];
  it.each([
    ["a missing total", (f) => { f[UK].totals.K02000001.second = null; }, /no total for each figure/],
    ["a missing year", (f) => { delete f[UK].totals.K02000001.published.years[2061]; }, /no published total/],
    ["the United Kingdom in six groups", (f) => { f[UK].totals.K02000001.scheme = "six"; }, /in the six group scheme/],
    ["White British in a total for Great Britain", (f) => { total(f, "K03000001").groups.white_british = 0; }, /White British or White Other in a total/],
    ["complete with fewer areas counted", (f) => { total(f).areasShown = 350; }, /called complete with an area missing/],
    ["complete with an area whose figures are both stopped", (f) => { for (const a of [f[SITE].areas.E07000117, f[SECOND].areas.E07000117]) a.withheldYears = [2061]; }, /K02000001 2061: the published total is called complete with an area missing/],
    ["weights that are not ONS's", (f) => { f[UK].weights[given.scottish[0]][2041] += 1.5; }, /Scotland 2041: the weights add up to/],
  ])("refuses %s", (_, change, message) => expect(after(change)).toMatch(message));
  it("refuses a group a nation has no figure for", () => expect(after((f) => { total(f).groups.mixed = 0; }, { base: madeFolded, live: folded.live })).toMatch(/K02000001 2031: mixed is given, and one nation has no figure for it/));
  it("allows a nation's weights one person from ONS", () => expect(after((f) => { f[UK].weights[given.scottish[0]][2041] += 0.9; })).toBe(""));
});

describe("worked out again from the run", () => {
  it("allows a Northern Irish run that starts a few people from the published count", () => {
    const u = { ...given, parts: { ...given.parts, northernIreland: clone(given.parts.northernIreland) } };
    const start = u.parts.northernIreland.published.workings.areas.N92000002[2021].eth, code = Object.keys(start)[0];
    start[code] += 5;
    expect(again(() => {}, u)).toBe("");
  });
  const stoppedAt = (f) => Object.entries(f[SITE].areas).find(([, a]) => a.withheldYears.length)[1];
  it.each([
    ["a withheld year taken off", (f) => { const a = stoppedAt(f); a.withheldYears = a.withheldYears.slice(1); }],
    ["a withheld year added", (f) => { scot(f).published.withheldYears = [2061]; }],
    ["another reason", (f) => { stoppedAt(f).withheldBecause.reasons[0].multiple += 0.1; }],
    ["another group named", (f) => { stoppedAt(f).withheldBecause.groups = ["black"]; }],
    ["a share moved in a council", (f) => { const s = scot(f).published.projections[2051]; move(s, "asian", 0.01); move(s, "black", -0.01); }],
    ["a second figure moved", (f) => { const s = f[SECOND].areas.W06000015.projections[2051]; move(s, "asian", 0.01); move(s, "black", -0.01); }],
    ["a total moved", (f) => { const g = f[UK].totals.E92000001.published.years[2051].groups; move(g, "asian", 0.01); move(g, "black", -0.01); }],
    ["a filled area left out of the list", (f) => { f[UK].totals.K04000001.published.years[2061].filledFromSecond.pop(); }],
    ["a census count changed", (f) => { scot(f).census.groups_absolute.asian += 1; }],
    ["a Northern Irish base that is not the published count", (f) => { f[UK].areas.N92000002.base2021.groups_absolute.asian += 1; }],
    ["a Scottish base that is not the run's", (f) => { scot(f).base2021.groups_absolute.asian += 1; }],
    ["a weight changed within a person", (f) => { f[UK].weights.E07000117[2031] += 0.5; }],
  ])("finds %s", (_, change) => expect(again(change)).not.toBe(""));
});

describe("the further year, for three totals only", () => {
  const Y = FURTHER.year, off = { ...given.parts, further: null };
  const at = (f, code = "K04000001", role = "published") => f[UK].totals[code][role].years[Y];
  it("is in the three totals, with the council that has neither figure named", () => {
    for (const code of FURTHER.codes) for (const role of ["published", "second"]) expect(at(made, code, role), code).toMatchObject({ complete: true, populationShownPct: 100 });
    expect(at(made)).toMatchObject({ areasShown: 318, areasInTotal: 318, neitherFigure: [expect.stringMatching(/^E/)] });
    expect(at(made).filledFromSecond).toContain(at(made).neitherFigure[0]);
    expect(at(made, "K04000001", "second")).toMatchObject({ filledFromSecond: [], neitherFigure: at(made).neitherFigure });
    expect(at(made, "W92000004").neitherFigure).toEqual([]);
    expect(made[UK].yearBasis).not.toHaveProperty(String(Y));
    for (const [c, t] of Object.entries(made[UK].totals)) if (!FURTHER.codes.includes(c)) expect(JSON.stringify(t), c).not.toContain(`"${Y}"`);
    for (const x of [made[SITE], made[SECOND], made[UK].weights, made[UK].areas]) expect(JSON.stringify(x)).not.toContain(`"${Y}"`);
  });
  it("changes nothing else: taken out, the files are the ones made with it switched off, byte for byte", () => {
    const plain = assemble(off).files;
    expect(plain[UK]).not.toHaveProperty("furtherTotals");
    for (const f of [SITE, SECOND]) expect(JSON.stringify(made[f]) === JSON.stringify(plain[f])).toBe(true);
    expect(JSON.stringify(withoutFurther(made[UK])) === JSON.stringify(plain[UK])).toBe(true);
    expect(after(() => {}, { base: plain })).toMatch(/K04000001 published total: holds no 2071/);
  });
  it("stops assembly when the longer forecast or ONS's figures are not the run's own before it", () => {
    const moved = clone(given.parts.further), eth = Object.values(moved.published.areas)[5][2041].eth;
    eth.WBI += 1;
    expect(() => assemble({ ...given.parts, further: moved })).toThrow(/2041: the longer published forecast is not the run's/);
    expect(furtherDifferences("forecast", given.parts.englandWales.published, moved.published)).toHaveLength(1);
    expect(furtherDifferences("forecast", given.parts.englandWales.published, given.parts.further.published)).toEqual([]);
    const national = clone(given.parts.further.national);
    national.nations.Wales.M[2031][0] += 1;
    expect(() => assemble({ ...given.parts, further: { ...given.parts.further, national } })).toThrow(/Wales 2031: ONS's figure is not the same/);
  });
  it.each([
    ["on a council", (f) => { const p = f[SITE].areas.E07000117.projections; p[Y] = p[2061]; }, /holds 2031, 2041, 2051, 2061, 2071, not/],
    ["on a Scottish council's second figure", (f) => { const p = f[SECOND].areas[given.scottish[3]].projections; p[Y] = p[2061]; }, /holds 2031, 2041, 2051, 2061, 2071, not/],
    ["for Scotland", (f) => { const y = f[UK].totals.S92000003.published.years; y[Y] = y[2061]; }, /S92000003 published total: holds/],
    ["for the United Kingdom", (f) => { const y = f[UK].totals.K02000001.second.years; y[Y] = y[2061]; }, /K02000001 second total: holds/],
    ["for Great Britain's population", (f) => { f[UK].totals.K03000001.population.years[2062] = 1; }, /K03000001: ONS's population is not given/],
    ["under another list of totals", (f) => { f[UK].furtherTotals.codes.push("K02000001"); }, /furtherTotals is not 2071/],
    ["as a projected year", (f) => { f[UK].yearBasis[Y] = "illustration"; }, /yearBasis is not/],
    ["with a range", (f) => { at(f).ranges = {}; }, /a range or a level, and there is none/],
    ["with a council left out", (f) => { at(f).areasShown = 317; }, /not every council is in the total/],
    ["without naming those with neither figure", (f) => { delete at(f).neitherFigure; }, /does not say which councils/],
    ["with shares that do not add up", (f) => move(at(f).groups, "asian", 0.05), /2071 published: shares add up to/],
  ])("is refused %s", (_, change, message) => expect(after(change)).toMatch(message));
  const on = (change) => { const parts = { ...given.parts, further: clone(given.parts.further) }; change(parts.further); return { ...given, parts }; };
  it.each([
    ["a further total moved", (f) => { const g = at(f).groups; move(g, "asian", 0.01); move(g, "black", -0.01); }, given],
    ["a council with neither figure left off", (f) => { at(f).neitherFigure = []; }, given],
    ["a filled council left off", (f) => { at(f).filledFromSecond.pop(); }, given],
    ["a count before it that is not the run's", () => {}, on((x) => { Object.values(x.second.areas)[9][2051].eth.IND += 1; })],
    ["control totals that are not ONS's", () => {}, on((x) => { Object.values(x.controls.areas)[0].M[Y][0] += 5; })],
    ["a council that gains on another after 2061", () => {}, on((x) => { const [a, b] = Object.values(x.controls.areas); a.M[Y][0] += 5; b.M[Y][0] -= 5; })],
  ])("finds %s", (_, change, u) => expect(again(change, u)).not.toBe(""));
});

describe("the projected years", () => {
  it.each([
    ["a year missing from a council", (f) => { delete f[SECOND].areas.E07000117.projections[2061]; }, /projections-second\.json E07000117: holds 2031, 2041, 2051, not/],
    ["a year too many", (f) => { const s = scot(f).published.projections; s[2071] = s[2061]; }, /holds 2031, 2041, 2051, 2061, 2071, not/],
    ["a weight for another year", (f) => { f[UK].weights.E07000117[2071] = 1; }, /weights E07000117: holds/],
    ["another basis", (f) => { f[UK].yearBasis[2041] = "tested"; }, /uk-projections\.json: yearBasis is not/],
  ])("refuses %s", (_, change, message) => expect(after(change)).toMatch(message));

  describe("with a fifth step, to 2071", () => {
    const longer = inventedUk({ noFigure: [], to: 2071 });
    let files, ons5;
    beforeAll(() => { files = longer.build().files; ons5 = onsPeople(longer.parts.national, longer.years); });
    const errors = (change, opts = {}) => { const f = clone(files); change(f); return fileErrors({ files: f, live: longer.live, registry, ons: ons5, years: longer.years, through: 2071, ...opts }).join("\n"); };
    const found = (change, limits = longer.limits) => { const f = clone(files); change(f); return recheck({ files: f, runs: longer.parts, census: longer.parts.census, ons: ons5, expected: { E92000001: 296, W92000004: 22, S92000003: 32, N92000002: 1 }, aliases, limits, years: longer.years }).join("\n"); };
    it("assembles and passes every check", () => {
      expect(files[UK].yearBasis).toEqual({ 2031: "tested", 2041: "carried-on", 2051: "illustration", 2061: "illustration", 2071: "illustration" });
      expect(files[UK].totals.K04000001.published.years[2071]).toMatchObject({ complete: true, areasShown: 318 });
      expect(errors(() => {})).toBe("");
      expect(found(() => {})).toBe("");
    });
    it("stops the added year with the ones before it", () => {
      const stopped = Object.values(files[SITE].areas).filter((a) => a.withheldYears.length);
      expect(stopped.length).toBeGreaterThan(0);
      for (const a of stopped) expect(a.withheldYears.at(-1)).toBe(2071);
    });
    it("still refuses a fault in the added year", () => {
      expect(errors((f) => move(f[UK].totals.K02000001.second.years[2071].groups, "white", 0.05))).toMatch(/K02000001 2071 second: shares add up to/);
      expect(errors((f) => { f[UK].weights[longer.scottish[0]][2071] += 1.5; })).toMatch(/Scotland 2071: the weights add up to/);
      expect(errors((f) => { delete f[SITE].areas.E07000117.projections[2071]; })).toMatch(/E07000117: holds 2031, 2041, 2051, 2061, not/);
      expect(found((f) => { const s = f[SECOND].areas.W06000015.projections[2071]; move(s, "asian", 0.01); move(s, "black", -0.01); })).toMatch(/W06000015 2071/);
    });
    it("is refused while the limits are approved to 2061 only", () => {
      expect(errors(() => {}, { through: undefined })).toMatch(/2071: no limit is approved for a year after 2061/);
      expect(found(() => {}, { ...longer.limits, through: 2061 })).toMatch(/2071: no limit is approved/);
      expect(() => inventedUk({ to: 2071, through: 2061 })).toThrow(/no limit is approved for 2071/);
      expect(errors(() => {}, { years: undefined })).toMatch(/yearBasis is not 2031, 2041, 2051, 2061/);
    });
  });
});

describe("the same-model alternatives", () => {
  const scenarios = () => ({ modelVersion: UK_VERSION, years: [...YEARS], areas: Object.fromEntries(Object.entries(made[SITE].areas).map(([c, a]) => [c, { central: Object.fromEntries(YEARS.map((y) => [y, { total: 1, shares: clone(a.projections[y]) }])) }])) });
  const errors = (change) => { const s = scenarios(); change(s); return scenarioErrors(s, made[SITE]).join("\n"); };
  it.each([
    ["another version", (s) => { s.modelVersion = "8.1"; }, /modelVersion is 8\.1/],
    ["other years", (s) => { s.years.pop(); }, /years are 2031, 2041, 2051, not/],
    ["a central share that differs", (s) => { s.areas.W06000015.central[2051].shares.asian += 0.01; }, /not the projection file in 1 places: W06000015 2051 asian/],
    ["a council missing", (s) => { delete s.areas.E07000117; }, /E07000117: no central scenario/],
  ])("refuses %s", (_, change, message) => expect(errors(change)).toMatch(message));
  it("passes the same model, years and shares", () => expect(errors(() => {})).toBe(""));
});

describe("the text of the files", () => {
  const text = (doc) => textErrors("x.json", JSON.stringify(doc)).join("\n");
  it.each([
    ["a local path", { a: "/Users/someone/run.json" }, /names a path/],
    ["a dash", { a: "one \u2014 two" }, /1 dashes/],
    ["a pseudo dash", { a: "one - two" }, /1 dashes/],
    ["a simulation band", { areas: { x: { stochastic: {} } } }, /withdrawn simulation band/],
    ["a confidence band", { areas: { x: { confidenceBand2051: {} } } }, /withdrawn simulation band/],
    ["a fixture's key", { fixture: true }, /is a fixture/],
    ["a fixture's marker", { about: "INVENTED VALUES, NOT A PROJECTION" }, /is a fixture/],
  ])("refuses %s", (_, doc, message) => expect(text(doc)).toMatch(message));
  it("passes plain text", () => expect(text({ a: "one, two", low: -1.2 })).toBe(""));
});

describe("the independent check", () => {
  const hashes = Object.fromEntries(RELEASE_FILES.map((f, i) => [f, String(i)]));
  it("is needed, on these bytes, with nothing unexplained", () => {
    expect(checkRecordErrors(null, hashes).join()).toMatch(/no independent check record/);
    expect(checkRecordErrors({ files: { ...hashes, [UK]: "other" }, differences: [] }, hashes).join()).toMatch(/other files: uk-projections\.json/);
    expect(checkRecordErrors({ files: hashes }, hashes).join()).toMatch(/does not list its differences/);
    expect(checkRecordErrors({ files: hashes, differences: [{ at: "x" }] }, hashes).join()).toMatch(/not explained/);
    expect(checkRecordErrors({ files: hashes, differences: [{ at: "x", explained: "rounding" }] }, hashes)).toEqual([]);
  });
  it("covers every projected year", () => expect(Object.keys(made[SECOND].areas.N92000002.projections)).toEqual(YEARS));
});
