import { afterAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NORTHERN_IRELAND, SCOTLAND, ENGLAND_AND_WALES } from "../scripts/model/lib/nation-config.mjs";
import { AGES, checkCensus, checkEstimates2001, checkGroups, councilsOf, estimatesFor, nationPaths, readStage } from "../scripts/model/lib/nation-inputs.mjs";
import { asOneArea, backTest, controlAsOneArea, controlReader, forecast, forecastBase, forecastFigures, nationControlTotals, scotlandBackTestBase } from "../scripts/model/lib/nation-run.mjs";
import { criteriaApproved, PUBLISHED_SETTINGS } from "../scripts/model/run_nation.mjs";
import { successors2011 } from "../scripts/model/lib/geography.mjs";
import { scoreBackTest } from "../scripts/model/lib/backtest-score.mjs";
import { ONE_AREA_LIMITS } from "../scripts/model/lib/one-area-score.mjs";
import { mulberry32 } from "../scripts/model/lib/error-bands.mjs";

const SEXES = ["M", "F"];
const SHA = "0".repeat(64);
const estimates = JSON.parse(readFileSync("src/data/live/age-pyramids-uk.json", "utf8"));
const row = (f) => { const r = Object.fromEntries(AGES.map((a) => [a, f(a)])); r.total = AGES.reduce((t, a) => t + r[a], 0); return r; };

/** An invented nation: one large group and one of about twenty people in each council. */
const LIST = [
  { code: "BIG", label: "White", broad: "white", uk: "white" },
  { code: "SML", label: "Black African", broad: "black", uk: "black" },
].map((g) => ({ ...g, from: { 2001: [g.label], 2011: [g.label], 2021: [g.label], 2022: [g.label] } }));
const CODES = LIST.map((g) => g.code);
const area = (small) => ({ BIG: { M: row(() => 500), F: row(() => 500) }, SML: { M: row(() => small / 182), F: row(() => small / 182) } });
const census = (nation, year, day, areas, extra = {}) => ({
  nation, year, censusDay: day, coverage: "councils", ethnicGroups: CODES, ages: AGES, areas, ageMethod: "invented", recoded: {},
  sources: [{ id: "x", file: "x", sha256: SHA }], ...extra,
});
const NI = councilsOf("northern-ireland", estimates), SCOT = councilsOf("scotland", estimates);
const nameOf = (c) => estimates.areas[c].name;
/** What a 2001 file on councils says about the table it was read from. */
const printed = (codes) => ({ geography: "Council Area 2003", printedAreas: codes.map((c) => ({ code: c, name: nameOf(c), council: c })) });
const areasFor = (codes, small) => Object.fromEntries(codes.map((c) => [c, area(small)]));
const projections = (id, codes) => ({
  nation: id, publisher: "Test", title: "Invented", edition: "2022-based", variant: "principal", years: AGES.slice(0, 26).map((i) => 2022 + i), ages: AGES, sources: [],
  areas: Object.fromEntries(codes.map((c, k) => [c, Object.fromEntries([["name", c], ...SEXES.map((s) => [s, Object.fromEntries(AGES.slice(0, 26).map((i) => [2022 + i, AGES.map(() => 500 + i * (k + 1))]))])])])),
});
const national = Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries(AGES.slice(0, 38).map((i) => [2024 + i, AGES.map((a) => 5000 + a)]))]));

