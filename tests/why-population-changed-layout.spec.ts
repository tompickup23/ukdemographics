import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The finding "Why the population changed" (R954): two six-column tables, each in a
// scrolling region, so the page itself never scrolls sideways on a phone.
const PAGE = "/findings/why-the-population-changed-2011-2025/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("why the population changed", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations and no sideways scroll (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      await disableMotion(page);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }

  test("keeps both tables inside scrolling regions at 390 px", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator(".table-card[role=region] table")).toHaveCount(2);
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await context.close();
  });
});
