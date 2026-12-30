import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  applyBrexitDamp, applySchoolCalibration, computeRatios, newCapStats, projectArea, ratioSettings, PROJ_YEARS, SEXES,
} from "../scripts/model/lib/hp-core.mjs";
import {
  adjustmentApplies, censusInterval, nationConfig, runnableNation, withConvertedBase,
  DEFAULT_NATION, ENGLAND_AND_WALES, NATIONS, NORTHERN_IRELAND, SCOTLAND,
} from "../scripts/model/lib/nation-config.mjs";

/**
 * The nation configuration must leave England and Wales exactly as it was, and
 * must stop a run whose census years do not fit the projection step.
 *
 * The fixture's numbers are made up by a seeded generator and mean nothing.
 */
const GROUPS = ["WBI", "WHO", "PAK", "OOT"];
const AGES = Array.from({ length: 91 }, (_, i) => i);
const SETTINGS = ratioSettings({});

type Area = Record<string, Record<string, Record<string, number>>>;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function fixture(codes: string[]) {
  const rand = rng(20261230);
  const base = { areas: {} as Record<string, Area> };
  const prior = new Map<string, number>();
  for (const code of codes) {
    const area: Area = {};
    for (const eth of GROUPS) {
      const scale = eth === "WBI" ? 900 : eth === "OOT" ? 6 : 90;
      area[eth] = {};
      for (const sex of SEXES) {
        area[eth][sex] = {};
        let total = 0;
        for (const age of AGES) {
          const v = Math.floor(rand() * scale);
          area[eth][sex][age] = v;
          total += v;
          prior.set(`${code}|${eth}|${sex}|${age}`, Math.floor(rand() * scale));
        }
        area[eth][sex].total = total;
      }
    }
    base.areas[code] = area;
  }
  return { base, prior };
}

/** Targets near each cell's own size, so the age-sex cap has work to do in every year. */
const control = (base: { areas: Record<string, Area> }) => ({
  total: (code: string, year: number) =>
    Math.round(GROUPS.reduce((t, e) => t + SEXES.reduce((u, s) => u + base.areas[code][e][s].total, 0), 0) * (1 + (year - 2021) / 300)),
  cell: (code: string, sex: string, age: number, year: number) =>
    Math.round(GROUPS.reduce((t, e) => t + base.areas[code][e][sex][age], 0) * (1 + (year - 2021) / 400)),
});

const SCHOOL = { areas: [{ areaCode: "E07000117", comparison: { asian: { censusChildPct: 20, schoolPct: 25, gapPp: 5 } } }] };

function run(codes: string[], capMode: string | null, nation?: typeof ENGLAND_AND_WALES, adjust = true) {
  const { base, prior } = fixture(codes);
  // With no nation named the functions are called as run_stochastic_hp.mjs calls them.
  const named = nation ? [nation] : [];
  const { ccrs, cwrs } = computeRatios(base, prior, codes, GROUPS, SETTINGS, ...named);
  if (adjust) {
    applyBrexitDamp(ccrs, codes, ...named);
    applySchoolCalibration(ccrs, SCHOOL, base, SETTINGS, ...named);
  }
  const capStats = newCapStats();
  const ctx = {
    base2021: base, groups: GROUPS, ages: AGES, ccrs, cwrs,
    control: capMode ? control(base) : null, capMode: capMode ?? "total", capStats, ageSex: true,
    ...(nation ? { nation } : {}),
  };
  const areas = Object.fromEntries(codes.map((c) => [c, projectArea(c, ctx)]));
  return { areas, capStats, ccrs: [...ccrs], cwrs: [...cwrs] };
}

const sha = (o: unknown) => createHash("sha256").update(JSON.stringify(o)).digest("hex");
const EW = ["E07000117", "E06000008", "W06000015"];

describe("England and Wales is unchanged", () => {
  // Taken from hp-core.mjs as it stood at cb87455, before it read a nation
  // configuration, on this fixture. They move only if the arithmetic does.
  const PINNED: Record<string, string> = {
    "age-sex": "b0c6f225512921f33a4f519c95f42ecd2dd6a0eeb4fdb81b8cc59197421709a8",
    total: "13f7307b1f47f744b7207207fae63e9cd490f61701edc10677db26e99b835654",
    none: "1e7efed317d9ba7b51205f60547b0c11cfe4acad0fad70d636d7eba1c8804aec",
  };

  for (const [mode, hash] of Object.entries(PINNED)) {
    const cap = mode === "none" ? null : mode;
    it(`gives the ratios and counts of the engine before nations, cap ${mode}`, () => {
      expect(sha(run(EW, cap))).toBe(hash);
    });
    it(`gives the same whether England and Wales is named or left out, cap ${mode}`, () => {
      expect(sha(run(EW, cap, ENGLAND_AND_WALES))).toBe(hash);
    });
  }

  it("holds the years, step and adjustments of v8.1", () => {
    expect(DEFAULT_NATION).toBe(ENGLAND_AND_WALES);
    expect(nationConfig()).toBe(ENGLAND_AND_WALES);
    expect(PROJ_YEARS).toEqual([2031, 2041, 2051, 2061]);
    expect(ENGLAND_AND_WALES).toMatchObject({
      priorCensusYear: 2011, baseYear: 2021, step: 10, openAge: 90, openAgeSurvival: { years: 10, ratio: 0.3 },
      projectionYears: PROJ_YEARS, conversion: null,
    });
    expect(adjustmentApplies(ENGLAND_AND_WALES, "brexitDamp")).toBe(true);
    expect(adjustmentApplies(ENGLAND_AND_WALES, "schoolCalibration")).toBe(true);
    expect(runnableNation(ENGLAND_AND_WALES)).toBe(ENGLAND_AND_WALES);
  });
});

