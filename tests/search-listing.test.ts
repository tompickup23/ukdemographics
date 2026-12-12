import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";
import cobChange from "../src/data/live/country-of-birth-change-2011-2021.json";
import {
  buildConstituencyDescription,
  buildPlaceDirectAnswer,
  buildPlaceListing,
  PLACE_DESCRIPTION_MAX,
  buildRegionListing,
  censusYear,
  listingHorizon,
  modelProvenance,
  profileUpdatedDate,
  type PlaceCoverage,
} from "../src/lib/search-listing";
import { plausibleThrough } from "../src/lib/projection-plausibility";
import { latestEstimateNote, MYE_LATEST_YEAR, placeEstimate } from "../src/lib/population-headline";
import { seriesDates } from "../src/lib/section-dates";
import rawMye from "../src/data/live/population-estimates.json";

const areas = (rawProjections as any).areas as Record<string, any>;
const cob = (cobChange as any).areas as Record<string, any>;

// House style: no dashes as punctuation and none of the stock phrases that mark
// generated copy.
const BANNED = [/—/, /–/, / - /, /&mdash;|&ndash;/, /\bdelve\b/i, /\bcomprehensive\b/i, /\brobust\b/i,
  /\bseamless/i, /\bunlock/i, /\bvibrant\b/i, /\btapestry\b/i, /\blandscape\b/i, /\bcrucial\b/i, /\bn\/a\b/];

function expectHouseStyle(text: string) {
  for (const re of BANNED) expect(text, `${re} in: ${text}`).not.toMatch(re);
}

/** Every formatted number the data supports for this area. */
function allowedNumbers(code: string): Set<string> {
  const a = areas[code];
  const allowed = new Set<string>();
  const add = (n: number | null | undefined, dp?: number) => {
    if (n == null) return;
    allowed.add(dp == null ? String(n) : Math.abs(n).toFixed(dp));
    allowed.add(Math.abs(n).toLocaleString("en-GB"));
  };
  add(a.current.total_population);
  add(a.current.year);
  add(a.baseline?.year);
  for (const v of Object.values(a.current.census_groups ?? {})) add(v as number, 1);
  for (const [y, g] of Object.entries(a.projections ?? {})) {
    add(Number(y));
    for (const v of Object.values(g as Record<string, number>)) add(v, 1);
  }
  const c = cob[code];
  if (c) { add(c.population2011); add(c.populationChangePct, 1); }
  const prov = modelProvenance();
  for (const y of prov.censuses) add(y);
  if (prov.envelopeBase) add(prov.envelopeBase);
  if (prov.version) allowed.add(prov.version);
  return allowed;
}

function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,$/, ""));
}

describe("direct-answer paragraph", () => {
  const codes = Object.keys(areas);

  it("exists for every place and runs 60 to 90 words", () => {
    for (const code of codes) {
      const text = buildPlaceDirectAnswer(code);
      expect(text, code).toBeTruthy();
      const words = text!.split(/\s+/).length;
      expect(words, `${areas[code].areaName}: ${words} words`).toBeGreaterThanOrEqual(60);
      expect(words, `${areas[code].areaName}: ${words} words`).toBeLessThanOrEqual(90);
      expectHouseStyle(text!);
    }
  });

  it("uses no number the data files do not hold", () => {
    for (const code of codes) {
      const allowed = allowedNumbers(code);
      for (const n of numbersIn(buildPlaceDirectAnswer(code)!)) {
        expect(allowed.has(n), `${areas[code].areaName}: ${n} is not in the data`).toBe(true);
      }
    }
  });

  it("never quotes a projected year the plausibility guard withholds", () => {
    for (const code of codes) {
      const through = plausibleThrough(areas[code]);
      const years = numbersIn(buildPlaceDirectAnswer(code)!).map(Number).filter((n) => n >= 2031 && n <= 2061);
      for (const y of years) {
        // A withheld year may only appear in the sentence saying it is withheld.
        if (through == null || y > through) throw new Error(`${areas[code].areaName}: quotes ${y}, horizon ${through}`);
      }
    }
  });
});