describe("the input rules", () => {
  const good = census("northern-ireland", 2011, "2011-03-27", areasFor(NI, 20));
  const check = (d) => checkCensus(d, "northern-ireland", 2011, CODES, NI);

  it("passes a good census and names what is wrong with a bad one", () => {
    expect(check(good)).toEqual([]);
    const { [NI[0]]: _gone, ...fewer } = good.areas;
    expect(check({ ...good, areas: fewer })[0]).toContain(NI[0]);
    expect(check({ ...good, censusDay: "2011-06-30" })[0]).toMatch(/censusDay/);
    expect(check({ ...good, coverage: "nation" })[0]).toMatch(/only 2001/);
    const wrong = structuredClone(good);
    wrong.areas[NI[1]].SML.F.total += 1;
    expect(check(wrong)[0]).toMatch(/1 bad cells.*total/);
    const blank = structuredClone(good);
    blank.areas[NI[1]].SML.F[40] = null;
    expect(check(blank)[0]).toMatch(/age 40 is not a count/);
  });

  it("finds Roma inside a merged group, and a category used twice", () => {
    const groups = (from, note) => ({ nation: "northern-ireland", source: { publisher: "T", title: "T", table: "T", edition: "T" }, groups: [LIST[0], { code: "OTH", label: "Other", broad: "other", uk: "other", from: { 2021: from }, ...(note ? { ukNote: note } : {}) }] });
    const problems = (d) => checkGroups(d, "northern-ireland", [2021], { scored: true });
    expect(problems(groups(["Arab"]))).toEqual([]);
    expect(problems(groups(["Arab", "Roma"]))[0]).toMatch(/holds Roma/);
    expect(problems(groups(["Arab", "Roma"], "Roma was not listed before 2021."))).toEqual([]);
    expect(problems(groups(["White"])).join()).toMatch(/more than one group/);
  });
});

describe("2001 on councils", () => {
  const names = Object.fromEntries(SCOT.map((c) => [c, nameOf(c)]));
  const doc = (change = {}) => ({ ...census("scotland", 2001, "2001-04-29", areasFor(SCOT, 20)), ...printed(SCOT), ...change });
  const check = (d) => checkCensus(d, "scotland", 2001, CODES, SCOT, names);
  const as = (council, row) => doc({ printedAreas: printed(SCOT).printedAreas.map((r) => (r.council === council ? { ...r, ...row } : r)) });
  const FIFE = "S12000047", WESTERN = "S12000013", EDINBURGH = "S12000036";

  it("passes today's 32, with or without codes, and two older printed forms of a name", () => {
    expect(SCOT).toHaveLength(32);
    expect(check(doc())).toEqual([]);
    expect(check(doc({ printedAreas: SCOT.map((c) => ({ name: nameOf(c), council: c })) }))).toEqual([]);
    expect(check(as(WESTERN, { name: "Eilean Siar" }))).toEqual([]);
    expect(check(as(EDINBURGH, { name: "Edinburgh, City of" }))).toEqual([]);
  });

  it("refuses an older code, even with the right name or listed as recoded", () => {
    expect(check(as(FIFE, { code: "S12000015" }))).toEqual(['2001 table: "S12000015" "Fife" has a code that is not one of today\'s 32']);
    expect(check(doc({ recoded: { S12000015: FIFE } }))[0]).toMatch(/S12000015 to S12000047.*refused/);
    expect(check(as(FIFE, { code: "S12000005" })).join()).toMatch(/put under S12000047/);
  });

  it("refuses a name that is not the council's, a missing council and a file that does not say", () => {
    expect(check(as(FIFE, { name: "Kingdom of Fife" }))[0]).toMatch(/is not the name of S12000047, Fife/);
    expect(check(doc({ printedAreas: printed(SCOT).printedAreas.slice(1) }))[0]).toMatch(/no printed area for Clackmannanshire/);
    expect(check(doc({ printedAreas: undefined, geography: "" }))).toHaveLength(2);
    expect(checkEstimates2001({ year: 2001, areas: { S12000015: {} } }, []).join()).toMatch(/S12000015/);
  });
});

