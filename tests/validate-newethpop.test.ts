import { describe, expect, it } from "vitest";
import { NEWETHPOP_GROUPS, buildUnits, readNewethpop, readTs021, score } from "../scripts/validate-newethpop.mjs";
import validation from "../src/data/live/newethpop-validation.json";

/**
 * scripts/validate-newethpop.mjs on a small fixture in NEWETHPOP's own layout: a blank
 * first column, LAD.name, LAD.code, ETH.group, then M0..M100p and F0..F100p.
 *
 * The April 2026 script failed both ways tested here: it mapped BCA and BAF to Black,
 * codes NEWETHPOP's file does not use (it uses BLA, BLC and OBL), so the Black population
 * fell out of every denominator; and it split lines on every comma, so councils with a
 * quoted name such as "Bristol, City of" were dropped.
 */
const AGES = [...Array.from({ length: 100 }, (_, i) => String(i)), "100p"];
const HEADER = ["", "LAD.name", "LAD.code", "ETH.group", ...AGES.map((a) => `M${a}`), ...AGES.map((a) => `F${a}`)];
const q = (s: string) => `"${s}"`;
/** One row: `persons` spread as 1 in M0 and the rest in F0, so the sum is exact. */
const row = (i: number, name: string, code: string, group: string, persons: number) =>
  [q(String(i)), q(name), q(code), q(group), "1", ...Array(100).fill("0"), String(persons - 1), ...Array(100).fill("0")].join(",");

function file(areas: Array<{ name: string; code: string; groups: Record<string, number> }>) {
  let i = 0;
  const lines = [HEADER.map(q).join(",")];
  for (const a of areas) for (const [g, n] of Object.entries(a.groups)) lines.push(row(++i, a.name, a.code, g, n));
  return lines.join("\n") + "\n";
}
const twelve = (over: Partial<Record<string, number>> = {}) =>
  Object.fromEntries(NEWETHPOP_GROUPS.map((g) => [g, over[g] ?? 10])) as Record<string, number>;

const BRISTOL = { name: "Bristol, City of", code: "E06000023", groups: twelve({ WBI: 700, BLA: 50, BLC: 30, OBL: 20 }) };

describe("validate-newethpop: reading NEWETHPOP's file", () => {
  it("reads a quoted name that holds a comma, with every group in place", () => {
    const nep = readNewethpop(file([BRISTOL]));
    expect([...nep.keys()]).toEqual(["E06000023"]);
    const a = nep.get("E06000023")!;
    expect(a.name).toBe("Bristol, City of");
    expect(a.groups.WBI).toBe(700);
    expect(a.groups.BLA + a.groups.BLC + a.groups.OBL).toBe(100);
  });

  it("puts the three Black groups in the denominator", () => {
    const nep = readNewethpop(file([BRISTOL]));
    const ts = readTs021(
      [
        '"GEOGRAPHY_CODE","GEOGRAPHY_NAME","C2021_ETH_20_NAME","OBS_VALUE"',
        '"E06000023","Bristol, City of","Total: All usual residents",1000',
        '"E06000023","Bristol, City of","White: English, Welsh, Scottish, Northern Irish or British",600',
        '"E06000023","Bristol, City of","White: Irish",20',
        '"E06000023","Bristol, City of","White: Gypsy or Irish Traveller",5',
      ].join("\n"),
    );
    const units = buildUnits(nep, { E06000023: "Bristol, City of" }, {});
    const { rows } = score(units, nep, ts, { E06000023: "Bristol, City of" });
    // 700 of 700 + 100 Black + 8 other groups at 10 = 880; leaving the Black groups out would give 700 of 780.
    expect(rows[0].predictedWBI).toBeCloseTo((700 / 880) * 100, 3);
    // WBI is scored against White British, Irish and Gypsy or Irish Traveller together.
    expect(rows[0].actualWBI).toBeCloseTo(62.5, 6);
  });

  it("stops on the old code map's group codes", () => {
    const old = { ...BRISTOL, groups: { ...twelve(), BCA: 30 } };
    expect(() => readNewethpop(file([old]))).toThrow(/BCA.*is not one of/);
  });

  it("stops when an area lacks a group, or a group sums to zero across the file", () => {
    const { OBL: _drop, ...eleven } = twelve();
    expect(() => readNewethpop(file([{ ...BRISTOL, groups: eleven }]))).toThrow(/lacks OBL/);
    expect(() => readNewethpop(file([{ ...BRISTOL, groups: twelve({ BLA: 0 }) }]))).toThrow(/sums to zero/);
  });

  it("stops on a blank age cell rather than reading it as zero", () => {
    const text = file([BRISTOL]).replace(/,"WBI",1,/, ',"WBI",,');
    expect(() => readNewethpop(text)).toThrow(/is not a number/);
  });
});

