/**
 * The Economic profile section on place pages and the rates by ethnic group behind it.
 *
 * Until 2 January 2027 the section weighted rates held for four of the six groups, and the
 * Asian and Black groups were added into White British because their Census labels hold the
 * word British. The figures here are worked out again from the Census counts, on this file's
 * own terms and not with the code that wrote them. tests/economic-profile-layout.spec.ts
 * holds every built page to the same counts.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { groupOf, ratesByGroup, BLOCKS } from "../scripts/model/lib/census-by-group.mjs";

const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const file = read("src/data/live/ethnic-projections.json");
const areas = file.areas as Record<string, any>;
const housing = read("src/data/live/housing-demand.json").areas;
const rm134 = read("src/data/live/census-tenure-ethnic.json").areas;
const rm043 = read("src/data/live/census-health-ethnic.json").areas;
const successors = read("src/data/lookups/lad22-to-lad23.json").successors;
const codes = Object.keys(areas);

const WB = "White: English, Welsh, Scottish, Northern Irish or British";
const ASIAN = "Asian, Asian British or Asian Welsh";
const BLACK = "Black, Black British, Black Welsh, Caribbean or African";
const ROWS: Record<string, string[]> = {
  "White British": [WB],
  "White Other": ["White: Irish", "White: Gypsy or Irish Traveller, Roma or Other White"],
  Asian: [ASIAN],
  Black: [BLACK],
  Mixed: ["Mixed or Multiple ethnic groups"],
  Other: ["Other ethnic group"],
};
const OWNED = "Owned", SOCIAL = "Rented: Social rented", PRIVATE = "Rented: Private rented or lives rent free";

const count = (table: any, code: string, rows: string[], cell: string): number => {
  const parts: string[] = table[code] ? [code] : successors[code].predecessors.map((p: any) => p.code);
  return parts.reduce((n, p) => n + rows.reduce((m, row) => m + table[p].byEthnic[row][cell], 0), 0);
};
const share = (table: any, code: string, rows: string[], cell: string) => (100 * count(table, code, rows, cell)) / count(table, code, rows, "Total");
const near = (shown: number, exact: number, what: string) => expect(Math.abs(shown - exact), `${what}: ${shown} against ${exact}`).toBeLessThanOrEqual(0.05 + 1e-9);

describe("what the Economic profile section shows", () => {
  const template = fs.readFileSync("src/pages/places/[slug].astro", "utf8");
  const section = template.slice(template.indexOf('id="economy">'), template.indexOf('<SectionDates section="economy"'));

  it("prints three figures, all from the all-household row, and names the table", () => {
    expect([...section.matchAll(/class="data-value">\{fmtPct\(([^)]+)\)\}/g)].map((m) => m[1])).toEqual([
      "housing.currentTenure.ownershipPct", "housing.currentTenure.socialRentPct", "housing.currentTenure.privateRentPct",
    ]);
    expect(section.match(/class="data-value"/g)).toHaveLength(3);
    expect(section).toContain("RM134 Tenure by ethnic group, Household Reference Persons");
    expect(section).not.toMatch(/employ|qualification|degree/i);
  });

  it("is the Total row of RM134 for every council", () => {
    expect(codes).toHaveLength(318);
    for (const c of codes) {
      const a = housing[c];
      expect(a.households, a.areaName).toBe(count(rm134, c, ["Total"], "Total"));
      near(a.currentTenure.ownershipPct, share(rm134, c, ["Total"], OWNED), `${a.areaName} owned`);
      near(a.currentTenure.socialRentPct, share(rm134, c, ["Total"], SOCIAL), `${a.areaName} social rent`);
      near(a.currentTenure.privateRentPct, share(rm134, c, ["Total"], PRIVATE), `${a.areaName} private rent`);
    }
  });

  it("pins Harrow, Burnley and Lambeth: RM134, row Total", () => {
    for (const [code, owned, all, shown] of [
      ["E09000015", 53697, 89643, [59.9, 10.4, 29.7]],
      ["E07000117", 23928, 39867, [60, 15.6, 24.4]],
      ["E09000022", 46910, 134686, [34.8, 33.6, 31.6]],
    ] as const) {
      expect(count(rm134, code, ["Total"], OWNED)).toBe(owned);
      expect(count(rm134, code, ["Total"], "Total")).toBe(all);
      const t = housing[code].currentTenure;
      expect([t.ownershipPct, t.socialRentPct, t.privateRentPct]).toEqual(shown);
    }
  });
});

describe("rates by ethnic group in ethnic-projections.json", () => {
  it("tenure is each group's own row of RM134, for every council", () => {
    for (const c of codes) {
      const held = Object.keys(ROWS).filter((g) => count(rm134, c, ROWS[g], "Total") > 0);
      expect(Object.keys(areas[c].housingTenure).sort(), areas[c].areaName).toEqual(held.sort());
      for (const g of held) {
        const t = areas[c].housingTenure[g], at = `${areas[c].areaName} ${g}`;
        expect(Object.keys(t)).toEqual(["ownershipRate", "socialRentRate", "privateRentRate"]);
        near(t.ownershipRate, share(rm134, c, ROWS[g], OWNED), `${at} owned`);
        near(t.socialRentRate, share(rm134, c, ROWS[g], SOCIAL), `${at} social rent`);
        near(t.privateRentRate, share(rm134, c, ROWS[g], PRIVATE), `${at} private rent`);
      }
    }
  });

  it("health is each group's own row of RM043, and no cell reads 100 and 0", () => {
    for (const c of codes) {
      const held = Object.keys(ROWS).filter((g) => count(rm043, c, ROWS[g], "Total") > 0);
      expect(Object.keys(areas[c].health).sort(), areas[c].areaName).toEqual(held.sort());
      for (const g of held) {
        const h = areas[c].health[g], at = `${areas[c].areaName} ${g}`;
        expect(Object.keys(h)).toEqual(["goodHealthPct", "notGoodHealthPct"]);
        near(h.goodHealthPct, share(rm043, c, ROWS[g], "Good health"), `${at} good`);
        near(h.notGoodHealthPct, share(rm043, c, ROWS[g], "Not good health"), `${at} not good`);
        // A very small group may have nobody in poor health; the fault gave it to every cell.
        if (count(rm043, c, ROWS[g], "Not good health") > 0) expect(h.notGoodHealthPct === 0 && h.goodHealthPct === 100, `${at} reads 100 and 0`).toBe(false);
      }
    }
  });

  it("no White British rate has Asian or Black counts added in", () => {
    let apart = 0;
    for (const c of codes) {
      for (const [table, block, cell, field] of [[rm134, "housingTenure", OWNED, "ownershipRate"], [rm043, "health", "Good health", "goodHealthPct"]] as const) {
        const own = share(table, c, [WB], cell), pooled = share(table, c, [WB, ASIAN, BLACK], cell);
        if (Math.abs(own - pooled) <= 0.11) continue; // too close to tell one from the other at one decimal
        apart++;
        expect(Math.abs(areas[c][block]["White British"][field] - pooled), `${areas[c].areaName} ${block} is the pooled rate`).toBeGreaterThan(0.05);
      }
    }
    expect(apart).toBeGreaterThan(300);
  });

  it("pins the White British rate for Harrow, Burnley and Lambeth: RM134, row White British", () => {
    expect([count(rm134, "E09000015", [WB], OWNED), count(rm134, "E07000117", [WB], OWNED), count(rm134, "E09000022", [WB], OWNED)]).toEqual([16777, 20910, 27246]);
    expect(areas.E09000015.housingTenure["White British"].ownershipRate).toBe(71.2);
    expect(areas.E07000117.housingTenure["White British"].ownershipRate).toBe(62);
    expect(areas.E09000022.housingTenure["White British"].ownershipRate).toBe(49.1);
  });

  it("holds no employment or qualification rate, and says so", () => {
    for (const c of codes) {
      expect(areas[c].economicActivity, areas[c].areaName).toBeNull();
      expect(areas[c].qualifications, areas[c].areaName).toBeNull();
    }
    expect(file.rebuiltFromCensus.map((r: any) => [r.field, r.councils])).toEqual([["areas.<code>.housingTenure", 318], ["areas.<code>.health", 318]]);
    expect(JSON.stringify(file.rebuiltFromCensus)).not.toMatch(/[\u2013\u2014]| - /);
    const demand = fs.readFileSync("src/data/live/health-demand.json", "utf8");
    expect(demand).not.toMatch(/healthDemandScore|avgEmploymentRate|avgNoQualsRate/);
  });
});

describe("Census labels", () => {
  it("are matched whole", () => {
    for (const [group, labels] of Object.entries(ROWS)) for (const l of labels) expect(groupOf(l)).toBe(group);
    expect(groupOf("Total")).toBeNull();
    expect(groupOf("White")).toBeNull();
  });
  it("stop the run when one is not known", () => {
    for (const l of ["British", "Asian, Asian British or Asian Welsh: Indian", "toString", ""]) expect(() => groupOf(l)).toThrow(/is not an ethnic group label/);
  });
  it("stop the run when the groups do not add up to the Total row, or a count is missing", () => {
    const health = BLOCKS.find((b) => b.field === "health")!, rows = structuredClone(rm043.E07000117.byEthnic);
    rows[ASIAN]["Good health"]++;
    expect(() => ratesByGroup(health, [rows], "Burnley")).toThrow(/the six groups add up to/);
    delete rows[ASIAN]["Good health"];
    expect(() => ratesByGroup(health, [rows], "Burnley")).toThrow(/has no count for/);
  });
});
