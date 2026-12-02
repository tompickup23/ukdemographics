import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The arrivals and departures page (src/pages/migration/arrivals-and-departures.astro).
// Runs in the mobile and desktop projects. No figure is typed here: each value the page
// should print is read from the data file and compared with the built page.

const PAGE = "/migration/arrivals-and-departures/";
const flows = JSON.parse(readFileSync("src/data/live/migration-flows.json", "utf8"));
const GROUPS = ["british", "eu_plus_visa", "eu_settled", "non_eu_plus"];
const periods: string[] = Array.from(new Set(flows.by_age_sex.british.map((r: any) => r.period)));
const latest = periods[periods.length - 1];
const n = (v: number | null) => (v === null ? "Not available" : v.toLocaleString("en-GB"));
const cell = (group: string, period: string, flow: string, sex: string, band: string) =>
  flows.by_age_sex[group].find((r: any) => r.period === period && r.flow === flow && r.sex === sex)?.ages?.[band] ?? null;
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("arrivals and departures", () => {
  test("is complete with no script: latest period, four charts, every table, no control", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    const root = page.locator("[data-flow-pyramids]");
    await expect(root.locator(".fp-controls")).toBeHidden();
    await expect(root.locator("svg.fp-svg")).toHaveCount(GROUPS.length);
    await expect(root.locator("svg.fp-svg [data-fp-bar]")).toHaveCount(GROUPS.length * 7 * 4);
    for (const g of GROUPS) {
      const row = page.locator(`[data-ad="headline"] tr[data-group="${g}"]`);
      await expect(row.locator('[data-ad="arrivals"]')).toHaveText(n(cell(g, latest, "immigration", "all", "all")));
      await expect(row.locator('[data-ad="departures"]')).toHaveText(n(cell(g, latest, "emigration", "all", "all")));
      await expect(row.locator('[data-ad="net"]')).toHaveText(n(cell(g, latest, "net_migration", "all", "all")));
      const panel = root.locator(`[data-fp-group="${g}"]`);
      await expect(panel.locator('[data-fp-cell="immigration|female|16_24"]')).toHaveText(n(cell(g, latest, "immigration", "female", "16_24")));
      await expect(panel.locator(".fp-table tbody tr")).toHaveCount(8);
    }
    await expect(page.locator("svg.sc-svg").first()).toBeVisible();
    // Nine Home Office caveats: lower bound, final liability, unmatched records, PAYE only, NI, SA, switch, settlement, match rate.
    await expect(page.locator(".paye-caveats [data-caveat]")).toHaveCount(9);
    await expect(page.locator(".paye-table")).toHaveCount(2);
    await expect(page.locator(".uc-table tbody tr").first()).toBeVisible();
    await expect(page.locator("#sources")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  test("the period control redraws the bars and the tables from the page's own data", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(PAGE, { waitUntil: "networkidle" });
    await disableMotion(page);
    const root = page.locator("[data-flow-pyramids]");
    await expect(root).toHaveClass(/fp-js/);
    const select = root.locator("#fp-period");
    await expect(select).toBeVisible();
    await expect(select).toHaveValue(latest);
    const first = periods[0];
    const panel = root.locator('[data-fp-group="non_eu_plus"]');
    const bar = panel.locator('[data-fp-bar="immigration|male|25_34"]');
    const before = await bar.getAttribute("width");
    await select.selectOption(first);
    await expect(panel.locator('[data-fp-cell="immigration|all|all"]')).toHaveText(n(cell("non_eu_plus", first, "immigration", "all", "all")));
    await expect(panel.locator('[data-fp-cell="emigration|male|65_plus"]')).toHaveText(n(cell("non_eu_plus", first, "emigration", "male", "65_plus")));
    await expect(panel.locator('[data-fp="sub-arr"]')).toHaveText(`${n(cell("non_eu_plus", first, "immigration", "all", "all"))} arrived`);
    if (cell("non_eu_plus", first, "immigration", "male", "25_34") !== cell("non_eu_plus", latest, "immigration", "male", "25_34"))
      expect(await bar.getAttribute("width")).not.toBe(before);
    await expect(root.locator('[data-fp="status"]')).toContainText("year ending");
    // Back to the latest period: the built page's values return.
    await select.selectOption(latest);
    await expect(panel.locator('[data-fp-cell="immigration|all|all"]')).toHaveText(n(cell("non_eu_plus", latest, "immigration", "all", "all")));
    expect(await bar.getAttribute("width")).toBe(before);
    expect(await overflow(page)).toBeLessThanOrEqual(2);
  });

  test("has no sideways scroll at phone width", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE, { waitUntil: "networkidle" });
    for (const summary of await page.locator(".ad-details summary").all()) await summary.click();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      await disableMotion(page);
      await expect(page.locator("[data-flow-pyramids]")).toHaveClass(/fp-js/);
      for (const summary of await page.locator(".ad-details summary").all()) await summary.click();
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }
});
