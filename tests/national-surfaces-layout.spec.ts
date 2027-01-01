import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The national surfaces that carry projections, on whichever state the site was built in.
// From the UK release they show both figures and give the reason for a stopped one. To run
// it on a fixture build, set UKD_UK_FIXTURE to the name the site was built with.
const dir = process.env.UKD_UK_FIXTURE ? `.cache/uk-fixtures/${process.env.UKD_UK_FIXTURE}` : "src/data/live";
const uk = JSON.parse(readFileSync(`${dir}/uk-projections.json`, "utf8"));
const areas = Object.values(JSON.parse(readFileSync(`${dir}/ethnic-projections.json`, "utf8")).areas) as Array<{ areaName: string; regionName: string; withheldYears: number[] }>;
const on = uk.status === "published";
const PAGES = ["/", "/national/", "/places/", "/places/regions/london/", "/pressure/", "/compare/", "/your-area/", "/maps/"];

test.describe("national surfaces", () => {
  for (const path of PAGES) {
    test(`${path} passes axe and has no sideways scroll or broken figure`, async ({ page }) => {
      await page.goto(path);
      await disableMotion(page);
      await stabilizePage(page);
      const text = await page.locator("main").innerText();
      expect(text).not.toMatch(/undefined|NaN|(^|[^\w.])-%/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
    });
  }

  test("a council whose 2041 is stopped keeps its row, reads n/a and has its reason", async ({ page }) => {
    const stopped = areas.filter((a) => a.withheldYears.includes(2041));
    test.skip(stopped.length === 0, "no council is stopped by 2041 in this state");
    for (const path of ["/national/", "/places/", "/pressure/", "/places/regions/london/"]) {
      await page.goto(path);
      for (const a of stopped.filter((x) => !path.includes("london") || x.regionName === "London")) {
        await expect(page.locator("main a, main tr", { hasText: a.areaName }).filter({ hasText: "n/a" }).first(), path).toBeAttached();
        await expect(page.locator("main"), path).toContainText(`${a.areaName} has no figure for 2041.`);
      }
    }
  });

  test("the national table is the file's totals, both figures side by side", async ({ page }) => {
    test.skip(!on, "the release switch is off");
    await page.goto("/national/");
    for (const code of ["K04000001", "E92000001", "W92000004"]) {
      const both = uk.totals[code], total = page.locator(`[data-share-total="${code}"]`);
      for (const y of Object.keys(both.published.years)) {
        const row = total.locator(`tr[data-year="${y}"]`);
        for (const role of ["published", "second"]) {
          const g = both[role].years[y].groups;
          await expect(row).toContainText(`${g.white_british.toFixed(1)}%`);
          await expect(row).toContainText(`${(g.white_british + g.white_other).toFixed(1)}%`);
        }
      }
      await expect(total.locator("[data-share-all-white]")).toContainText("All White groups together");
    }
    await expect(page.locator("[data-share-further]")).toHaveCount(uk.furtherTotals ? 1 : 0);
  });
});