describe("validate-newethpop: matching councils to NEWETHPOP's areas", () => {
  const nep = readNewethpop(
    file([
      { name: "Bristol, City of", code: "E06000023", groups: twelve() },
      { name: "City of London+Westminster", code: "E09000001+E09000033", groups: twelve() },
      { name: "Northumberland UA", code: "E06000048", groups: twelve() },
      { name: "Bournemouth", code: "E06000028", groups: twelve({ WBI: 100 }) },
      { name: "Poole", code: "E06000029", groups: twelve({ WBI: 200 }) },
      { name: "Christchurch", code: "E07000048", groups: twelve({ WBI: 300 }) },
    ]),
  );
  const councils = {
    E06000023: "Bristol, City of",
    E09000001: "City of London",
    E09000033: "Westminster",
    E06000057: "Northumberland",
    E06000058: "Bournemouth, Christchurch and Poole",
  };
  const successors = { E06000057: ["E06000048"], E06000058: ["E06000028", "E06000029", "E07000048"] };

  it("joins directly, through a reissued code, by summing merged districts, and scores a pair once", () => {
    const units = buildUnits(nep, councils, successors);
    const by = Object.fromEntries(units.map((u) => [u.id, u]));
    expect(units).toHaveLength(4);
    expect(by.E06000023.join).toBe("direct");
    expect(by["E09000001+E09000033"]).toMatchObject({ join: "pair", members: ["E09000001", "E09000033"] });
    expect(by.E06000057).toMatchObject({ join: "recoded", newethpopCodes: ["E06000048"] });
    expect(by.E06000058).toMatchObject({ join: "merged", newethpopCodes: ["E06000028", "E06000029", "E07000048"] });
  });

  it("stops on a council it cannot match", () => {
    expect(() => buildUnits(nep, { ...councils, E06000099: "Nowhere" }, successors)).toThrow(/E06000099 Nowhere/);
  });

  it("stops when one NEWETHPOP area would be scored for two councils", () => {
    expect(() => buildUnits(nep, { ...councils, E06000098: "Twin" }, { ...successors, E06000098: ["E06000048"] })).toThrow(/both/);
  });
});

describe("validate-newethpop: the published file", () => {
  const v = validation as any;
  it("covers every council once, records its inputs, group and area rule, and recomputes its summary", () => {
    const units = Object.values(v.units) as any[];
    expect(v.summary.unitsScored).toBe(units.length);
    expect(v.summary.councilsCovered).toBe(units.reduce((t, u) => t + u.members.length, 0));
    expect(v.inputs.map((i: any) => i.sha256)).toEqual(expect.arrayContaining([expect.stringMatching(/^[0-9a-f]{64}$/)]));
    expect(v.groupDefinition.definition).toBe("White: British, Irish, Gypsy, Irish Traveller");
    expect(v.areaRule).toMatch(/City of London with Westminster/);
    expect(v.generated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const mae = units.reduce((t, u) => t + Math.abs(u.errorWBI), 0) / units.length;
    expect(Math.abs(mae - v.summary.meanAbsoluteErrorWBI)).toBeLessThan(0.001);
    expect(units.filter((u) => u.errorWBI > 0).length).toBe(v.summary.overPredictCount);
    for (const u of units) {
      const g = u.predictedGroups;
      expect(NEWETHPOP_GROUPS.every((k) => k in g), u.id).toBe(true);
      expect(g.BLA + g.BLC + g.OBL, `${u.id} has no Black population`).toBeGreaterThan(0);
    }
  });
});