describe("the floor in a forecast", () => {
  const eth = (big, small) => ({ BIG: big, SML: small }), people = (n) => ({ BIG: { M: { total: 40000 }, F: { total: 40000 } }, SML: { M: { total: n / 2 }, F: { total: n / 2 } } });
  const areas = { A: { 2031: { total: 81100, eth: eth(80000, 1100) } }, B: { 2031: { total: 84000, eth: eth(80000, 4000) } } };
  const f = forecastFigures({ areas, latestCensus: { A: people(998), B: people(1000) }, groupList: LIST });
  it("gives no figure under 1,000 at the latest census, whatever the projection says, and keeps the total", () => {
    expect(f.belowFloor).toEqual({ A: ["black"], B: [] });
    expect(f.areas.A[2031]).toEqual({ total: 81100, broad: { white: 80000, all_other: 1100 } });
    expect(f.areas.B[2031].broad).toEqual({ white: 80000, black: 4000 });
  });
  it("holds the nation to its own count", () => {
    expect(f.nation[2031]).toEqual({ total: 165100, broad: { white: 160000, black: 5100 }, uk: { white: 160000, black: 5100 } });
  });
});

describe("a nation run as one area", () => {
  it("adds the councils up and loses nobody", () => {
    expect([ENGLAND_AND_WALES.unit, SCOTLAND.unit, NORTHERN_IRELAND.unit]).toEqual(["councils", "councils", "nation"]);
    const one = asOneArea(areasFor(NI, 182), CODES, "N92000002");
    expect(Object.keys(one)).toEqual(["N92000002"]);
    expect(one.N92000002.SML.F[40]).toBeCloseTo(11, 9);
    expect(one.N92000002.BIG.M.total).toBe(11 * 500 * 91);
    const t = nationControlTotals({ projections: projections("northern-ireland", NI), estimates2025: estimatesFor("northern-ireland", estimates, 2025), national });
    const c = controlAsOneArea(t.areas, "N92000002");
    expect(c.N92000002.F[2061][45]).toBeCloseTo(5045, 6);
    expect(c.N92000002.M[2025][0]).toBe(NI.reduce((s, x) => s + estimates.areas[x].M[estimates.years.indexOf(2025)][0], 0));
  });
});

describe("control totals", () => {
  const p = projections("northern-ireland", NI), estimates2025 = estimatesFor("northern-ireland", estimates, 2025);
  const sumOf = (t, y, s, a) => NI.reduce((x, c) => x + t.areas[c][s][y][a], 0);

  it("start at the estimate and add up to the nation in every year after it", () => {
    const t = nationControlTotals({ projections: p, estimates2025, national });
    expect(t.areas[NI[0]].M[2025]).toEqual(estimates2025[NI[0]].M);
    for (const y of [2026, 2031, 2047, 2048, 2061]) for (const a of [0, 45, 90]) expect(sumOf(t, y, "F", a)).toBeCloseTo(5000 + a, 6);
  });

  it("keep the publisher's own figures to 2047 only when asked", () => {
    const t = nationControlTotals({ projections: p, estimates2025, national, nationalControl: "after-2047" });
    expect(t.areas[NI[3]].F[2041]).toEqual(p.areas[NI[3]].F[2041]);
    expect(sumOf(t, 2048, "F", 45)).toBeCloseTo(5045, 6);
    expect(() => nationControlTotals({ projections: p, estimates2025, national, nationalControl: "none" })).toThrow(/national-control/);
  });
});

