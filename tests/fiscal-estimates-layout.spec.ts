import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// /migration/fiscal-estimates/ (src/pages/migration/fiscal-estimates.astro). Runs in the
// mobile and desktop projects. No figure is typed here: values come from the data file.

const PAGE = "/migration/fiscal-estimates/";
const data = JSON.parse(readFileSync("src/data/live/fiscal-estimates-history.json", "utf8"));
const gbpM = (v: number) => (v === 0 ? "£0m" : `${v < 0 ? "minus" : "plus"} £${Math.abs(v).toLocaleString("en-GB")}m`);
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("fiscal estimates history", () => {
  test("is complete with no script: every chart, every register row, every table", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("svg.fh-svg")).toHaveCount(5);
    await expect(page.locator("[data-fh-dot]")).toHaveCount(data.register.length);
    await expect(page.locator('[data-fh="register"] tbody tr')).toHaveCount(data.register.length);
    for (const r of data.register) {
      const row = page.locator(`[data-fh-row="${r.id}"]`);
      await expect(row.locator('[data-fh="imm"]')).toHaveText(new RegExp(`^${gbpM(r.value_m).replace(/[£.]/g, "\\$&")}`));
    }
    await expect(page.locator("[data-fh-span]")).toHaveCount(data.spans.length);
    await expect(page.locator('[data-fh="obr"] tbody tr')).toHaveCount(data.obr.length);
    await expect(page.locator('[data-fh="hmrc"] tbody tr')).toHaveCount(data.hmrc.length / 2);
    await expect(page.locator('[data-fh="hmrc"] tr.fh-break')).toHaveCount(1);
    await expect(page.locator('[data-fh="asylum"] tbody tr')).toHaveCount(data.asylum.length);
    await expect(page.locator("[data-fh-ref]")).toHaveCount(Object.keys(data.sources).length);
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  test("has no sideways scroll at phone width with every details open", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE, { waitUntil: "networkidle" });
    for (const summary of await page.locator(".ad-details summary, .pf-details summary").all()) await summary.click();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`passes axe in ${scheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }
});
