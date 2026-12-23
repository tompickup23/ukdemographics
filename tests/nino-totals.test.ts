import fs from "node:fs";
import { describe, expect, it } from "vitest";
import ninoTotals from "../src/data/live/nino-totals.json";
import ninoHistorical from "../src/data/live/nino-historical.json";
import ninoDashboard from "../src/data/live/nino-dashboard.json";
import ninoDemographic from "../src/data/live/nino-demographic-profile.json";
import { DWP_NINO_BULLETIN, DWP_NINO_BULLETIN_DECEMBER, NINO_LATEST_PERIOD, NINO_LATEST_YEAR, siteUkNinoPeriodTotal, siteUkNinoTotal } from "../src/lib/nino-caveat";

/**
 * NINo registration totals, one Stat-Xplore cell each (src/data/live/nino-totals.json,
 * scripts/transform/transform_nino_totals.py, retrieved 23 December 2026). Until then
 * every total was a sum of perturbed nationality cells and fell short of DWP's own.
 *
 * Check 1: the UK cells against DWP's own figures.
 * Check 2: councils, Abroad and Unknown add up to the UK cell in every period.
 */

const t = ninoTotals as any;
const i = (y: number) => t.years.indexOf(y);

/** DWP rounds its bulletin figures to two significant figures (610,000; 1.1 million). */
const twoSigFig = (n: number) => {
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
};

/**
 * DWP, National Insurance number registrations to adult overseas nationals entering the
 * UK, data to December 2022, published 23 February 2023
 * (nino-registrations-adult-overseas-nationals-december-2022.ods, sha256 e2a4f976...),
 * sheet 1, Table 1, column TOTAL: the four quarters of each year summed (rows 8 to 91 of
 * the sheet, "Jan-02 to Mar-02" to "Oct-22 to Dec-22"). Unrounded, so the check is
 * tight; DWP revises the series a little between releases, hence the tolerance.
 */
const DWP_TABLE1_DEC2022: Record<number, number> = {
  2002: 311291, 2003: 362149, 2004: 412737, 2005: 618693, 2006: 632941, 2007: 797089,
  2008: 669653, 2009: 613240, 2010: 667484, 2011: 671218, 2012: 518953, 2013: 617239,
  2014: 767764, 2015: 828203, 2016: 824780, 2017: 682609, 2018: 632669, 2019: 766131,
  2020: 322197, 2021: 602282, 2022: 1055281,
};
const TABLE1_TOLERANCE = 10;

/** Rounded totals from the December 2023 and December 2024 bulletins, section 1. */
const DWP_ROUNDED_EARLIER: Record<number, number> = { 2023: 1_100_000 };

describe("check 1: the UK totals are DWP's", () => {
  it("2025 and 2024 round to the December 2025 bulletin's 610,000 and 680,000", () => {
    for (const [year, dwp] of Object.entries(DWP_NINO_BULLETIN_DECEMBER.ukTotals)) {
      const site = siteUkNinoTotal(Number(year))!;
      expect(twoSigFig(site), year).toBe(dwp);
    }
    expect(siteUkNinoTotal(2025)).toBe(606228);
    expect(siteUkNinoTotal(2024)).toBe(677476);
    expect(DWP_NINO_BULLETIN_DECEMBER.ukTotals).toEqual({ "2025": 610000, "2024": 680000 });
  });

  it("the years ending March 2026 and 2025 round to the March 2026 bulletin's 560,000 and 640,000", () => {
    for (const [key, dwp] of Object.entries(DWP_NINO_BULLETIN.ukTotals)) {
      expect(twoSigFig(siteUkNinoPeriodTotal(key)!), key).toBe(dwp);
    }
    expect(siteUkNinoPeriodTotal("2026-03")).toBe(561508);
    expect(NINO_LATEST_PERIOD).toEqual({ key: "2026-03", label: "year ending March 2026", quarters: expect.any(Array) });
  });

  it("2023 rounds to the December 2023 bulletin's 1.1 million", () => {
    for (const [year, dwp] of Object.entries(DWP_ROUNDED_EARLIER)) {
      expect(twoSigFig(siteUkNinoTotal(Number(year))!), year).toBe(dwp);
    }
  });

  it("every year from 2002 to 2022 is within 10 of DWP's unrounded Table 1", () => {
    for (const [year, dwp] of Object.entries(DWP_TABLE1_DEC2022)) {
      const site = siteUkNinoTotal(Number(year))!;
      expect(Math.abs(site - dwp), `${year}: site ${site}, DWP ${dwp}`).toBeLessThanOrEqual(TABLE1_TOLERANCE);
    }
  });

  it("covers every calendar year from 2002 to the latest whole one", () => {
    expect(t.years[0]).toBe(2002);
    expect(NINO_LATEST_YEAR).toBe(2025);
    expect(t.years).toEqual(Array.from({ length: NINO_LATEST_YEAR - 2001 }, (_, k) => 2002 + k));
    for (const y of t.years) expect(y in DWP_TABLE1_DEC2022 || y in DWP_ROUNDED_EARLIER || String(y) in DWP_NINO_BULLETIN_DECEMBER.ukTotals, `${y} is checked`).toBe(true);
  });
});

