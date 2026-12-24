/**
 * Home Office nationality names joined to DWP's (src/data/lookups/home-office-dwp-nationality-names.json,
 * read by scripts/lib/nationality_names.py). Until 24 December 2026 nineteen Home Office names in
 * visa-routes.json were joined to 0 National Insurance number registrations, and the United States and
 * Russia to no visas, because the names were spelt differently. The held workbooks are not in CI, so this
 * reads the transform's output: every Home Office name with visas is either joined to a DWP nationality
 * or on the explicit unmatched list.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const lookup = read("src/data/lookups/home-office-dwp-nationality-names.json");
const visa = read("src/data/live/visa-routes.json");
const asylum = read("src/data/live/asylum-bridge.json");
const dwp = new Set<string>(read("src/data/live/nino-uk-by-nationality.json").nationalities.map((n: { nationality: string }) => n.nationality));
const pairs: Record<string, string> = lookup.homeOfficeToDwp;
const unmatched: Record<string, string> = lookup.unmatched;

describe("the hand-held list", () => {
  it("maps each Home Office name to a DWP name that exists, one to one", () => {
    for (const [ho, d] of Object.entries(pairs)) {
      expect(dwp.has(d), `${ho} to ${d}`).toBe(true);
      expect(dwp.has(ho), `${ho} is already a DWP name`).toBe(false);
    }
    const values = Object.values(pairs);
    expect(new Set(values).size).toBe(values.length);
  });

  it("gives a reason for every unmatched name, none of them a DWP name or a mapped one", () => {
    for (const [ho, reason] of Object.entries(unmatched)) {
      expect(reason.length, ho).toBeGreaterThan(10);
      expect(dwp.has(ho), ho).toBe(false);
      expect(ho in pairs, ho).toBe(false);
    }
  });
});

describe("visa-routes.json", () => {
  it("joins every Home Office name with visas to a DWP nationality, or lists it as unmatched", () => {
    for (const b of visa.bridge) {
      expect(dwp.has(b.country), b.country).toBe(true);
      const ho = b.visaCountryNameUsed;
      const joined = ho === b.country ? dwp.has(ho) && !(ho in pairs) : pairs[ho] === b.country;
      expect(joined, `${b.country} read from Home Office ${ho}`).toBe(true);
    }
    for (const u of visa.homeOfficeNationalitiesWithoutDwpMatch) {
      expect(u.homeOfficeName in unmatched, u.homeOfficeName).toBe(true);
      expect(u.reason).toBe(unmatched[u.homeOfficeName]);
    }
    // Every DWP name a pair maps to carries that Home Office name's visas.
    for (const [ho, d] of Object.entries(pairs)) {
      const b = visa.bridge.find((x: { country: string }) => x.country === d);
      if (b && b.visaGrants2025_total_workShareRoutes + b.visaGrants2025_total_visitor > 0) expect(b.visaCountryNameUsed).toBe(ho);
    }
  });

  it("holds one entry per DWP nationality", () => {
    const names = visa.bridge.map((b: { country: string }) => b.country);
    expect(new Set(names).size).toBe(names.length);
  });

  it("no longer gives the United States or Russia 0 visas", () => {
    for (const c of ["United States", "Russia", "Burma", "Czech Republic"]) {
      const b = visa.bridge.find((x: { country: string }) => x.country === c);
      expect(b.visaGrants2025_total_workShareRoutes, c).toBeGreaterThan(0);
    }
  });
});

describe("asylum-bridge.json", () => {
  it("names only DWP nationalities", () => {
    for (const b of asylum.bridge) expect(dwp.has(b.country), b.country).toBe(true);
  });
});
