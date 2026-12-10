import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The money sent abroad page (src/pages/migration/money-sent-abroad.astro), in the mobile
// and desktop projects. No figure is typed here: the values the page should print are read
// from the data file.

const PAGE = "/migration/money-sent-abroad/";
const data = JSON.parse(readFileSync("src/data/live/money-sent-abroad.json", "utf8"));
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("money sent abroad", () => {
  test("is complete with no script: four charts, every table, the sources", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("svg.ms-svg")).toHaveCount(4);
    await expect(page.locator("svg.ms-svg .ms-break")).toHaveCount(1);
    const tables = page.locator(".pf-details table");
    await expect(tables).toHaveCount(4);
    await expect(tables.nth(0).locator("tbody tr")).toHaveCount(data.ons.payments.values.length);
    await expect(tables.nth(1).locator("tbody tr")).toHaveCount(data.pakistan.values.length);
    await expect(tables.nth(3).locator("tbody tr")).toHaveCount(data.pension.values.length);
    const latestOns = data.ons.payments.values[data.ons.payments.values.length - 1];
    await expect(page.locator("#ms-ons ~ .ad-text").first()).toContainText(`£${latestOns.value.toLocaleString("en-GB")} million`);
    await expect(page.locator("#sources")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  test("has no sideways scroll at phone width with every table open", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL });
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
