import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MIGRATION_PAGES,
  MIGRATION_SECTION,
  financialYearMonths,
  julyJuneYearMonths,
  migrationBreadcrumbNode,
  migrationCrumbs,
  spanInterval,
  yearEndingMonths
} from "../src/lib/migration-section";

const pageFiles = readdirSync("src/pages/migration").filter((f) => f.endsWith(".astro"));

describe("migration section", () => {
  it("lists every page under /migration/ once, hub first", () => {
    const listed = MIGRATION_PAGES.map((p) => p.path);
    expect(listed[0]).toBe(MIGRATION_SECTION.href);
    expect(new Set(listed).size).toBe(listed.length);
    const onDisk = ["/migration/", ...pageFiles.map((f) => `/migration/${f.replace(/\.astro$/, "")}/`)];
    expect([...listed].sort()).toEqual(onDisk.sort());
  });

  it("puts the sibling links and the shared breadcrumb on every page", () => {
    for (const f of ["src/pages/migration.astro", ...pageFiles.map((f) => `src/pages/migration/${f}`)]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toMatch(/<MigrationNav current=/);
      expect(src, f).toMatch(/migrationBreadcrumbNode\(/);
      expect(src, f).not.toMatch(/class="ad-crumb"/);
    }
  });

  it("builds the breadcrumb node to match the visible crumbs", () => {
    const hub = migrationBreadcrumbNode("/migration/", "Net migration") as any;
    expect(hub.itemListElement.map((i: any) => i.name)).toEqual(["Home", "Migration"]);
    expect(migrationCrumbs("/migration/", "Net migration")).toEqual([{ label: "Migration" }]);
    const child = migrationBreadcrumbNode("/migration/money-sent-abroad/", "Money sent abroad") as any;
    expect(child.itemListElement.map((i: any) => [i.position, i.name])).toEqual([[1, "Home"], [2, "Migration"], [3, "Money sent abroad"]]);
    expect(child.itemListElement[2].item).toBe("https://ukdemographics.co.uk/migration/money-sent-abroad/");
  });

  it("reads ONS and fiscal year labels as months", () => {
    expect(yearEndingMonths("YE Jun 12")).toEqual({ start: "2011-07", end: "2012-06" });
    expect(yearEndingMonths("YE Jun 26 P")).toEqual({ start: "2025-07", end: "2026-06" });
    expect(yearEndingMonths("YE Dec 22")).toEqual({ start: "2022-01", end: "2022-12" });
    expect(yearEndingMonths("2022")).toBeNull();
    expect(financialYearMonths("1995/96")).toEqual({ start: "1995-04", end: "1996-03" });
    expect(julyJuneYearMonths("1972/73")).toEqual({ start: "1972-07", end: "1973-06" });
    expect(spanInterval([{ start: "1987-01", end: "2025-12" }, { start: "1972-07", end: "2026-06" }])).toBe("1972-07/2026-06");
  });
});
