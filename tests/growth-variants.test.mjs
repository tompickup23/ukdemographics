// The growth study's rules (docs/model/GROWTH_STUDY_PLAN.md) on invented
// populations: the published model is the default, and each rule does what the
// plan says. The check that the back-test script and the engine give the same
// answer on the real councils is in tests/growth-agreement.test.mjs.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { BIRTHS_POOL, cellGain, growthVariant, halved, isPublished, sharedMixedRates, variantName, VARIANTS } from "../scripts/model/lib/growth-variants.mjs";
import { applyBrexitDamp, applySchoolCalibration, BROAD_OF, computeRatios, newCapStats, prepareGrowth, projectArea } from "../scripts/model/lib/hp-core.mjs";
import { ENGLAND_AND_WALES } from "../scripts/model/lib/nation-config.mjs";
import { GROUPS as SCORED, peopleError, recommend, verdict } from "../scripts/model/score_growth_study.mjs";

const AGES = Array.from({ length: 91 }, (_, i) => i), GROUPS = ["WBI", "WHO", "IND", "MWA"], CODE = "E07000001";
const nation = { ...ENGLAND_AND_WALES, roundCells: false };
const SETTINGS = { useShrinkage: false, shrinkK: 25, ceiling: 1.65, floor: 0.05 };
// People in every age and sex cell: White British fall, the others grow (Mixed more slowly), but only to age 59.
const EARLIER = { WBI: 1000, WHO: 100, IND: 100, MWA: 100 };
const LATER = { WBI: () => 900, WHO: (a) => (a < 60 ? 150 : 50), IND: (a) => (a < 60 ? 150 : 50), MWA: (a) => (a < 60 ? 120 : 50) };

function world(variant, { damp = false, school = null } = {}) {
  const base2021 = { areas: { [CODE]: Object.fromEntries(GROUPS.map((g) => [g, Object.fromEntries(["M", "F"].map((s) => {
    const row = Object.fromEntries(AGES.map((a) => [a, LATER[g](a)]));
    return [s, { ...row, total: AGES.reduce((t, a) => t + row[a], 0) }];
  }))])) } };
  const pop2011 = new Map(GROUPS.flatMap((g) => ["M", "F"].flatMap((s) => AGES.map((a) => [`${CODE}|${g}|${s}|${a}`, EARLIER[g]]))));
  const { ccrs, cwrs } = computeRatios(base2021, pop2011, [CODE], GROUPS, SETTINGS, nation);
  const growth = prepareGrowth({ variant, base2021, pop2011, areaCodes: [CODE], groups: GROUPS, ccrs, nation });
  if (damp) applyBrexitDamp(ccrs, [CODE], undefined, growth);
  if (school) applySchoolCalibration(ccrs, school, base2021, SETTINGS, undefined, growth);
  const ctx = { base2021, groups: GROUPS, ages: AGES, ccrs, cwrs, control: null, capMode: "total", capStats: newCapStats(), nation, growth };
  return { growth, ctx, ccrs, base2021, out: projectArea(CODE, ctx) };
}