describe("the forecast", () => {
  const control = controlReader(nationControlTotals({ projections: projections("northern-ireland", NI), estimates2025: estimatesFor("northern-ireland", estimates, 2025), national }).areas);
  const base = forecastBase(NORTHERN_IRELAND, { prior: { areas: areasFor(NI, 20) }, latest: { areas: areasFor(NI, 20) }, groups: CODES });

  it("keeps a group of twenty people, which whole-person cells would lose", () => {
    const run = forecast({ ...base, groups: CODES, control, settings: PUBLISHED_SETTINGS });
    for (const c of NI) expect(run.areas[c][2061].eth.SML).toBeGreaterThan(1);
    const rounded = forecast({ ...base, nation: { ...base.nation, roundCells: true }, groups: CODES, control, settings: PUBLISHED_SETTINGS });
    for (const c of NI) expect(rounded.areas[c][2031].eth.SML).toBe(0);
  });

  it("keeps a birth ratio of nought, where v8.1 would put children in", () => {
    const childless = structuredClone(areasFor(NI, 2000));
    for (const c of NI) for (const s of SEXES) childless[c].SML[s] = row((a) => (a < 10 ? 0 : 2000 / 182));
    const childrenIn2031 = (nation) => forecast({ nation, prior: childless, base: childless, groups: CODES, control: null, settings: PUBLISHED_SETTINGS }).areas[NI[0]][2031].eth.SML;
    expect(childrenIn2031(NORTHERN_IRELAND)).toBeLessThan(childrenIn2031({ ...NORTHERN_IRELAND, zeroBirthRatioIsMissing: true }) - 50);
  });

  it("adds up to the national total and counts the pooled cells set to 1.0", () => {
    const run = forecast({ ...base, groups: CODES, control, settings: PUBLISHED_SETTINGS });
    const total = NI.reduce((t, c) => t + run.areas[c][2041].total, 0);
    expect(total).toBeCloseTo(2 * AGES.reduce((t, a) => t + 5000 + a, 0), 4);
    // 11 councils x 20 people over 182 cells is 1.2 a cell, under the 5 the rule needs, in all 162 cells.
    expect(run.pooledDefaults).toEqual({ BIG: 0, SML: 162 });
  });

  it("moves Scotland's two censuses to mid-year first", () => {
    const s = forecastBase(SCOTLAND, {
      prior: census("scotland", 2011, "2011-03-27", areasFor(SCOT, 300)), latest: census("scotland", 2022, "2022-03-20", areasFor(SCOT, 400)), groups: CODES,
      estimates2011: estimatesFor("scotland", estimates, 2011), estimates2021: estimatesFor("scotland", estimates, 2021),
    });
    expect(s.nation).toMatchObject({ baseYear: 2021, priorCensusYear: 2011, conversion: { fromBaseYear: 2022 } });
    const c = SCOT[5], persons = CODES.reduce((t, g) => t + s.base[c][g].F[30], 0);
    expect(persons).toBeCloseTo(estimatesFor("scotland", estimates, 2021)[c].F[30], 6);
    expect(NORTHERN_IRELAND.baseYear - NORTHERN_IRELAND.priorCensusYear).toBe(10);
    expect(base.notes).toBeNull();
  });
});

describe("the back-test on invented councils", () => {
  const settings = PUBLISHED_SETTINGS, groupList = LIST;
  it("gives every council the nation's ratios where 2001 is held for the nation only", () => {
    const base = areasFor(NI, 40000), whole = { N92000002: { BIG: { M: row(() => 5500), F: row(() => 5500) }, SML: { M: row(() => 1000), F: row(() => 1000) } } };
    const r = backTest({ nation: NORTHERN_IRELAND, start: whole, wholeNation: true, base, actual: base, groupList, settings, capMode: "none" });
    expect(r.ratioBasis).toBe("nation");
    expect(r.areas.every((a) => a.start.share2001 === null)).toBe(true);
    expect(new Set(r.areas.map((a) => a.predicted.black)).size).toBe(1); // equal councils, equal ratios
    expect(r.areas[0].error.black).toBeGreaterThan(0);
    // Persons for the scorer: what was counted, and the projected shares of the same population.
    const { actual, predicted } = r.areas[0].people, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(actual.black).toBeCloseTo(40000, 6);
    expect(sum(predicted)).toBeCloseTo(sum(actual), 6);
    expect(predicted.black).toBeGreaterThan(actual.black);
  });

  it("scores Scotland against two versions of the 2021 mix", () => {
    const e = (y) => estimatesFor("scotland", estimates, y);
    const b = scotlandBackTestBase({
      c2001: census("scotland", 2001, "2001-04-29", areasFor(SCOT, 2000)), c2011: census("scotland", 2011, "2011-03-27", areasFor(SCOT, 4000)), c2022: census("scotland", 2022, "2022-03-20", areasFor(SCOT, 8000)),
      estimates2001: e(2011), estimates2011: e(2011), estimates2021: e(2021), groups: CODES,
    });
    expect(Object.keys(b.actual)).toEqual(["corrected", "plain"]);
    const share = (v) => backTest({ nation: SCOTLAND, start: b.start, base: b.base, actual: b.actual[v], groupList, settings, capMode: "age-sex" }).areas[0].actual.black;
    // The group is growing, so the mix carried back along the line to 2021 is the smaller one.
    expect(share("corrected")).toBeLessThan(share("plain"));
  });
});

