/**
 * The pages take each council's region, country and county council area from the area
 * registry (src/lib/site.ts, src/lib/change-areas.ts). These tests hold the registry to
 * two sources that do not come from it: the Home Office local route file the site read
 * regions from until December 2026, and the district to county lookup. A council the
 * registry does not hold, or one it files in a different region or county, fails here.
 */
import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { canonicalAreaCode } from "../src/lib/area-codes";
import { changeCounties, changeRegions, REGION_CODES } from "../src/lib/change-areas";
import { countyForDistrict } from "../src/lib/counties";
import { getParentUtla } from "../src/lib/area-hierarchy";
import { countyCodes } from "../src/lib/map/geo";
import { getPublicPlaceAreas, getPublicPlaceRegions, registryCountyOf, registryPlaceOf } from "../src/lib/site";

const readJson = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const projectionCodes = Object.keys(readJson("src/data/live/ethnic-projections.json").areas);
const lookup = readJson("src/data/lookups/district-to-utla.json").districts as Record<string, { countyCode: string; countyName: string }>;
const fromLookup = (code: string) => lookup[code] ?? null;

const homeOffice = new Map<string, { regionName?: string; countryName?: string }>();
for (const a of readJson("src/data/live/local-route-latest.json").areas) {
  homeOffice.set(canonicalAreaCode(a.areaCode), a);
}

describe("pages read the area registry", () => {
  afterEach(() => {
    vi.doUnmock("../src/lib/areas/registry");
    vi.resetModules();
  });

  it("gives a profile to the councils with data and to no others", () => {
    const areas = getPublicPlaceAreas();
    expect(areas.map((a) => a.areaCode)).toEqual(projectionCodes);
    expect(areas).toHaveLength(318);
  });

  it("files every council in the region and country the Home Office file gives", () => {
    const mismatches: string[] = [];
    for (const area of getPublicPlaceAreas()) {
      const ho = homeOffice.get(area.areaCode);
      if (!ho) {
        mismatches.push(`${area.areaCode} ${area.areaName}: not in the Home Office file`);
        continue;
      }
      if (ho.regionName !== area.regionName || ho.countryName !== area.countryName) {
        mismatches.push(`${area.areaCode} ${area.areaName}: Home Office ${ho.regionName}, ${ho.countryName}; registry ${area.regionName}, ${area.countryName}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("files every district in the county council area the lookup gives", () => {
    const mismatches: string[] = [];
    for (const code of new Set([...projectionCodes, ...Object.keys(lookup)])) {
      const old = fromLookup(code);
      for (const [label, fromRegistry] of [
        ["site", registryCountyOf(code)],
        ["counties", countyForDistrict(code)],
        ["upper tier", code.startsWith("E07") ? getParentUtla(code) : old]
      ] as const) {
        if ((old?.countyCode ?? null) !== (fromRegistry?.countyCode ?? null) || (old?.countyName ?? null) !== (fromRegistry?.countyName ?? null)) {
          mismatches.push(`${code} (${label}): lookup ${old?.countyName ?? "none"}; registry ${fromRegistry?.countyName ?? "none"}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("keeps the upper-tier rule: only a non-metropolitan district falls back to its county council", () => {
    for (const code of projectionCodes) {
      const parent = getParentUtla(code);
      if (code.startsWith("E07")) expect(parent?.countyCode, code).toMatch(/^E10/);
      else expect(parent, code).toBeNull();
    }
    // Metropolitan districts and London boroughs sit in a metropolitan county or London
    // area in the registry, which is not a county council area: no fallback.
    expect(getParentUtla("E08000025")).toBeNull();
    expect(getParentUtla("E09000001")).toBeNull();
  });

  it("lists the same county council areas as the lookup", () => {
    const old = [...new Map(Object.values(lookup).map((d) => [d.countyCode, d.countyName]))].map(([code, name]) => ({ code, name }));
    expect(countyCodes()).toEqual(old.sort((a, b) => a.name.localeCompare(b.name)));
  });

  it("has no default region: a code the registry does not hold stops the build", () => {
    expect(() => registryPlaceOf("E99999999")).toThrow(/not a council in the area registry/);
    expect(() => registryCountyOf("E99999999")).toThrow(/not a council in the area registry/);
    expect(getPublicPlaceAreas().some((a) => a.regionName === "Unknown")).toBe(false);
  });

  it("stops when a council with a profile is missing from the registry", async () => {
    vi.resetModules();
    vi.doMock("../src/lib/areas/registry", async (importOriginal) => {
      const real = await importOriginal<typeof import("../src/lib/areas/registry")>();
      return { ...real, getCouncil: (code: string) => (code === "E07000117" ? null : real.getCouncil(code)) };
    });
    const site = await import("../src/lib/site");
    expect(() => site.getPublicPlaceAreas()).toThrow(/E07000117 has a profile but is not a council in the area registry/);
  });

  it("lists the nine English regions and Wales in ONS code order", () => {
    expect(Object.values(REGION_CODES)).toEqual([
      "E12000001", "E12000002", "E12000003", "E12000004", "E12000005",
      "E12000006", "E12000007", "E12000008", "E12000009", "W92000004"
    ]);
    expect(changeRegions().map((r) => r.code)).toEqual(Object.values(REGION_CODES));
  });

  it("places every council in exactly one region group, matching its own region", () => {
    const areas = getPublicPlaceAreas();
    const byCode = new Map(areas.map((a) => [a.areaCode, a]));
    const seen = new Set<string>();
    for (const region of changeRegions()) {
      for (const code of region.members) {
        expect(seen.has(code), code).toBe(false);
        seen.add(code);
        expect(byCode.get(code)?.regionName, code).toBe(region.name);
      }
    }
    expect(seen.size).toBe(areas.length);
  });

  it("keeps region counts as published", () => {
    const counts = Object.fromEntries(getPublicPlaceRegions().map((r) => [r.regionName, r.publicPlaceCount]));
    expect(counts).toEqual({
      "East Midlands": 35, "East of England": 45, London: 33, "North East": 12, "North West": 35,
      "South East": 64, "South West": 27, Wales: 22, "West Midlands": 30, "Yorkshire and The Humber": 15
    });
  });

  it("builds each county council area from the same districts as the county Census file", () => {
    const census = readJson("src/data/live/county-census.json").counties as Record<string, { districts: string[] }>;
    for (const county of changeCounties()) {
      expect([...county.members].sort(), county.name).toEqual([...census[county.code].districts].sort());
    }
  });
});