describe("the growth variants", () => {
  it("are the published model unless asked for", () => {
    expect(isPublished(growthVariant())).toBe(true);
    expect(Object.keys(VARIANTS)).toEqual(["RO", "GO", "RM", "GM", "XM", "HM"]);
    for (const [k, v] of Object.entries(VARIANTS)) expect(variantName(growthVariant(v))).toBe(k);
    expect(() => growthVariant({ movement: "ccd" })).toThrow(/--movement/);
    expect(() => growthVariant({ births: "mixed" })).toThrow(/--births/);
    expect(world(VARIANTS.RO).growth).toBeNull();
  });

  it("add the same people each decade where a cell grew, and keep the ratio where it shrank", () => {
    const { growth, ccrs, out } = world(VARIANTS.GO), ratio = world(VARIANTS.RO).out;
    // Indian cohorts that reached 59 or less gained 50; the later ones halved.
    expect(growth.gains.get(`${CODE}|IND|F|20`)).toBe(50);
    expect(growth.gains.has(`${CODE}|IND|F|55`)).toBe(false);
    expect(ccrs.get(`${CODE}|IND|F|55`)).toBe(0.5);
    expect([...growth.gains.keys()].some((k) => k.includes("|WBI|"))).toBe(false);
    // One step from the same base is the same count whichever rule; the second step is not.
    const grew = (o, y) => o[y].eth.IND;
    expect(grew(out, 2041)).toBeLessThan(grew(ratio, 2041));
    expect(grew(out, 2061) / grew(out, 2021)).toBeLessThan(grew(ratio, 2061) / grew(ratio, 2021));
    expect(out[2061].eth.WBI).toBeCloseTo(ratio[2061].eth.WBI, 9);
  });

  it("takes a thin cell's gain as counted, negative or not, and never goes below nought", () => {
    expect(cellGain(1.2, 5, 3)).toBe(-2);
    expect(cellGain(1.3, 0, 7)).toBe(7);
    expect(cellGain(1, 10, 10)).toBeNull();
    expect(cellGain(0.9, 10, 9)).toBeNull();
    const { ctx } = world(VARIANTS.GO);
    ctx.growth.gains.set(`${CODE}|IND|F|20`, -1e6);
    expect(projectArea(CODE, ctx)[2031].eth.IND).toBeGreaterThan(0);
  });

  it("leave White Other on ratios in XM only", () => {
    const has = (v, g) => [...world(v).growth.gains.keys()].some((k) => k.includes(`|${g}|`));
    expect([has(VARIANTS.GM, "WHO"), has(VARIANTS.XM, "WHO"), has(VARIANTS.XM, "IND")]).toEqual([true, false, true]);
  });

  it("halve the growth in a ratio, and halve it again each decade", () => {
    [1.32, 1.16, 1.08, 1.04].forEach((r, i) => expect(halved(1.64, i + 1)).toBeCloseTo(r, 12));
    expect(halved(0.7, 1)).toBe(0.7);
    const eth = (v) => world(v).out[2031].eth.WHO;
    expect(eth(VARIANTS.HM)).toBeLessThan(eth(VARIANTS.RM));
  });

  it("take the damp and the School Census step off a gain as off a ratio", () => {
    const damped = world(VARIANTS.GO, { damp: true }).growth.gains;
    expect(damped.get(`${CODE}|WHO|F|20`)).toBeCloseTo(42.5, 9);
    expect(damped.get(`${CODE}|WHO|F|40`)).toBe(50);
    expect(damped.get(`${CODE}|IND|F|20`)).toBe(50);
    const school = { areas: [{ areaCode: CODE, comparison: { asian: { censusChildPct: 10, schoolPct: 20, gapPp: 10 } } }] };
    const { growth } = world(VARIANTS.GO, { school });
    expect(growth.factors.get(`${CODE}|IND|M|3`)).toBeCloseTo(1.02, 12);
    expect(growth.factors.has(`${CODE}|IND|M|6`)).toBe(false);
  });

  it("take Mixed children from the women of every group but White, pooled with the nation", () => {
    const list = [["WBI", "white_british"], ["IND", "asian"], ["MWA", "mixed"], ["MWC", "mixed"]].map(([code, broad]) => ({ code, broad }));
    const kids = { A: { MWA: 30, MWC: 10 }, B: { MWA: 270, MWC: 90 } }, women = { A: { WBI: 9999, IND: 60, MWA: 40, MWC: 0 }, B: { WBI: 9999, IND: 800, MWA: 100, MWC: 0 } };
    const r = sharedMixedRates(["A", "B"], list, (c, g) => kids[c][g] ?? 0, (c, g) => women[c][g]);
    expect(r.mothers).toEqual(["IND", "MWA", "MWC"]);
    expect(r.national).toEqual({ MWA: 0.3, MWC: 0.1 });
    expect(BIRTHS_POOL).toBe(100);
    expect(r.rate("A", "MWA")).toBeCloseTo((30 + 100 * 0.3) / 200, 12);
    // In the engine: only the Mixed group's children change.
    const own = world(VARIANTS.RO).out[2031].eth, shared = world(VARIANTS.RM).out[2031].eth;
    expect(shared.MWA).not.toBeCloseTo(own.MWA, 3);
    for (const g of ["WBI", "WHO", "IND"]) expect(shared[g]).toBeCloseTo(own[g], 9);
  });

  it("cannot be mixed with the simulation's noise, or run on an unnamed group", () => {
    const { ctx } = world(VARIANTS.GM);
    expect(() => projectArea(CODE, ctx, { ccr: (r) => r, cwr: (r) => r })).toThrow(/noise/);
    expect(() => prepareGrowth({ variant: VARIANTS.GM, base2021: { areas: {} }, pop2011: new Map(), areaCodes: [], groups: ["ALL"], ccrs: new Map() })).toThrow(/ALL/);
    expect(BROAD_OF.OOT).toBe("other");
  });
});