describe("the command", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "nation-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args) => {
    const r = spawnSync(process.execPath, ["scripts/model/run_v81.mjs", "--nation", ...args], { encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  const p = nationPaths("northern-ireland", dir);
  const put = (file, doc) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(doc)); };
  const groups = { nation: "northern-ireland", source: { publisher: "T", title: "T", table: "T", edition: "T" }, groups: LIST };
  for (const stage of ["forecast", "backtest"]) {
    put(p[stage].groups, groups);
    put(p[stage][2011], census("northern-ireland", 2011, "2011-03-27", areasFor(NI, 200)));
    put(p[stage][2021], census("northern-ireland", 2021, "2021-03-21", areasFor(NI, 400)));
  }
  put(p.projections, projections("northern-ireland", NI));

  it("says a file is missing, and passes the stage once it is there", () => {
    expect(readStage("northern-ireland", "forecast", { root: dir, estimates }).problems).toEqual([]);
    const r = run("northern-ireland", "--check", "--inputs", dir);
    expect(r.status).toBe(1);
    expect(r.out).toContain("census_2001.json: missing");
    put(p.backtest[2001], census("northern-ireland", 2001, "2001-04-29", areasFor(NI, 100), printed(NI)));
    expect(readStage("northern-ireland", "backtest", { root: dir, estimates }).problems).toEqual([]);
    expect(existsSync(p.run)).toBe(false);
  });

  it("refuses an unknown nation, a flag that would be ignored, and scoring before the limits are approved", () => {
    expect(run("wales").out).toMatch(/unknown nation/);
    expect(run("northern-ireland", "--with-stochastic").out).toMatch(/unknown argument/);
    expect(criteriaApproved("**Status: proposed, not approved.** Every limit")).toBe(false);
    expect(criteriaApproved("**Status: approved.**")).toBe(true);
  });

  it("makes no scored run of Northern Ireland: the proposal is not approved, or these are not its files", () => {
    const r = run("northern-ireland", "--back-test", "--inputs", dir);
    expect(r.status).toBe(2);
    expect(r.out).toMatch(/NI_NATIONAL_PROPOSAL\.md is not marked as approved|is not the file docs\/model\/NI_NATIONAL_PROPOSAL\.md names/);
    expect(existsSync(p.run)).toBe(false);
  });

  it.skipIf(!existsSync("data/model/uk_national_totals.json"))("forecasts Northern Ireland as one area on invented counts", () => {
    const r = run("northern-ireland", "--inputs", dir);
    expect(r.out).toMatch(/one area, with no district figures/);
    expect(r.status).toBe(0);
    const f = JSON.parse(readFileSync(path.join(p.run, "forecast.json"), "utf8"));
    expect(Object.keys(f.areas)).toEqual(["N92000002"]);
    expect(Object.keys(f.areas.N92000002)).toEqual(["2021", "2031", "2041", "2051", "2061"]);
    expect(f.areas.N92000002[2041].total).toBeCloseTo(f.nation[2041].total, 6);
    expect(f.belowFloor).toEqual({ N92000002: [] }); // 11 x 400
    rmSync(p.run, { recursive: true, force: true });
  });
});

