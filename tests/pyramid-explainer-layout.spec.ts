import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// How to read a population pyramid (R956). Runs in both Playwright projects. No figure
// is typed here: the checks compare what the page states with what its charts draw.

const PAGE = "/population-pyramids/how-to-read/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("how to read a population pyramid", () => {
  test("shows both charts, their figures and tables with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    const charts = page.locator(".age-pyramid svg.ap-svg");
    await expect(charts).toHaveCount(2);
    for (const chart of await charts.all()) await expect(chart.locator("[data-ap-bar]")).not.toHaveCount(0);
    // No controls on this page, and no chart script.
    await expect(page.locator(".age-pyramid input, .age-pyramid select")).toHaveCount(0);
    await expect(page.locator('script[src*="age-pyramid.js"]')).toHaveCount(0);
    // The two charts have their own title ids.
    const ids = await page.locator(".age-pyramid svg title").evaluateAll((ts) => ts.map((t) => t.id));
    expect(new Set(ids).size).toBe(2);
    // Each panel's population is the one its chart's description states.
    for (const pyramid of await page.locator(".age-pyramid").all()) {
      const pop = (await pyramid.locator('[data-ap="r-pop"]').innerText()).trim();
      await expect(pyramid.locator("svg desc")).toContainText(`${pop} residents`);
      await pyramid.locator(".ap-details summary").click();
      await expect(pyramid.locator(".ap-table tbody tr")).not.toHaveCount(0);
    }
    // The longest bar the copy names for the first council is the largest row of its table.
    const young = page.locator(".age-pyramid").first();
    const text = await page.locator("[data-explainer-young]").innerText();
    const [, age, people] = /longest bar is age (\d+), with ([\d,]+) people/.exec(text)!;
    await expect(young.locator(".ap-table tbody tr").nth(Number(age)).locator("td").last()).toHaveText(people);
    await expect(page.locator("[data-explainer-rule]")).toContainText("lowest median age");
    await expect(page.locator(".hr-try ol li")).toHaveCount(5);
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations and no sideways scroll (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      await disableMotion(page);
      for (const summary of await page.locator(".ap-details summary").all()) await summary.click();
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }

  test("has no sideways scroll at 390 px", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL });
    const page = await context.newPage();
    await page.goto(PAGE, { waitUntil: "networkidle" });
    for (const summary of await page.locator(".ap-details summary").all()) await summary.click();
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });

  test("is linked from the hub and from a council pyramid page", async ({ page }) => {
    for (const from of ["/population-pyramids/", "/places/burnley/population-pyramid/", "/places/glasgow-city/population-pyramid/"]) {
      await page.goto(from);
      await expect(page.locator(`[data-explainer-link] a[href="${PAGE}"]`)).toHaveCount(1);
    }
  });
});