describe("the growth flags", () => {
  const run = (script, ...args) => { const r = spawnSync(process.execPath, [`scripts/model/${script}`, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };

  it("never write the site's format, or under src/", () => {
    expect(run("run_hp_single_year.mjs", "--movement", "gain", "--output", "/tmp/never.json")).toMatchObject({ status: 2, out: expect.stringMatching(/--format raw/) });
    expect(run("run_hp_single_year.mjs", "--births", "shared", "--format", "raw", "--output", "src/data/live/never.json")).toMatchObject({ status: 2, out: expect.stringMatching(/under src/) });
    expect(run("run_stochastic_hp.mjs", "--movement", "gain").out).toMatch(/unknown flag --movement/);
  });

  it("are refused for any scored run, and for Scotland but for the second figure's rule, before a file is read", () => {
    expect(run("run_v81.mjs", "--nation", "scotland", "--movement", "gain")).toMatchObject({ status: 2, out: expect.stringMatching(/only other rule is the second figure's/) });
    expect(run("run_v81.mjs", "--nation", "scotland", "--back-test", "--movement", "gain", "--births", "shared")).toMatchObject({ status: 2, out: expect.stringMatching(/scored once/) });
    expect(run("run_v81.mjs", "--nation", "northern-ireland", "--back-test", "--births", "shared")).toMatchObject({ status: 2, out: expect.stringMatching(/scored once/) });
    expect(run("validate_out_of_sample.mjs", "--ratio-mode", "gains").status).toBe(2);
    expect(run("validate_out_of_sample.mjs", "--births", "shared", "--simulations", "5").out).toMatch(/perturbs ratios only/);
  });
});

describe("the scoring rule of the plan", () => {
  it("needs both a clear interval and a change of 5 per cent", () => {
    expect(verdict({ diff: -0.1, lo: -0.2, hi: -0.01 }, 1)).toBe("better");
    expect(verdict({ diff: -0.04, lo: -0.05, hi: -0.03 }, 1)).toBe("no different");
    expect(verdict({ diff: -0.1, lo: -0.2, hi: 0.01 }, 1)).toBe("no different");
    expect(verdict({ diff: 0.1, lo: 0.01, hi: 0.2 }, 1)).toBe("worse");
  });

  it("scores people by lean, typical miss and total, over groups large enough at the start", () => {
    expect(peopleError([[1100, 1000, 1000], [1800, 2000, 1500], [9, 1, 999]], 1000)).toMatchObject({ n: 2, projected: 2909, counted: 3001 });
    expect(peopleError([[1100, 1000, 1000], [1800, 2000, 1500]], 1000).lean).toBeCloseTo(0, 9);
    expect(peopleError([[1100, 1000, 1000], [1800, 2000, 1500]], 1000).typicalMiss).toBeCloseTo(10, 9);
  });

  it("recommends nothing that is worse in a group, however good the rest", () => {
    const scope = (bad) => ({ groups: Object.fromEntries(SCORED.map((g) => [g, { verdict: g === bad ? "worse" : "better" }])), mixedChildren: { typicalMiss: 5 } });
    const variant = (bad) => ({ all: scope(bad), outsideLondon: scope(bad), london: scope() });
    const capped = (bad) => ({ variants: { RO: variant(), GM: variant(bad) }, regions: { "six groups": { chosen: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, i < 6 ? "GO" : "RO"])) } } });
    expect(recommend(capped()).GM).toMatchObject({ regionsPicked: 6, passes1to4: true });
    expect(recommend(capped("asian")).GM).toMatchObject({ worse: ["asian"], passes1to4: false });
  });
});
