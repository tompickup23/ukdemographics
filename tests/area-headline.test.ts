import { describe, expect, it } from "vitest";
import rawMye from "../src/data/live/population-estimates.json";
import { AREA_TITLE_MAX, areaHeadline, areaTitle, headlineSentence, onsRowFor } from "../src/lib/area-headline";
import { changeCounties, changeRegions } from "../src/lib/change-areas";
import { groupedAreas, groupedHeadline } from "../src/lib/grouped-areas";
import { DASHES } from "../src/lib/map";
import { MYE_LATEST_YEAR } from "../src/lib/population-headline";

const mye = rawMye as unknown as {
  countries: Record<string, { population: number }>;
  counties: Record<string, { population: number }>;
  areas: Record<string, { series: Record<string, number> }>;
};

describe("area headline (regions, Wales, counties, grouped areas)", () => {
  it("uses ONS's own row for Wales and every county council area, and says so", () => {
    const wales = changeRegions().find((g) => g.code === "W92000004")!;
    const h = areaHeadline(wales.code, wales.members, "Wales");
    expect(h.basis).toBe("ons-row");
    expect(h.population).toBe(mye.countries.W92000004.population);
    expect(headlineSentence("Wales", h)).toMatch(/^Wales population: [\d,]+ at mid-\d{4}, ONS's own published figure for Wales \(table MYE4, published \d/);
    for (const c of changeCounties()) {
      const ch = areaHeadline(c.code, c.members, c.name);
      expect(ch.basis, c.name).toBe("ons-row");
      expect(ch.population, c.name).toBe(mye.counties[c.code].population);
    }
  });

  it("uses the councils' sum for English regions and grouped areas, and says so", () => {
    for (const g of changeRegions().filter((r) => r.code.startsWith("E"))) {
      const h = areaHeadline(g.code, g.members, g.name);
      expect(onsRowFor(g.code)).toBeNull();
      expect(h.basis).toBe("sum");
      const sum = g.members.reduce((s, code) => s + mye.areas[code].series[String(MYE_LATEST_YEAR)], 0);
      expect(h.population).toBe(sum);
      expect(headlineSentence(g.name, h)).toContain(`the sum of ONS's estimates for its ${g.members.length} councils`);
    }
    // Metropolitan counties have ONS's own MYE4 row (tests/police-metro-areas.test.ts).
    for (const a of groupedAreas()) {
      const h = groupedHeadline(a);
      expect(h.basis, a.name).toBe(a.kind === "metropolitan-county" ? "ons-row" : "sum");
    }
  });

  it("refuses when ONS's row and the councils' sum disagree", () => {
    const c = changeCounties()[0];
    expect(() => areaHeadline(c.code, c.members.slice(1), c.name)).toThrow(/differs/);
  });

  it("keeps titles to the limit, leading with the name and figure, with no dash", () => {
    for (const g of [...changeRegions(), ...changeCounties()]) {
      const h = areaHeadline(g.code, g.members, g.name);
      const t = areaTitle(g.name, h, ["by council"]);
      expect(t.startsWith(`${g.name} population: ${h.population.toLocaleString("en-GB")} at mid-${h.year}`)).toBe(true);
      expect(t.length, t).toBeLessThanOrEqual(AREA_TITLE_MAX);
      expect(DASHES.test(`${t} ${headlineSentence(g.name, h)}`)).toBe(false);
    }
  });
});
