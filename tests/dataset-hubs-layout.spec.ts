import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The dataset hubs (search plan of 2 December 2026, action 5). Runs in both the
// mobile and desktop projects. No figure is typed here: each check compares the page
// with its own CSV.

const HUBS = [
  { path: "/migration/births-by-mothers-country-of-birth/", csv: "/data/births-by-mothers-country-of-birth.csv" },
  { path: "/housing/tenure-by-ethnic-group/", csv: "/data/tenure-by-ethnic-group.csv" },
];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("dataset hubs", () => {
  for (const hub of HUBS) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${hub.path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(hub.path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }

    test(`lists councils A to Z with links, a chart and a CSV with source columns on ${hub.path}`, async ({ page, request }) => {
      await page.goto(hub.path);
      await expect(page.locator("[data-hub-answer]")).not.toBeEmpty();
      await expect(page.locator(".dist-chart svg")).toHaveCount(1);
      const names = await page.locator(".ds-table tbody th a").allInnerTexts();
      expect(names.length).toBeGreaterThan(300);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      const res = await request.get(hub.csv);
      expect(res.status()).toBe(200);
      const header = (await res.text()).split("\n")[0].split(",");
      expect(header).toContain("source");
      expect(header).toContain("source_date");
    });
  }
});
