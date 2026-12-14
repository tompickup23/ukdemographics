import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// /national/ charts on the chart text rules (src/lib/national-charts.ts) and the
// findings share card note, which failed axe colour contrast in both schemes (audit of
// 14 December 2026, D4 and D6).
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const nino = JSON.parse(fs.readFileSync("src/data/live/nino-historical.json", "utf8"));
const births = JSON.parse(fs.readFileSync("src/data/live/births-history-national.json", "utf8"));
const FINDING = "/findings/blackburn-minority-wb-2027/";

test("national charts: text 9 px or more as drawn, inside the screen, values as in the files", async ({ page }) => {
  await stabilizePage(page);
  await page.goto("/national/", { waitUntil: "networkidle" });
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll(".nat-chart svg")]
      .filter((svg) => svg.getBoundingClientRect().width > 0)
      .flatMap((svg) => {
        const scale = svg.getBoundingClientRect().width / (svg as SVGSVGElement).viewBox.baseVal.width;
        return [...svg.querySelectorAll("text")].map((t) => parseFloat(getComputedStyle(t).fontSize) * scale);
      })
  );
  expect(sizes.length).toBeGreaterThan(10);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(9);
  expect(await page.locator(".nat-chart svg:visible").count()).toBe(2);
  for (const svg of await page.locator(".nat-chart svg:visible").all()) {
    await expect(svg).toHaveAttribute("role", "img");
    expect((await svg.getAttribute("aria-label"))!.length).toBeGreaterThan(40);
  }
  const tables = page.locator(".nat-chart table");
  await expect(tables).toHaveCount(2);
  const read = async (i: number) => tables.nth(i).locator("tbody tr").evaluateAll((rows) => rows.map((r) => [Number(r.getAttribute("data-year")), Number(r.getAttribute("data-value"))]));
  expect(await read(0)).toEqual(nino.years.map((y: number, i: number) => [y, nino.national.totalByYear[i]]));
  expect(await read(1)).toEqual(births.years.map((y: number, i: number) => [y, births.nonUkBornMotherPct[i]]));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});

for (const path of ["/national/", FINDING]) {
  test(`${path}: passes axe in both schemes`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(path, { waitUntil: "networkidle" });
    await disableMotion(page);
    const found: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const result = await new AxeBuilder({ page }).withTags(TAGS).include("main").analyze();
      for (const v of result.violations) found.push(`${scheme}: ${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    }
    expect(found).toEqual([]);
  });
}