describe("place listing led by the ONS mid-year estimate (R357, December 2026)", () => {
  const mye = (rawMye as any).areas as Record<string, any>;
  const withEstimate = (code: string): PlaceCoverage => {
    const e = placeEstimate(code)!;
    return {
      areaName: areas[code].areaName,
      censusYear: censusYear(),
      projectionTo: listingHorizon(code),
      hasReligion: true,
      hasCountryOfBirth: true,
      arrivalsSince: 2002,
      hasHousing: true,
      hasSchools: true,
      hasServices: true,
      estimate: { year: e.year, population: e.population, baseYear: e.baseYear, changePct: e.changePct, medianAge: e.medianAge },
    };
  };
  const updated = profileUpdatedDate();
  const groupNames = /White|Asian|Black|Mixed|British/;
  const codes = Object.keys(areas);

  it("every place has an estimate, read straight from population-estimates.json", () => {
    for (const code of codes) {
      const e = placeEstimate(code);
      expect(e, areas[code].areaName).not.toBeNull();
      expect(e!.population).toBe(mye[code].series[String(MYE_LATEST_YEAR)]);
      expect(e!.population).toBe(mye[code].population);
      expect(e!.medianAge).toBe(mye[code].medianAge ?? null);
    }
  });

  it("leads the title with the name and \"population\", and the year beside the figure is the estimate's own", () => {
    for (const code of codes) {
      const c = withEstimate(code);
      const l = buildPlaceListing(c, updated);
      expect(l.title.startsWith(`${c.areaName} population: ${c.estimate!.population.toLocaleString("en-GB")} at mid-${MYE_LATEST_YEAR}`), l.title).toBe(true);
      const years = numbersIn(l.title.replace(c.areaName, "")).filter((n) => /^(19|20)\d\d$/.test(n));
      expect(years, l.title).toEqual([String(MYE_LATEST_YEAR)]);
      expect(l.description.startsWith(`${c.areaName} had ${c.estimate!.population.toLocaleString("en-GB")} residents at mid-${MYE_LATEST_YEAR}`), l.description).toBe(true);
    }
  });

  it("quotes only the estimate, its change since mid-2011, the median age and years, and names no group", () => {
    for (const code of codes) {
      const c = withEstimate(code);
      const e = c.estimate!;
      const allowed = new Set([e.population.toLocaleString("en-GB"), Math.abs(e.changePct).toFixed(1)]);
      if (e.medianAge != null) allowed.add(e.medianAge.toFixed(1));
      const l = buildPlaceListing(c, updated);
      for (const text of [l.title, l.description, l.summary]) {
        const stripped = text.replace(c.areaName, "");
        expect(stripped).not.toMatch(groupNames);
        for (const n of numbersIn(stripped)) {
          expect(allowed.has(n) || /^(19|20)\d\d$/.test(n), `${n} in: ${text}`).toBe(true);
        }
        // The one percentage is the change in the estimate, never a share of the population.
        for (const m of stripped.matchAll(/([\d.]+)%/g)) expect(m[1], text).toBe(Math.abs(e.changePct).toFixed(1));
        expectHouseStyle(text);
      }
      expect(l.description).toMatch(new RegExp(`(up|down) ${Math.abs(e.changePct).toFixed(1)}% since mid-${e.baseYear}`));
      if (e.medianAge != null) expect(l.description).toContain(`median age ${e.medianAge.toFixed(1)}`);
    }
  });

  it("keeps every description to about one search result line, figures intact (R622)", () => {
    for (const code of codes) {
      const c = withEstimate(code);
      const e = c.estimate!;
      const d = buildPlaceListing(c, updated).description;
      expect(d.length, d).toBeLessThanOrEqual(PLACE_DESCRIPTION_MAX);
      expect(d).toContain(`${e.population.toLocaleString("en-GB")} residents at mid-${e.year}`);
      expect(d).toContain(`${Math.abs(e.changePct).toFixed(1)}% since mid-${e.baseYear}`);
      if (e.medianAge != null) expect(d).toContain(`median age ${e.medianAge.toFixed(1)}`);
      expect(d).toContain(`${censusYear()} Census`);
      expect(d).toContain("ethnicity");
    }
  });

  it("puts the estimate before the Census topics", () => {
    for (const code of codes) {
      const d = buildPlaceListing(withEstimate(code), updated).description;
      const census = d.indexOf(`${censusYear()} Census`);
      expect(census, d).toBeGreaterThan(d.indexOf(`mid-${MYE_LATEST_YEAR}`));
      expect(d.indexOf("ethnicity"), d).toBeGreaterThan(census);
    }
  });

  it("no title is longer than the arm B title it replaces", () => {
    // No listing test bounded title length before this change; this pins the new titles at
    // or under the old ones, place by place, so the change cannot lengthen any listing.
    for (const code of codes) {
      const c = withEstimate(code);
      const before = buildPlaceListing({ ...c, estimate: null }, updated).title;
      const after = buildPlaceListing(c, updated).title;
      expect(after.length, `${after} (${after.length}) against ${before} (${before.length})`).toBeLessThanOrEqual(before.length);
    }
  });

  it("the line under the figures says the held year is the latest and quotes the publisher's next date", () => {
    const note = latestEstimateNote();
    const s = seriesDates("ons-mye");
    expect(note).toBe(`Mid-${MYE_LATEST_YEAR} is the latest official estimate. Next update likely ${s.next!.stated}, as stated by ONS (read ${new Date(s.next!.accessed + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}).`);
    expect(s.next!.quote).toBe((rawMye as any).source.nextPublication);
    expectHouseStyle(note);
  });
});

