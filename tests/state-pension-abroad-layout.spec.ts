import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The State Pension paid abroad page (src/pages/migration/state-pension-paid-abroad.astro),
// in the mobile and desktop projects. No figure is typed here: what the page should print
// is read from the data file.

const PAGE = "/migration/state-pension-paid-abroad/";
const observed = JSON.parse(readFileSync("src/data/live/fiscal-observed-lines.json", "utf8"));
const sp = observed.series.find((s: { id: string }) => s.id === "dwp_state_pension_abroad");
const t1a = sp.values.filter((v: { table: string; row: string }) => v.table === "Table 1a" && v.row === "overseas_and_unknown");
const t2 = sp.values.filter((v: { table: string }) => v.table === "Table 2");
const latest = t1a[t1a.length - 1];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("State Pension paid abroad", () => {
  test("is complete with no script: answer, two charts, both tables, the gap, sources and CSV", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("[data-sp-answer]")).toContainText(`£${latest.value.toLocaleString("en-GB")} million`);
    await expect(page.locator("svg.ms-svg")).toHaveCount(1);
    await expect(page.locator("svg.sp-svg")).toHaveCount(1);
    await expect(page.locator('[data-sp="years"] tbody tr')).toHaveCount(t1a.length);
    await expect(page.locator('[data-sp="countries"] tbody tr')).toHaveCount(t2.length);
    await expect(page.locator("[data-sp-gap]")).toContainText("1998/99");
    await expect(page.locator("#sources")).toBeVisible();
    await expect(page.locator('a[href="/data/state-pension-paid-abroad.csv"]').first()).toBeAttached();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  test("serves the CSV with one row per figure", async ({ request }) => {
    const res = await request.get("/data/state-pension-paid-abroad.csv");
    expect(res.ok()).toBe(true);
    const lines = (await res.text()).trim().split("\n");
    expect(lines.length).toBe(sp.values.length + 1);
  });

  test("has no sideways scroll at phone width with every table open", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE, { waitUntil: "networkidle" });
    for (const summary of await page.locator(".pf-details summary").all()) await summary.click();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      await disableMotion(page);
      for (const summary of await page.locator(".pf-details summary").all()) await summary.click();
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }
});