describe("check 2: councils add up to the UK less abroad and unknown", () => {
  const councils = Object.values(t.areas) as Array<{ totalByYear: number[]; yearEnding: Record<string, number> }>;
  const tolerance: number = t.checks.rowSumTolerance;

  it("holds every council in the UK, and Abroad and Unknown apart", () => {
    expect(councils).toHaveLength(361);
    expect(Object.keys(t.areas).every((c) => /^[ENSW]\d{8}$/.test(c))).toBe(true);
    expect(t.abroad.label).toBe("Abroad");
    expect(t.unknown.label).toBe("Unknown");
    expect(tolerance).toBe(100);
  });

  it("each calendar year: councils + abroad + unknown is the UK cell within DWP's random error", () => {
    for (const y of t.years) {
      const k = i(y);
      const sum = councils.reduce((s, a) => s + a.totalByYear[k], 0) + t.abroad.totalByYear[k] + t.unknown.totalByYear[k];
      expect(Math.abs(sum - t.uk.totalByYear[k]), String(y)).toBeLessThanOrEqual(tolerance);
    }
  });

  it("each year ending March: the same", () => {
    for (const { key } of t.yearEnding) {
      const sum = councils.reduce((s, a) => s + a.yearEnding[key], 0) + t.abroad.yearEnding[key] + t.unknown.yearEnding[key];
      expect(Math.abs(sum - t.uk.yearEnding[key]), key).toBeLessThanOrEqual(tolerance);
    }
  });

  it("the recorded checks are the ones the data gives", () => {
    for (const c of t.checks.periods) {
      const byYear = typeof c.period === "number";
      const uk = byYear ? t.uk.totalByYear[i(c.period)] : t.uk.yearEnding[c.period];
      const sum = councils.reduce((s, a) => s + (byYear ? a.totalByYear[i(c.period)] : a.yearEnding[c.period]), 0);
      expect(c.uk).toBe(uk);
      expect(c.councils).toBe(sum);
      expect(c.councils + c.abroad + c.unknown - c.uk).toBe(c.rowsLessUk);
    }
  });
});

describe("every NINo total on the site is the one-cell total", () => {
  const nh = ninoHistorical as any;
  const dash = (ninoDashboard as any).areas as Record<string, { totalRollingYear: number; byNationality: Array<{ count: number; sharePct: number }> }>;
  const demog = ninoDemographic as any;
  const latest = NINO_LATEST_PERIOD.key;

  it("nino-historical.json: every council and the UK, every year", () => {
    expect(nh.years).toEqual(t.years);
    expect(nh.national.totalByYear).toEqual(t.uk.totalByYear);
    for (const [code, a] of Object.entries(t.areas) as any) expect(nh.areas[code].totalByYear, code).toEqual(a.totalByYear);
    expect(nh.areas.XXZZZZZZZ.totalByYear).toEqual(t.abroad.totalByYear);
    expect(nh.areas.ZZXXXXXXX.totalByYear).toEqual(t.unknown.totalByYear);
    for (const a of Object.values(nh.areas) as any[]) {
      const vals = a.totalByYear.filter((v: number | null) => v != null);
      expect(a.cumulativeFlow_2002_2025).toBe(vals.reduce((s: number, v: number) => s + v, 0));
    }
  });

  it("nino-dashboard.json and nino-demographic-profile.json: the newest year ending March, one total each", () => {
    expect((ninoDashboard as any).period).toBe(NINO_LATEST_PERIOD.label);
    expect(demog.period).toBe(NINO_LATEST_PERIOD.label);
    for (const [code, a] of Object.entries(dash)) {
      expect(a.totalRollingYear, code).toBe(t.areas[code].yearEnding[latest]);
      // Isles of Scilly has a total but no age and sex cell above zero, so no profile.
      if (demog.areas[code]) expect(demog.areas[code].rollingYearTotal, code).toBe(a.totalRollingYear);
      else expect(code).toBe("E06000053");
    }
    for (const [code, a] of Object.entries(demog.areas) as any) {
      const want = t.areas[code]?.yearEnding[latest] ?? (code === "XXZZZZZZZ" ? t.abroad : t.unknown).yearEnding[latest];
      expect(a.rollingYearTotal, code).toBe(want);
    }
    expect(demog.national.rollingYearTotal).toBe(t.uk.yearEnding[latest]);
  });

  it("each nationality share is a count over the total, not over the sum of counts", () => {
    for (const [code, a] of Object.entries(dash)) {
      for (const n of a.byNationality) expect(Math.abs(n.sharePct - (n.count / a.totalRollingYear) * 100), code).toBeLessThanOrEqual(0.05 + 1e-9);
    }
    const k = i(2025);
    for (const n of nh.national.topNationalitiesByYear["2025"]) {
      expect(Math.abs(n.sharePct - (n.count / t.uk.totalByYear[k]) * 100)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });

  it("the sample councils in the PR body read as stated", () => {
    const k = i(2025);
    const sample = { E07000117: 610, E07000124: 69, E08000025: 20398, E09000030: 10933, W06000015: 4629 };
    for (const [code, v] of Object.entries(sample)) expect(t.areas[code].totalByYear[k], code).toBe(v);
  });

  it("records the extract it was built from", () => {
    expect(t.source.retrieved).toBe("2026-12-23");
    expect(t.source.edition).toBe("to March 2026");
    for (const f of t.source.files) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    const manifest = JSON.parse(fs.readFileSync("data/raw/manifests/dwp_nino_totals.json", "utf8"));
    for (const f of t.source.files) {
      const name = f.file.split("/").pop();
      expect(manifest.attempts.some((a: any) => a.file_name === name && a.blob_sha256 === f.sha256), name).toBe(true);
    }
  });
});
