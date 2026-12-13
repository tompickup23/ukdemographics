import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import fixture from "./fixtures/family-visa-threshold.json";

/**
 * Pins every figure in the family visa finding to the cells it was read from.
 * The workbooks (ONS ASHE 2024 provisional Table 8.7a, Home Office entry
 * clearance datasets year ending June 2026) are held outside git; the fixture
 * holds only the cells used, with cell references and sha256. Placement claims
 * ("between the 40th percentile and the median") are recomputed from the
 * fixture, never interpolated. The dated correction is part of the record and
 * is checked for its own two figures only.
 */

const THRESHOLD = 29000;
const text = fs.readFileSync(
  path.resolve("src/content/findings/family-visa-29k-lockout.md"),
  "utf8",
);
const [, front, body] = text.split(/^---$/m);
const prose = body
  .split("\n")
  .filter((l) => !l.trimStart().startsWith(">"))
  .join("\n")
  .replace(/\*\*/g, "")
  .replace(/\s+/g, " ");
const correction = body
  .split("\n")
  .filter((l) => l.trimStart().startsWith(">"))
  .map((l) => l.replace(/^\s*>\s?/, ""))
  .join(" ")
  .replace(/\*\*/g, "")
  .replace(/\s+/g, " ");

type Cells = Record<string, { cell: string; value: number }>;
const sheets = fixture.ashe.sheets as Record<string, Record<string, Cells>>;
const v = (sheet: string, area: string, key: string) => sheets[sheet][area][key].value;
const gbp = (x: number) => `£${x.toLocaleString("en-GB")}`;
const num = (x: number) => x.toLocaleString("en-GB");
const grants = fixture.visas.grants.by_year as Record<string, number>;
const apps = fixture.visas.applications.by_quarter as Record<string, number>;

describe("family visa finding: ASHE 2024 Table 8.7a", () => {
  it("quotes the UK cells as published", () => {
    for (const [sheet, key] of [
      ["All", "p40"],
      ["All", "median"],
      ["Male", "p30"],
      ["Male", "p40"],
      ["Female", "median"],
      ["Female", "p60"],
    ] as const) {
      expect(prose).toContain(gbp(v(sheet, "United Kingdom", key)));
    }
    expect(v("All", "United Kingdom", "median")).toBe(31602);
    expect(sheets.All["United Kingdom"].median.cell).toBe("D6");
  });

  it("places £29,000 where the prose says, from published percentiles only", () => {
    const uk = (s: string, k: string) => v(s, "United Kingdom", k);
    expect(uk("All", "p40")).toBeLessThan(THRESHOLD);
    expect(uk("All", "median")).toBeGreaterThan(THRESHOLD);
    expect(uk("Male", "p30")).toBeLessThan(THRESHOLD);
    expect(uk("Male", "p40")).toBeGreaterThan(THRESHOLD);
    expect(uk("Female", "median")).toBeLessThan(THRESHOLD);
    expect(uk("Female", "p60")).toBeGreaterThan(THRESHOLD);
    expect(prose).toContain("between four and five in ten jobs paid less");
    expect(prose).toContain("between five and six in ten paid less");
  });

  it("card statistic is the women's median", () => {
    expect(front).toContain(`stat_value: "${gbp(v("Female", "United Kingdom", "median"))}"`);
    expect(front).toContain(`median annual pay was ${gbp(v("Female", "United Kingdom", "median"))}`);
  });

  it("the North East is the only area with an all-jobs median below £29,000", () => {
    const below = Object.entries(sheets.All)
      .filter(([a, c]) => a !== "United Kingdom" && c.median.value < THRESHOLD)
      .map(([a]) => a);
    expect(below).toEqual(["North East"]);
    expect(prose).toContain(gbp(v("All", "North East", "median")));
    expect(prose).toContain(gbp(v("All", "North East", "p60")));
    expect(v("All", "North East", "p60")).toBeGreaterThan(THRESHOLD);
    expect(prose).toContain(`Northern Ireland's median was ${gbp(v("All", "Northern Ireland", "median"))}`);
    expect(prose).toContain(`Wales's ${gbp(v("All", "Wales", "median"))}`);
  });

  it("London and the South East are the areas where £29,000 is below the 40th percentile", () => {
    const low = Object.entries(sheets.All)
      .filter(([a, c]) => a !== "United Kingdom" && c.p40.value > THRESHOLD)
      .map(([a]) => a);
    expect(low).toEqual(["London", "South East"]);
    for (const a of low) expect(v("All", a, "p30")).toBeLessThan(THRESHOLD);
  });

  it("names exactly the areas where the women's 60th percentile is below £29,000", () => {
    const six = Object.entries(sheets.Female)
      .filter(([a, c]) => a !== "United Kingdom" && c.p60.value < THRESHOLD)
      .map(([a]) => a);
    expect(six).toHaveLength(6);
    for (const a of six) {
      expect(prose).toContain(`${a} (${gbp(v("Female", a, "p60"))})`);
      expect(v("Female", a, "p70")).toBeGreaterThan(THRESHOLD);
    }
    expect(prose).toContain(`40th percentile (${gbp(v("Female", "London", "p40"))}) and the median (${gbp(v("Female", "London", "median"))})`);
    expect(v("Female", "London", "p40")).toBeLessThan(THRESHOLD);
  });

  it("full-time median matches the 2024 bulletin figure", () => {
    expect(v("Full-Time", "United Kingdom", "median")).toBe(37430);
    expect(prose).toContain("£37,430");
  });
});

describe("family visa finding: Home Office Vis_D02 and Vis_D01, year ending June 2026", () => {
  it("lists partner grants by year as held", () => {
    for (const y of ["2019", "2022", "2023", "2024", "2025"]) {
      expect(prose).toContain(`${y}: ${num(grants[y])}`);
    }
  });

  it("states the fall as computed", () => {
    const pct = Math.round((100 * (grants["2023"] - grants["2025"])) / grants["2023"]);
    expect(prose).toContain(`${pct}% below 2023`);
    expect(correction).toContain(num(grants["2023"] - grants["2025"]));
    expect(correction).toContain(num(grants["2025"]));
    expect(correction).toContain(num(fixture.visas.march_2026_edition_2025_grants.value));
  });

  it("applications and refusals match the held data", () => {
    expect(prose).toContain(`${num(grants["2023"])} were granted against ${num(fixture.visas.applications.by_year["2023"])} applications`);
    const y2023 = ["2023 Q1", "2023 Q2", "2023 Q3", "2023 Q4"].map((q) => apps[q]);
    expect(prose).toContain(`between ${num(Math.min(...y2023))} and ${num(Math.max(...y2023))}`);
    expect(prose).toContain(num(apps["2024 Q1"]));
    expect(prose).toContain(num(apps["2024 Q3"]));
    const since = Object.entries(apps)
      .filter(([q]) => q > "2024 Q3")
      .map(([, n]) => n);
    expect(Math.max(...since)).toBe(apps["2025 Q2"]);
    expect(prose).toContain(`highest quarter since is ${num(apps["2025 Q2"])}`);
    expect(prose).toContain(`${num(fixture.visas.refusals.by_year["2025"])} in 2025 against ${num(fixture.visas.refusals.by_year["2024"])} in 2024`);
  });
});