describe("Scotland is refused until its base is converted", () => {
  const codes = ["S12000033", "S12000036"];
  const converted = () => withConvertedBase(SCOTLAND, { baseYear: 2021, method: "test only" });

  it("has censuses eleven years apart and a ten year step", () => {
    expect(censusInterval(SCOTLAND)).toBe(11);
    expect(SCOTLAND.step).toBe(10);
  });

  it("stops the ratios and the projection, and says why", () => {
    const { base, prior } = fixture(codes);
    const why = /Scotland: the populations for 2011 and 2022 are 11 years apart and the projection step is 10 years.*no converted base was supplied/;
    expect(() => computeRatios(base, prior, codes, GROUPS, SETTINGS, SCOTLAND)).toThrow(why);
    const ctx = { base2021: base, groups: GROUPS, ages: AGES, ccrs: new Map(), cwrs: new Map(), control: null, capMode: "total", capStats: newCapStats(), nation: SCOTLAND };
    expect(() => projectArea(codes[0], ctx)).toThrow(why);
  });

  it("runs once a converted base is declared, and keeps how it was converted", () => {
    const nation = converted();
    expect(nation).toMatchObject({ baseYear: 2021, priorCensusYear: 2011, conversion: { method: "test only", fromBaseYear: 2022, fromPriorCensusYear: 2011 } });
    const { areas } = run(codes, "age-sex", nation, false);
    expect(Object.keys(areas[codes[0]])).toEqual(["2021", "2031", "2041", "2051", "2061"]);
    expect(SCOTLAND.baseYear).toBe(2022);
  });

  it("refuses a conversion that does not close the gap, names no method or is made twice", () => {
    expect(() => withConvertedBase(SCOTLAND, { baseYear: 2020, method: "x" })).toThrow(/9 years apart/);
    expect(() => withConvertedBase(SCOTLAND, { baseYear: 2021, method: " " })).toThrow(/how it was converted/);
    expect(() => withConvertedBase(SCOTLAND, { method: "x" })).toThrow(/the year it stands for/);
    expect(() => withConvertedBase(converted(), { baseYear: 2021, method: "x" })).toThrow(/already been converted/);
  });

  it("refuses a base one step apart that does not lead to the projection years", () => {
    // 2012 and 2022 are ten years apart, but 2022 plus ten is 2032, not 2031.
    expect(() => withConvertedBase(SCOTLAND, { priorYear: 2012, method: "x" })).toThrow(/projection year 2031 is not 10 years after 2022/);
  });
});

describe("adjustments made for England and Wales stay there", () => {
  it.each([["Scotland", SCOTLAND], ["Northern Ireland", NORTHERN_IRELAND]])("%s takes neither", (_name, nation) => {
    expect(adjustmentApplies(nation, "brexitDamp")).toBe(false);
    expect(adjustmentApplies(nation, "schoolCalibration")).toBe(false);
    const { base } = fixture(["N09000003"]);
    const ccrs = new Map([["N09000003|WHO|M|20", 1.4]]);
    expect(() => applyBrexitDamp(ccrs, ["N09000003"], nation)).toThrow(/brexitDamp does not apply/);
    expect(() => applySchoolCalibration(ccrs, SCHOOL, base, SETTINGS, nation)).toThrow(/schools in England only/);
    expect(ccrs.get("N09000003|WHO|M|20")).toBe(1.4);
  });

  it("Northern Ireland's censuses are one step apart, so it runs without a conversion", () => {
    expect(censusInterval(NORTHERN_IRELAND)).toBe(10);
    const { areas } = run(["N09000003"], null, NORTHERN_IRELAND, false);
    expect(Object.keys(areas.N09000003)).toEqual(["2021", "2031", "2041", "2051", "2061"]);
  });
});

describe("configurations are checked", () => {
  it("names the nations it knows and refuses any other", () => {
    expect(Object.keys(NATIONS)).toEqual(["england-wales", "scotland", "northern-ireland"]);
    expect(() => nationConfig("wales")).toThrow(/unknown nation "wales"/);
    expect(() => nationConfig("toString")).toThrow(/unknown nation/);
    expect(() => adjustmentApplies(SCOTLAND, "covid")).toThrow(/unknown adjustment/);
  });

  it("refuses the ten year survival of the open age group for any other step", () => {
    const eleven = { ...SCOTLAND, step: 11, projectionYears: [2033, 2044] };
    expect(() => runnableNation(eleven)).toThrow(/covers 10 years and the projection step is 11 years/);
  });

  it("refuses a base whose ages stop before the open age group", () => {
    const { base } = fixture(["N09000003"]);
    const ctx = { base2021: base, groups: GROUPS, ages: AGES.slice(0, 86), ccrs: new Map(), cwrs: new Map(), control: null, capMode: "total", capStats: newCapStats(), nation: NORTHERN_IRELAND };
    expect(() => projectArea("N09000003", ctx)).toThrow(/single years of age 0 to 90/);
  });

  it("cannot be changed by a caller", () => {
    expect(Object.isFrozen(ENGLAND_AND_WALES)).toBe(true);
    expect(Object.isFrozen(ENGLAND_AND_WALES.projectionYears)).toBe(true);
    expect(Object.isFrozen(ENGLAND_AND_WALES.adjustments.brexitDamp)).toBe(true);
  });
});
