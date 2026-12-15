import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Metropolitan counties and police force areas as sums of councils
// (src/lib/grouped-areas.ts). Runs in both projects through test:mobile and test:desktop.
// No figure is typed here: each check compares two things the page itself states.

const METRO = "/places/metropolitan-counties/merseyside/population-change/";
const POLICE = "/places/police-force-areas/metropolitan-police/population-change/";
const COUNTY = "/places/counties/norfolk/population-change/";
const INDEXES = ["/places/metropolitan-counties/", "/places/police-force-areas/"];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("metropolitan counties and police force areas", () => {
  test("show the charts, the sentences, the councils and their basis with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [METRO, POLICE]) {
      await page.goto(path);
      const charts = page.locator(".pop-change svg.pc-svg");
      await expect(charts).toHaveCount(2);
      const answer = (await page.locator("[data-change-answer]").innerText()).trim();
      const end = /to ([\d,]+)\./.exec(answer)![1];
      await expect(charts.nth(0).locator("text.pc-value").last()).toHaveText(end);
      const sum = await page.locator("[data-change-sum]").innerText();
      const listed = await page.locator(".change-members li").count();
      expect(sum).toContain(`its ${listed} councils`);
      await expect(page.locator("[data-grouped-source]")).toBeVisible();
      await expect(page.locator(".intl-flows svg.pc-svg")).toHaveCount(2);
      for (const href of await page.locator(".breadcrumbs a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
        expect((await page.request.get(href)).status(), href).toBe(200);
      }
      const csv = await page.locator("a[download][href$='.csv']").first().getAttribute("href");
      expect((await page.request.get(csv!)).status()).toBe(200);
    }
    // Merseyside leads with ONS's own row and names the police force area with the same councils.
    await page.goto(METRO);
    await expect(page.locator("[data-change-answer]")).toContainText("ONS's own published figure");
    await expect(page.locator("[data-grouped-same]")).toContainText("the Merseyside police force area");
    // A police force area page links to nothing about policing or crime.
    await page.goto(POLICE);
    const hrefs = await page.locator("main a, article a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    expect(hrefs.filter((h) => /crime|stop-and-search|police\.uk/i.test(h))).toEqual([]);
    // A county council area page names the areas with the same councils.
    await page.goto(COUNTY);
    await expect(page.locator("[data-group-same]")).toContainText("the Norfolk police force area");
    await context.close();
  });

  for (const path of [METRO, POLICE, COUNTY, ...INDEXES]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        for (const summary of await page.locator(".pc-details summary, .if-details summary").all()) await summary.click();
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }
  }

  test("has no sideways scroll at 390 px", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL });
    const page = await context.newPage();
    for (const path of [METRO, POLICE, COUNTY, ...INDEXES]) {
      await page.goto(path, { waitUntil: "networkidle" });
      expect(await overflow(page), path).toBeLessThanOrEqual(2);
    }
    await context.close();
  });
});
