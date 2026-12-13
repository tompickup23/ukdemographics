import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Combined authorities and ceremonial counties as sums of councils
// (src/lib/grouped-areas.ts). Runs in both projects through test:mobile and test:desktop.
// No figure is typed here: each check compares two things the page itself states.

const COMBINED = "/places/combined-authorities/lancashire/population-change/";
const CEREMONIAL = "/places/ceremonial-counties/essex/population-change/";
const INDEXES = ["/places/combined-authorities/", "/places/ceremonial-counties/"];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("grouped areas", () => {
  test("show the charts, the sentences, the councils and their basis with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [COMBINED, CEREMONIAL]) {
      await page.goto(path);
      const charts = page.locator(".pop-change svg.pc-svg");
      await expect(charts).toHaveCount(2);
      const answer = (await page.locator("[data-change-answer]").innerText()).trim();
      const end = /to ([\d,]+)\./.exec(answer)![1];
      await expect(charts.nth(0).locator("text.pc-value").last()).toHaveText(end);
      // The number of councils in the sum sentence is the number listed.
      const sum = await page.locator("[data-change-sum]").innerText();
      const listed = await page.locator(".change-members li").count();
      expect(sum).toContain(`its ${listed} councils`);
      await expect(page.locator("[data-grouped-source]")).toBeVisible();
      await expect(page.locator("[data-grouped-difference]")).toBeVisible();
      await expect(page.locator(".intl-flows svg.pc-svg")).toHaveCount(2);
      // Every breadcrumb link resolves.
      for (const href of await page.locator(".breadcrumbs a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
        const r = await page.request.get(href);
        expect(r.status(), href).toBe(200);
      }
      const csv = await page.locator("a[download][href$='.csv']").first().getAttribute("href");
      expect((await page.request.get(csv!)).status()).toBe(200);
    }
    // The Lancashire page names the ceremonial county and the two councils outside the county council area.
    await page.goto(COMBINED);
    await expect(page.locator("[data-grouped-same]")).toContainText("the ceremonial county of Lancashire");
    await expect(page.locator("[data-grouped-difference]")).toContainText("Blackburn with Darwen and Blackpool");
    await context.close();
  });

  for (const path of [COMBINED, CEREMONIAL, ...INDEXES]) {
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

  test("has no sideways scroll at 375 px", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, baseURL });
    const page = await context.newPage();
    for (const path of [COMBINED, CEREMONIAL, ...INDEXES]) {
      await page.goto(path, { waitUntil: "networkidle" });
      expect(await overflow(page), path).toBeLessThanOrEqual(2);
    }
    await context.close();
  });
});
