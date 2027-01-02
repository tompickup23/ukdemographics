/**
 * housing-demand.json against its two sources, worked out here on its own terms and not
 * with the generator's code: Census 2021 table RM134 (households by tenure and ethnic group
 * of the Household Reference Person) and the projected shares in ethnic-projections.json.
 *
 * Until January 2027 the file weighted rates held for four of the six groups, so Burnley's
 * home ownership read 50.5% where the Census has 60.0%.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const housing = read("src/data/live/housing-demand.json");
const rm134 = read("src/data/live/census-tenure-ethnic.json").areas;
const projections = read("src/data/live/ethnic-projections.json").areas;
const successors = read("src/data/lookups/lad22-to-lad23.json").successors;

const OWNED = "Owned";
const SOCIAL = "Rented: Social rented";
const PRIVATE = "Rented: Private rented or lives rent free";
const WB = "White: English, Welsh, Scottish, Northern Irish or British";
const IRISH = "White: Irish";
const OTHER_WHITE = "White: Gypsy or Irish Traveller, Roma or Other White";
const ASIAN = "Asian, Asian British or Asian Welsh";
const BLACK = "Black, Black British, Black Welsh, Caribbean or African";
const MIXED = "Mixed or Multiple ethnic groups";
const OTHER = "Other ethnic group";

const codes = Object.keys(projections);
/** The RM134 areas a council is made of: itself, or the districts it replaced in April 2023. */
const partsOf = (code: string): string[] => (rm134[code] ? [code] : successors[code].predecessors.map((p: { code: string }) => p.code));
const count = (code: string, row: string, tenure: string): number => {
  let n = 0;
  for (const part of partsOf(code)) n += rm134[part].byEthnic[row][tenure];
  return n;
};
/** A figure to one decimal is within half a tenth of the unrounded one. */
const near = (shown: number, exact: number, what: string) => expect(Math.abs(shown - exact), `${what}: ${shown} against ${exact}`).toBeLessThanOrEqual(0.05 + 1e-9);

/** 2041 shares: six products for each tenure, written out. */
function in2041(code: string) {
  const was = projections[code].current.groups;
  const will = projections[code].projections["2041"];
  const scaled = (tenure: string) =>
    (count(code, WB, tenure) * will.white_british) / was.white_british +
    ((count(code, IRISH, tenure) + count(code, OTHER_WHITE, tenure)) * will.white_other) / was.white_other +
    (count(code, ASIAN, tenure) * will.asian) / was.asian +
    (count(code, BLACK, tenure) * will.black) / was.black +
    (count(code, MIXED, tenure) * will.mixed) / was.mixed +
    (count(code, OTHER, tenure) * will.other) / was.other;
  const [own, social, rent] = [scaled(OWNED), scaled(SOCIAL), scaled(PRIVATE)];
  const all = own + social + rent;
  return { own: (100 * own) / all, social: (100 * social) / all, rent: (100 * rent) / all };
}

describe("housing-demand.json", () => {
  it("has a figure for every council in the projection file", () => {
    expect(Object.keys(housing.areas).sort()).toEqual([...codes].sort());
    expect(codes.filter((c) => !housing.areas[c].dataAvailable)).toEqual([]);
    expect(housing.areasWithData).toBe(codes.length);
  });

  it("2021 is the Total row of RM134", () => {
    for (const code of codes) {
      const a = housing.areas[code];
      const all = count(code, "Total", "Total");
      expect(a.households, a.areaName).toBe(all);
      near(a.currentTenure.ownershipPct, (100 * count(code, "Total", OWNED)) / all, `${a.areaName} owned`);
      near(a.currentTenure.socialRentPct, (100 * count(code, "Total", SOCIAL)) / all, `${a.areaName} social rent`);
      near(a.currentTenure.privateRentPct, (100 * count(code, "Total", PRIVATE)) / all, `${a.areaName} private rent`);
    }
  });

  it("the six groups add up to the Total row, for every tenure", () => {
    for (const code of codes) {
      for (const tenure of ["Total", OWNED, SOCIAL, PRIVATE]) {
        const added = [WB, IRISH, OTHER_WHITE, ASIAN, BLACK, MIXED, OTHER].reduce((n, row) => n + count(code, row, tenure), 0);
        expect(added, `${projections[code].areaName} ${tenure}`).toBe(count(code, "Total", tenure));
      }
    }
  });

  it("2041 holds each group's tenure fixed and scales its households by its projected share", () => {
    let checked = 0;
    for (const code of codes) {
      const a = housing.areas[code];
      if (!a.projectedTenure2041) continue;
      const then = in2041(code);
      near(a.projectedTenure2041.ownershipPct, then.own, `${a.areaName} owned 2041`);
      near(a.projectedTenure2041.socialRentPct, then.social, `${a.areaName} social rent 2041`);
      near(a.projectedTenure2041.privateRentPct, then.rent, `${a.areaName} private rent 2041`);
      const now = (100 * count(code, "Total", SOCIAL)) / count(code, "Total", "Total");
      near(a.socialRentChangePp, then.social - now, `${a.areaName} change`);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("gives no 2041 tenure exactly where the council's 2041 figure is stopped", () => {
    const stopped = codes.filter((c) => projections[c].withheldYears.includes(2041));
    expect(stopped.map((c) => projections[c].areaName)).toContain("Enfield");
    expect(codes.filter((c) => housing.areas[c].projectedTenure2041 === null)).toEqual(stopped);
    expect(codes.filter((c) => housing.areas[c].socialRentChangePp === null)).toEqual(stopped);
  });

  it("the three shares of a year add up to 100", () => {
    for (const code of codes) {
      const a = housing.areas[code];
      for (const t of [a.currentTenure, a.projectedTenure2041]) {
        if (!t) continue;
        const added = t.ownershipPct + t.socialRentPct + t.privateRentPct;
        expect(Math.abs(added - 100), `${a.areaName}: ${added}`).toBeLessThanOrEqual(0.2 + 1e-9);
      }
    }
  });

  it("names the districts behind a council formed in April 2023, and only those councils", () => {
    const formed = codes.filter((c) => housing.areas[c].derivedFrom);
    expect(formed.map((c) => housing.areas[c].areaName).sort()).toEqual(["Cumberland", "North Yorkshire", "Somerset", "Westmorland and Furness"]);
    for (const c of formed) expect(housing.areas[c].derivedFrom.map((d: { code: string }) => d.code)).toEqual(partsOf(c));
  });

  it("pinned cells", () => {
    expect(count("E07000117", "Total", "Total")).toBe(39867);
    expect(count("E07000117", "Total", OWNED)).toBe(23928);
    expect(count("E07000117", ASIAN, OWNED)).toBe(2203);
    expect(count("E07000117", BLACK, SOCIAL)).toBe(45);
    expect(count("E09000010", "Total", "Total")).toBe(120918);
    expect(housing.areas.E07000117.currentTenure).toEqual({ ownershipPct: 60, socialRentPct: 15.6, privateRentPct: 24.4 });
  });
});
