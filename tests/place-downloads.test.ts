import { describe, expect, it } from "vitest";
import { COLUMNS, SOURCES, placeCodes, placeCsvPath, placeRows, toCsv } from "../src/lib/place-downloads";
import { projectedYears, ukReleaseOn } from "../src/lib/uk-projections";
import { publishableValue } from "../src/lib/projection-plausibility";
import { RANGE_GROUPS } from "../src/lib/projection-ranges";
import { PLACE_COUNT } from "../src/lib/coverage";
import rawMye from "../src/data/live/population-estimates.json";
import rawProjections from "../src/data/live/ethnic-projections.json";

const mye = rawMye as unknown as { areas: Record<string, { series: Record<string, number>; population: number }> };
const model = rawProjections as unknown as { areas: Record<string, { areaName: string; current: { total_population: number; groups_absolute: Record<string, number> } }> };
/** The projected years after the last with a range. */
const CENTRAL_ONLY_YEARS = projectedYears().map(Number).filter((y) => y > 2041);
// "MYE2 - Persons" is ONS's own sheet name, quoted verbatim.
const DASHES = /[\u2013\u2014]| - /;
const unquoteSheet = (s: string) => s.replaceAll("MYE2 - Persons", "");

describe("place CSV downloads", () => {
  it("covers every place, with one file path each", () => {
    expect(placeCodes()).toHaveLength(PLACE_COUNT);
    const paths = new Set(placeCodes().map((c) => placeCsvPath(model.areas[c].areaName)));
    expect(paths.size).toBe(PLACE_COUNT);
  });

  it("names a known source on every row, and carries no projection or score but the ranged one", () => {
    const ids = new Set(SOURCES.map((s) => s.id));
    for (const code of placeCodes()) {
      const rows = placeRows(code);
      expect(rows.length).toBeGreaterThan(20);
      for (const r of rows) {
        if (r.measure === "projected_ethnic_group_share_same_number") continue; // tests/place-downloads-uk.test.ts
        if (r.measure === "projected_ethnic_group_share") {
          // The one projection: 2031 and 2041, each with its range (src/lib/projection-ranges.ts),
          // and the central 2051 and 2061 shares the place page shows, with no range.
          expect(r.source_id).toBe("ukd-projection-ranges");
          expect(["2031 projection", "2041 projection", "2051 projection", "2061 projection"]).toContain(r.period);
          const { low, high } = r as typeof r & { low?: number; high?: number };
          if (r.period === "2051 projection" || r.period === "2061 projection") {
            expect(low).toBeUndefined();
            expect(high).toBeUndefined();
            expect(String(r.source_locator)).toMatch(/;level=none;range=none$/);
            continue;
          }
          expect(Number(low)).toBeLessThanOrEqual(Number(r.value));
          expect(Number(r.value)).toBeLessThanOrEqual(Number(high));
          continue;
        }
        expect(ids.has(String(r.source_id))).toBe(true);
        expect(Number.isFinite(Number(r.value))).toBe(true);
        expect(String(r.measure)).not.toMatch(/project|score|health_demand/i);
      }
    }
  });

  it("re-reads each value from the held source files", () => {
    for (const code of placeCodes()) {
      const rows = placeRows(code);
      for (const [year, v] of Object.entries(mye.areas[code].series)) {
        expect(rows.find((r) => r.measure === "population_estimate" && r.period === `mid-${year}`)?.value).toBe(v);
      }
      const c = model.areas[code].current;
      const groups = rows.filter((r) => r.measure === "census_ethnic_group" && r.period === "Census 2021");
      expect(groups).toHaveLength(6);
      expect(groups.reduce((s, r) => s + Number(r.value), 0)).toBe(c.total_population);
    }
  });

  it("gives the central 2051 and 2061 shares for six groups wherever the place page shows that year, and only there", () => {
    const areas = (rawProjections as unknown as { areas: Record<string, Parameters<typeof publishableValue>[0] & { projections: Record<string, Record<string, number>> }> }).areas;
    const withheld: Record<number, number> = {};
    for (const year of CENTRAL_ONLY_YEARS) {
      withheld[year] = 0;
      for (const code of placeCodes()) {
        const rows = placeRows(code).filter((r) => r.measure === "projected_ethnic_group_share" && r.period === `${year} projection`);
        const shown = publishableValue(areas[code], year, areas[code].projections[String(year)]?.white_british);
        if (shown == null) {
          withheld[year]++;
          expect(rows, `${code} ${year}`).toEqual([]);
          continue;
        }
        expect(rows.map((r) => r.value)).toEqual(RANGE_GROUPS.map((g) => areas[code].projections[String(year)][g]));
        expect(rows.find((r) => r.category === "White British")?.value).toBe(shown);
      }
    }
    // Model v8.1: 2051 is withheld for Barnet, Enfield, Hackney and Haringey; 2061 for
    // those four and Brent, Camden, Dartford, Ealing, Harrow, Hounslow, Islington,
    // Lambeth, Southwark and Swindon.
    if (!ukReleaseOn()) expect(withheld).toEqual({ 2051: 4, 2061: 14 });
  });

  it("writes no dashes and no unquoted commas", () => {
    const all = toCsv(COLUMNS, placeCodes().flatMap(placeRows));
    expect(unquoteSheet(all)).not.toMatch(DASHES);
    const sources = toCsv(Object.keys(SOURCES[0]), SOURCES as unknown as Array<Record<string, string>>);
    expect(unquoteSheet(sources)).not.toMatch(DASHES);
    for (const line of all.trim().split("\n")) {
      const unquoted = line.replace(/"[^"]*"/g, "");
      expect(unquoted.split(",")).toHaveLength(COLUMNS.length);
    }
  });

  it("gives every source a URL, file and SHA-256", () => {
    for (const s of SOURCES) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.file).not.toBe("");
      expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
