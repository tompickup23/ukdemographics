import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { AGGREGATION, ratioOver, sumOver, type ValueOf } from "../src/lib/areas/aggregate";
import {
  ENGLAND,
  ENGLAND_AND_WALES,
  UNITED_KINGDOM,
  WALES,
  getGroup,
  groupsOfType,
  siteMembersOf
} from "../src/lib/areas/registry";

// ONS mid-2025 estimates as this site holds them: 318 councils, and ONS's own rows for
// the 21 county council areas, England, Wales, and England and Wales.
const estimates = JSON.parse(fs.readFileSync("src/data/live/population-estimates.json", "utf8"));
const FILE = "population-estimates";
const population: ValueOf = (code) => estimates.areas[code]?.population;
const band = (key: string): ValueOf => (code) => estimates.areas[code]?.ageBands?.[key];
const component = (key: string): ValueOf => (code) => estimates.areas[code]?.components?.[key];

describe("aggregate: counts added over an area equal ONS's own figure for it", () => {
  it.each(Object.keys(estimates.counties))("county %s", (code) => {
    const published = estimates.counties[code];
    const total = sumOver(code, FILE, population);
    expect(total).toEqual({ ok: true, value: published.population, councils: getGroup(code)!.members.length });
    for (const key of ["births", "deaths"]) {
      const part = sumOver(code, FILE, component(key));
      expect(part.ok && part.value, `${published.name} ${key}`).toBe(published.components[key]);
    }
  });

  it("England, Wales, and England and Wales", () => {
    for (const code of [ENGLAND, WALES, ENGLAND_AND_WALES]) {
      const total = sumOver(code, FILE, population);
      expect(total.ok && total.value, code).toBe(estimates.countries[code].population);
    }
    expect(estimates.countries[ENGLAND_AND_WALES].population).toBe(62009993);
  });

  it("the nine regions add up to England", () => {
    const regions = groupsOfType("region").map((r) => sumOver(r.code, FILE, population));
    const total = regions.reduce((t, r) => t + (r.ok ? r.value : NaN), 0);
    expect(total).toBe(estimates.countries[ENGLAND].population);
  });

  it("the Lancashire ceremonial county and combined authority are the county council area plus two unitaries", () => {
    const county = sumOver("E10000017", FILE, population);
    const ceremonial = sumOver("CER-E10000017", FILE, population);
    const combined = sumOver(groupsOfType("combined-authority").find((g) => g.name === "Lancashire")!.code, FILE, population);
    if (!county.ok || !ceremonial.ok || !combined.ok) throw new Error("expected three totals");
    const unitaries = estimates.areas.E06000008.population + estimates.areas.E06000009.population;
    expect(ceremonial.value).toBe(county.value + unitaries);
    expect(combined.value).toBe(ceremonial.value);
    expect(ceremonial.councils).toBe(14);
  });
});

describe("aggregate: shares are recomputed, medians are not derived", () => {
  it.each(Object.keys(estimates.counties))("the share aged 65 and over in county %s equals ONS's county row", (code) => {
    const published = estimates.counties[code];
    const share = ratioOver(code, { dataset: FILE, valueOf: band("65+") }, { dataset: FILE, valueOf: population });
    expect(share.ok && share.value).toBeCloseTo((published.ageBands["65+"] / published.population) * 100, 10);
  });

  it("an average of council shares is not the area's share", () => {
    const members = siteMembersOf(ENGLAND_AND_WALES);
    const mean = members.reduce((t, c) => t + (estimates.areas[c].ageBands["65+"] / estimates.areas[c].population) * 100, 0) / members.length;
    const share = ratioOver(ENGLAND_AND_WALES, { dataset: FILE, valueOf: band("65+") }, { dataset: FILE, valueOf: population });
    const ew = estimates.countries[ENGLAND_AND_WALES];
    expect(share.ok && share.value).toBeCloseTo((ew.ageBands["65+"] / ew.population) * 100, 10);
    expect(Math.abs(mean - (share.ok ? share.value : NaN))).toBeGreaterThan(0.5);
  });

  it("a median cannot be had from council medians: the rule sends it to the publisher", () => {
    expect(AGGREGATION.median.method).toBe("publisher-or-distribution");
    // In at least one county the mean of the districts' medians, rounded as ONS rounds,
    // is not ONS's county median. That is why no function here derives one.
    const differs = Object.keys(estimates.counties).filter((code) => {
      const members = siteMembersOf(code);
      const mean = members.reduce((t, c) => t + estimates.areas[c].medianAge, 0) / members.length;
      return Math.round(mean * 10) / 10 !== estimates.counties[code].medianAge;
    });
    expect(differs.length).toBeGreaterThan(0);
  });

  it("names a rule for every kind of measure", () => {
    expect(AGGREGATION.count.method).toBe("sum");
    expect(AGGREGATION.share.method).toBe("ratio");
    expect(AGGREGATION.service.method).toBe("provider-area-only");
    expect(AGGREGATION.projection.method).toBe("sum-unless-withheld");
    expect(AGGREGATION.perturbed.method).toBe("publisher-total");
  });
});

describe("aggregate: refusals", () => {
  it("gives no United Kingdom total from an England and Wales file", () => {
    const total = sumOver(UNITED_KINGDOM, FILE, population);
    expect(total.ok).toBe(false);
    if (!total.ok) expect(total.reason).toMatch(/covers England and Wales only/);
  });

  it("gives no total when one council has no figure, and names the council", () => {
    const withheld: ValueOf = (code) => (code === "E07000117" ? null : population(code));
    const total = sumOver("E10000017", FILE, withheld);
    expect(total.ok).toBe(false);
    if (!total.ok) expect(total.reason).toMatch(/no figure for Burnley \(E07000117\)/);
    const missing = sumOver("E10000017", FILE, (code) => (code === "E07000117" ? undefined : population(code)));
    expect(missing.ok).toBe(false);
    const notANumber = sumOver("E10000017", FILE, (code) => (code === "E07000117" ? NaN : population(code)));
    expect(notANumber.ok).toBe(false);
  });

  it("gives no share when either side is refused or the denominator is zero", () => {
    const refused = ratioOver(UNITED_KINGDOM, { dataset: FILE, valueOf: band("65+") }, { dataset: FILE, valueOf: population });
    expect(refused.ok).toBe(false);
    const zero = ratioOver("E10000017", { dataset: FILE, valueOf: band("65+") }, { dataset: FILE, valueOf: () => 0 });
    expect(zero).toEqual({ ok: false, reason: "the denominator is zero" });
  });

  it("reads a council's own figure through the Barnsley and Sheffield codes the site uses", () => {
    const southYorkshire = groupsOfType("metropolitan-county").find((g) => g.name === "South Yorkshire")!;
    expect(southYorkshire.members).toContain("E08000038");
    const total = sumOver(southYorkshire.code, FILE, population);
    const expected = ["E08000016", "E08000017", "E08000018", "E08000019"].reduce((t, c) => t + estimates.areas[c].population, 0);
    expect(total.ok && total.value).toBe(expected);
  });
});
