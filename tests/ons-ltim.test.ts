import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ltim from "../src/data/live/ons-ltim.json";

/**
 * ons-ltim.json is built by scripts/transform/transform_ons_ltim.py from an ONS
 * workbook that is not in git, so these checks cannot re-read the source. They check
 * that the file agrees with itself: the tables in the workbook overlap, and a table
 * read from the wrong sheet or the wrong columns breaks one of the overlaps.
 *
 * No release figure is typed here. From May to December 2026 the page showed Table 4a
 * (EU+ visa holders) under a non-EU+ heading; the reason check below is the one that
 * would have caught it.
 */
const data = ltim as any;
const series = data.time_series_by_nationality;
const stem = (period: string) => period.replace(/(\s+[PR])+$/, "");
const GROUPS = ["british", "eu_plus", "non_eu_plus"] as const;
const FLOWS = ["immigration", "emigration", "net_migration"] as const;

function value(group: string, period: string, flow: string): number {
  const hits = series[group].filter((r: any) => stem(r.period) === stem(period) && r.flow === flow);
  expect(hits, `${group} ${flow} ${period}`).toHaveLength(1);
  return hits[0].value;
}

const periods: string[] = Array.from(
  new Set(series.all.filter((r: any) => r.flow === "net_migration").map((r: any) => r.period)),
) as string[];

describe("ONS long-term international migration file", () => {
  it("has a headline that is the last period of the series", () => {
    const latest = data.headline.latest;
    expect(stem(periods[periods.length - 1])).toBe(latest.label);
    expect(latest.net_migration_all).toBe(value("all", latest.label, "net_migration"));
    expect(latest.immigration_all).toBe(value("all", latest.label, "immigration"));
    expect(latest.emigration_all).toBe(value("all", latest.label, "emigration"));
    for (const g of GROUPS) for (const f of FLOWS) expect(latest[g][f]).toBe(value(g, latest.label, f));
  });

  it("compares the headline with the same period one year earlier", () => {
    const [, month, yy] = data.headline.latest.label.split(" ");
    expect(data.headline.year_earlier.label).toBe(`YE ${month} ${String(Number(yy) - 1).padStart(2, "0")}`);
  });

  it("takes its peak from the highest net migration figure in the series", () => {
    const highest = Math.max(...periods.map((p) => value("all", p, "net_migration")));
    expect(data.headline.peak.net_migration_all).toBe(highest);
  });

  // ONS rounds each figure to the nearest thousand after calculating on unrounded
  // numbers (cover sheet, "Rounding"), so the rounded parts can miss by a thousand each.
  it("has net migration equal to immigration minus emigration, within rounding", () => {
    for (const p of periods) {
      for (const g of ["all", ...GROUPS]) {
        const gap = value(g, p, "immigration") - value(g, p, "emigration") - value(g, p, "net_migration");
        expect(Math.abs(gap), `${g} ${p}`).toBeLessThanOrEqual(1000);
      }
    }
  });

  it("has the three nationality groups adding to the total, within rounding", () => {
    for (const p of periods) {
      for (const f of FLOWS) {
        const parts = GROUPS.reduce((sum, g) => sum + value(g, p, f), 0);
        expect(Math.abs(parts - value("all", p, f)), `${f} ${p}`).toBeLessThanOrEqual(2000);
      }
    }
  });

  it("has intervals that match Table 1 and contain their own estimate", () => {
    expect(data.uncertainty.level_percent).toBeGreaterThan(0);
    expect(data.uncertainty.level_percent).toBeLessThan(100);
    expect(data.uncertainty_intervals.length).toBeGreaterThan(0);
    for (const r of data.uncertainty_intervals) {
      expect(r.estimate, `${r.flow} ${r.period}`).toBe(value("all", r.period, r.flow));
      for (const band of [r, ...GROUPS.map((g) => r[g])]) {
        expect(band.lower, `${r.flow} ${r.period}`).toBeLessThanOrEqual(band.estimate);
        expect(band.upper, `${r.flow} ${r.period}`).toBeGreaterThanOrEqual(band.estimate);
      }
    }
    const latest = data.headline.latest;
    expect(latest.uncertainty.net_migration.estimate).toBe(latest.net_migration_all);
  });

  it("reads the reason table for non-EU+ nationals, not another group", () => {
    const rows = data.non_eu_plus_by_reason.filter((r: any) => r.flow === "immigration");
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.all_reasons, r.period).toBe(value("non_eu_plus", r.period, "immigration"));
    }
  });

  it("has a completed or revised row in the revisions table that matches the series", () => {
    const latestPublication = data.revisions[data.revisions.length - 1].publication;
    const current = data.revisions.filter(
      (r: any) => r.publication === latestPublication && !/^Revision/.test(r.estimate_stage) && r.net_migration_all !== null,
    );
    expect(current.length).toBeGreaterThan(0);
    for (const r of current) {
      expect(r.net_migration_all, r.period).toBe(value("all", r.period, "net_migration"));
    }
  });

  it("dates the release before the next one and carries notes for it", () => {
    expect(data.lastUpdated).toBe(data.release_date);
    expect(data.next_release > data.release_date).toBe(true);
    expect(data.release_notes.length).toBeGreaterThan(0);
    expect(data.source_url).toContain("ons.gov.uk");
    expect(data.source).toContain(data.source_title);
  });
});

describe("pages that quote the ONS migration release", () => {
  // The bulletin link, the period and the release date come from the file. A typed
  // edition goes stale at the next release, which is how /migration/ came to show the
  // May figures for five days after the November ones were out.
  it("do not type a bulletin edition", () => {
    const dir = path.join(__dirname, "..", "src", "pages");
    for (const name of ["migration.astro", "methodology.astro", "sources.astro"]) {
      const text = fs.readFileSync(path.join(dir, name), "utf8");
      expect(text, name).not.toMatch(/longterminternationalmigrationprovisional\/yearending/);
    }
  });
});