/**
 * The proof that the nation path is the England and Wales back-test. The 2001 and
 * 2011 census tables are read here on their own and put in the contract's shape;
 * every council's error then has to equal the one validate_out_of_sample.mjs wrote.
 * Needs the held inputs and a v8.1 run, so it is skipped without them (CI).
 */
const HELD = {
  st101: "data/raw/census_2001_ethnicity_age/st101_ethnicity_sex_age_la.csv",
  dc2101: "data/raw/census_2011_ethnicity_age/dc2101ew_ethnicity_sex_age_la.csv",
  base: "data/model/v81/inputs/base_single_year_2021_v81.json",
  oos: "data/model/v81/raw/out-of-sample.json",
};
describe.skipIf(!Object.values(HELD).every((f) => existsSync(f)))("England and Wales through the nation path", () => {
  const BROAD = { WBI: "white_british", WIR: "white_other", WHO: "white_other", MWC: "mixed", MWF: "mixed", MWA: "mixed", MOM: "mixed", IND: "asian", PAK: "asian", BAN: "asian", OAS: "asian", CHI: "asian", BCA: "black", BAF: "black", OBL: "black", OTH: "other" };
  const G16 = Object.keys(BROAD), groupList = G16.map((code) => ({ code, broad: BROAD[code] }));
  const E01 = [, "WBI", "WIR", "WHO", "MWC", "MWF", "MWA", "MOM", "IND", "PAK", "BAN", "OAS", "BCA", "BAF", "OBL", "CHI", "OTH"];
  const E11 = { 2: "WBI", 3: "WIR", 4: "WHO", 5: "WHO", 7: "MWC", 8: "MWF", 9: "MWA", 10: "MOM", 12: "IND", 13: "PAK", 14: "BAN", 15: "CHI", 16: "OAS", 18: "BAF", 19: "BCA", 20: "OBL", 22: "OTH", 23: "OTH" };
  const STARTS = [0, 5, 8, 10, 15, 16, 18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 91];
  const FIVE = [0.19, 0.2, 0.22, 0.2, 0.19], INFANT = [0.22, 0.21, 0.2, 0.19, 0.18];
  const empty = () => Object.fromEntries(G16.map((g) => [g, Object.fromEntries(SEXES.map((s) => [s, Object.fromEntries([...AGES.map((a) => [a, 0]), ["total", 0]])]))]));
  const add = (r, a, v) => { r[a] += v; r.total += v; };
  function read(file, eth, lastBand) {
    const areas = {};
    for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
      const f = line.match(/("[^"]*"|[^,]*)(,|$)/g)?.map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").trim());
      if (!f || !/^[EW]/.test(f[0]) || !eth[Number(f[2])] || !(Number(f[6]) >= 1 && Number(f[6]) <= lastBand)) continue;
      const b = Number(f[6]), lo = STARTS[b - 1], hi = b === lastBand ? 90 : STARTS[b] - 1, width = hi - lo + 1;
      const r = (areas[f[0]] ??= empty())[eth[Number(f[2])]][f[4] === "1" ? "M" : "F"];
      for (let k = 0; k < width; k++) add(r, lo + k, Number(f[8]) * (width === 5 ? (lo ? FIVE : INFANT)[k] : 1 / width));
    }
    for (const [succ, preds] of Object.entries(successors2011())) {
      if (areas[succ] || !preds.length || preds.some((p) => !areas[p])) continue;
      areas[succ] = empty();
      for (const p of preds) for (const g of G16) for (const s of SEXES) for (const a of AGES) add(areas[succ][g][s], a, areas[p][g][s][a]);
    }
    return areas;
  }
  const load = () => {
    const oos = JSON.parse(readFileSync(HELD.oos, "utf8")), codes = oos.areas.map((r) => r.code);
    const pick = (areas) => Object.fromEntries(codes.map((c) => [c, areas[c]]));
    const b = JSON.parse(readFileSync(HELD.base, "utf8")).areas;
    const to16 = { ...Object.fromEntries(G16.map((g) => [g, g])), WGT: "WHO", WRO: "WHO", ARB: "OTH", OOT: "OTH" };
    const actual = Object.fromEntries(codes.map((c) => {
      const out = empty();
      for (const [g, by] of Object.entries(b[c])) if (to16[g]) for (const s of SEXES) { for (const a of AGES) out[to16[g]][s][a] += Number(by[s][a]) || 0; out[to16[g]][s].total += by[s].total; }
      return [c, out];
    }));
    return { oos, start: pick(read(HELD.st101, E01, 22)), base: pick(read(HELD.dc2101, E11, 21)), actual };
  };

  it("gives all 318 councils the published errors, and the scorer the published behaviour", () => {
    const { oos, start, base, actual } = load();
    const run = backTest({ nation: ENGLAND_AND_WALES, start, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode: "age-sex" });
    // England and Wales rounds cells and reads a zero birth ratio as missing in its forecast; its back-test never has.
    const plain = backTest({ nation: { ...ENGLAND_AND_WALES, roundCells: false, zeroBirthRatioIsMissing: false }, start, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode: "age-sex" });
    const published = new Map(oos.areas.map((r) => [r.code, r]));
    const worst = (r) => Math.max(...r.areas.flatMap((a) => Object.keys(a.error).map((g) => Math.abs(a.error[g] - published.get(a.code).error[g]))));
    expect(plain.areas).toHaveLength(318);
    expect(worst(run).toFixed(2)).toBe("1.06");
    expect(worst(plain)).toBeLessThan(1e-9);

    // Scored set by set with the scorer, test 4 included.
    const london = plain.areas.filter((r) => r.code.startsWith("E09")), rest = plain.areas.filter((r) => !r.code.startsWith("E09"));
    const score = (set, extra) => scoreBackTest({ versions: { census: set }, codes: set.map((r) => r.code), pooledDefaults: {}, pastTables: true, ...extra });
    const rand = mulberry32(1);
    const rate = (pool, n, key, sets = 1000) => {
      let k = 0;
      for (let i = 0; i < sets; i++) { const left = [...pool]; const r = score(Array.from({ length: n }, () => left.splice(Math.floor(rand() * left.length), 1)[0]));
        if (key === "all" ? r.outcome === "pass" : r[key] === true) k++; }
      return (100 * k) / sets;
    };
    const rates = { outside32: rate(rest, 32, "tests1to3"), outside11: rate(rest, 11, "tests1to3"), range32: rate(rest, 32, "test4"), range11: rate(rest, 11, "test4"), all32: rate(rest, 32, "all"), all11: rate(rest, 11, "all"), london32: rate(london, 32, "tests1to3"), london11: rate(london, 11, "tests1to3") };
    const note = readFileSync("docs/model/UK_BACKTEST_SCORER.md", "utf8"); // seeded, so the note's rates are exactly these
    for (const n of [32, 11]) expect(note).toContain(`| ${n} councils outside London | ${rates[`outside${n}`].toFixed(1)}% | ${rates[`range${n}`].toFixed(1)}% | ${rates[`all${n}`].toFixed(1)}% |`);
    expect(Math.abs(rates.outside32 - 89.6)).toBeLessThan(4);
    expect(Math.abs(rates.outside11 - 77.2)).toBeLessThan(5);
    expect(rates.london32 + rates.london11).toBe(0);
    // The 22 Welsh councils, against limits made for 22 by the note's rule: 99 in 100 random sets stay within.
    const wales = plain.areas.filter((r) => r.code.startsWith("W"));
    const groups = Object.keys(wales[0].error), sets = Array.from({ length: 4000 }, () => { const left = [...rest]; return Array.from({ length: 22 }, () => left.splice(Math.floor(rand() * left.length), 1)[0]); });
    const at99 = (f) => Object.fromEntries(groups.map((g) => [g, sets.map((x) => f(x, g)).sort((x, y) => x - y)[3959]]));
    const mean = (x, g, f) => x.reduce((t, r) => t + f(r.error[g]), 0) / x.length;
    const limits = { miss: at99((x, g) => mean(x, g, Math.abs)), lean: at99((x, g) => Math.abs(mean(x, g, (e) => e))) };
    expect(wales).toHaveLength(22);
    expect(score(wales, { limits, needed: 15 }).tests1to3).toBe(true);
  }, 120_000);

  it("gives the one-area rows of NI_NATIONAL_PROPOSAL.md, on England and Wales only", () => {
    const { start, base, actual } = load(), note = readFileSync("docs/model/NI_NATIONAL_PROPOSAL.md", "utf8");
    const nation = { ...ENGLAND_AND_WALES, roundCells: false, zeroBirthRatioIsMissing: false };
    const five = groupList.map((g) => ({ ...g, broad: g.broad.startsWith("white") ? "white" : g.broad })), FIVE = Object.keys(ONE_AREA_LIMITS);
    const one = (codes) => {
      const sum = (areas) => asOneArea(Object.fromEntries(codes.map((c) => [c, areas[c]])), G16, "ONE");
      return backTest({ nation, start: sum(start), base: sum(base), actual: sum(actual), groupList: five, settings: PUBLISHED_SETTINGS, capMode: "age-sex" }).areas[0];
    };
    const t1 = (r) => FIVE.every((g) => Math.abs(r.error[g]) <= ONE_AREA_LIMITS[g] + 1e-9), t2 = (r) => FIVE.every((g) => Math.abs(r.error[g]) < Math.abs(r.start.share2011[g] - r.actual[g]) - 1e-9);

    const registry = JSON.parse(readFileSync("src/data/lookups/area-registry.json", "utf8")), today = { E08000016: "E08000038", E08000019: "E08000039" };
    const where = {};
    for (const c of Object.keys(base)) { const a = registry.councils[c] ?? registry.councils[today[c]]; (where[a.region ?? "Wales"] ??= []).push(c); }
    const REGION = { E12000001: "North East", E12000002: "North West", E12000003: "Yorkshire and The Humber", E12000004: "East Midlands", E12000005: "West Midlands", E12000006: "East of England", E12000007: "London", E12000008: "South East", E12000009: "South West", Wales: "Wales" };
    expect(Object.keys(where).sort()).toEqual(Object.keys(REGION).sort());
    for (const [id, name] of Object.entries(REGION)) {
      const r = one(where[id]);
      expect(note).toContain(`| ${name} | ${FIVE.map((g) => r.error[g].toFixed(2)).join(" | ")} | ${t1(r) && t2(r) ? "pass" : "fail"} |`);
      expect(r.error.white).toBeLessThan(0);
    }
    const site = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8")).areas, merged = JSON.parse(readFileSync("src/data/live/census-2011-successors.json", "utf8")).areas;
    const like = Object.keys(base).filter((c) => { const b = merged[c] ?? site[c].baseline; return !c.startsWith("E09") && b.total_population >= 100_000 && (100 * (b.groups_absolute.white_british + b.groups_absolute.white_other)) / b.total_population >= 95; });
    for (const [label, codes] of [["The 100 councils, each run alone as one area", like], ["33 London boroughs, each run alone as one area", Object.keys(base).filter((c) => c.startsWith("E09"))]]) {
      const rows = codes.map((c) => one([c])), pct = (f) => `${Math.round((100 * rows.filter(f).length) / rows.length)}%`;
      expect(note).toContain(`| ${label} | ${pct(t1)} | ${pct(t2)} | ${pct((r) => t1(r) && t2(r))} |`);
    }
  }, 120_000);
});