describe("place listing without an estimate (arm B format, rolled out November 2026)", () => {
  const coverage = (code: string): PlaceCoverage => ({
    areaName: areas[code].areaName,
    censusYear: censusYear(),
    projectionTo: listingHorizon(code),
    hasReligion: true,
    hasCountryOfBirth: true,
    arrivalsSince: 2002,
    hasHousing: true,
    hasSchools: true,
    hasServices: true,
  });
  const updated = profileUpdatedDate();
  const groupNames = /White|Asian|Black|Mixed|British/;

  it("names no group and quotes no figure other than a year, on every place", () => {
    for (const code of Object.keys(areas)) {
      const l = buildPlaceListing(coverage(code), updated);
      for (const text of [l.title, l.description, l.summary]) {
        const stripped = text.replace(areas[code].areaName, "");
        expect(stripped).not.toMatch(groupNames);
        expect(stripped).not.toMatch(/%/);
        for (const n of numbersIn(stripped)) expect(n, text).toMatch(/^(19|20)\d\d$/);
        expectHouseStyle(text);
      }
    }
  });

  it("takes its year from the data and says the population is the Census count", () => {
    const l = buildPlaceListing(coverage("E08000025"), updated);
    expect(l.title).toContain(` ${updated!.slice(0, 4)}:`);
    expect(l.description).toContain(`as counted at the ${censusYear()} Census`);
    expect(l.summary).toMatch(/^Updated /);
  });

  it("drops the year rather than inventing one when the data has no revision date", () => {
    const l = buildPlaceListing(coverage("E08000025"), null);
    expect(l.title).not.toMatch(/\d{4}:/);
    expect(l.description).not.toMatch(/updated/i);
    expectHouseStyle(l.title);
  });
});

describe("region and constituency copy", () => {
  it("region listing names no group and no figure other than a year", () => {
    const l = buildRegionListing("North West", 2051);
    for (const text of [l.title, l.description, l.summary]) {
      expect(text).not.toMatch(/White|Asian|Black|%/);
      for (const n of numbersIn(text)) expect(n).toMatch(/^(19|20)\d\d$/);
      expectHouseStyle(text);
    }
  });

  it("constituency description says what is on the page", () => {
    const d = buildConstituencyDescription("Burnley", { mp: true, pip: true, demographics: true, localAuthorities: true });
    expect(d).toMatch(/sitting MP/);
    expect(d).toMatch(/general election result/);
    expectHouseStyle(d);
  });
});
