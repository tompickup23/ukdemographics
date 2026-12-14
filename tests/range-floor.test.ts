import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CSV_FLOOR_MARK, FLOOR_NOTE, lowAtFloor, rangeLowCell, rangeText } from "../src/lib/range-floor";
import { placeRows } from "../src/lib/place-downloads";
import { projectionRanges, projectionRangesSource } from "../src/lib/projection-ranges";

// Audit D7: a range cut at the 0% floor printed "0.0% to 22.7%" (Tower Hamlets, White
// British, 2041). The data is unchanged; the wording says "up to" on every surface.
const TOWER_HAMLETS = "E09000030";

describe("ranges cut at the 0% floor", () => {
  it("words a low at the floor as up to the high, and any other range as low to high", () => {
    expect(rangeText(0, 22.71)).toBe("up to 22.7% (low end at the 0% floor)");
    expect(rangeText(9.62, 21.64)).toBe("9.6% to 21.6%");
    expect(rangeLowCell(0)).toBe("0% floor");
    expect(rangeLowCell(0.04)).toBe("0.0%");
    expect(lowAtFloor(0.04)).toBe(false);
  });

  it("is what Tower Hamlets' 2041 White British range holds, so the case is live", () => {
    const b = projectionRanges().areas[TOWER_HAMLETS].years["2041"]!.white_british;
    expect(b.low).toBe(0);
    expect(rangeText(b.low, b.high)).toBe("up to 22.7% (low end at the 0% floor)");
  });

  it("marks the CSV row and explains the mark in the source note", () => {
    const rows = placeRows(TOWER_HAMLETS).filter((r) => r.measure === "projected_ethnic_group_share");
    const wb41 = rows.find((r) => r.period === "2041 projection" && r.category === "White British")!;
    expect(String(wb41.source_locator)).toContain(CSV_FLOOR_MARK);
    const wb31 = rows.find((r) => r.period === "2031 projection" && r.category === "White British")!;
    expect(String(wb31.source_locator)).not.toContain(CSV_FLOOR_MARK);
    for (const r of rows) {
      const low = Number((r as Record<string, unknown>).low);
      expect(String(r.source_locator).includes(CSV_FLOOR_MARK)).toBe(low === 0);
    }
    expect(projectionRangesSource(projectionRanges().meta).note).toContain(CSV_FLOOR_MARK);
  });

  it("is used by the chart for its whisker label, table and note", () => {
    const chart = readFileSync("src/components/ProjectionChart.astro", "utf8");
    expect(chart).toContain("rangeText(b.low, b.high)");
    expect(chart).toContain("rangeLowCell(b.low)");
    expect(chart).toContain("FLOOR_NOTE");
    expect(chart).not.toMatch(/b\.low\.toFixed/);
    expect(FLOOR_NOTE).not.toMatch(/[–—]| - /);
  });
});
