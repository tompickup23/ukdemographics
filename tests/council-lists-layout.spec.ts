import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The council list pages (register row R632). Runs in the mobile (390 px wide) and
// desktop projects. No figure is typed here: the page is checked against its own CSV.

const LISTS = [
  { path: "/population/by-council/", csv: "/data/population-by-council.csv" },
  { path: "/population-change/by-council/", csv: "/data/population-change-by-council.csv" },
  { path: "/population-density/by-council/", csv: "/data/population-density-by-council.csv" },
  { path: "/median-age/by-council/", csv: "/data/median-age-by-council.csv" },
];

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const visibleRows = (page: Page) => page.locator(".cl-table tbody tr:visible");
const names = (page: Page) => page.locator(".cl-table tbody tr:visible th a.cl-name").allInnerTexts();

/** The smallest rendered text on the page body, in CSS pixels, with SVG text scaled to its drawn size. */
const smallestText = (page: Page) =>
  page.evaluate(() => {
    let min = Infinity;
    let where = "";
    const root = document.querySelector(".ds-hub")!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent!.trim()) continue;
      const el = n.parentElement!;
      if (el.closest(".cl-hidden, [hidden], details:not([open]) > :not(summary)")) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      let px = parseFloat(getComputedStyle(el).fontSize);
      const svg = el.closest("svg");
      if (svg) px *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      if (px < min) { min = px; where = n.textContent!.trim().slice(0, 40); }
    }
    return { min, where };
  });

test.describe("council lists", () => {
  for (const list of LISTS) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${list.path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(list.path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }

    test(`lists every council A to Z, matching its CSV, on ${list.path}`, async ({ page, request }) => {
      await page.goto(list.path);
      await expect(page.locator("[data-hub-answer]")).not.toBeEmpty();
      await expect(page.locator("[data-national]")).toContainText("England and Wales");
      await expect(page.locator(".dist-chart svg")).toHaveCount(1);
      const shown = await names(page);
      const csv = (await (await request.get(list.csv)).text()).trim().split("\n");
      const header = csv[0].split(",");
      expect(header).toContain("source");
      expect(header).toContain("source_date");
      // One table row per council row of the CSV (the first CSV row is England and Wales).
      expect(shown.length).toBe(csv.length - 2);
      expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
      // No sort control anywhere on the page.
      await expect(page.locator("[data-sort], [aria-sort], button:has-text('Sort')")).toHaveCount(0);
    });

    test(`works with no script on ${list.path}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
      const page = await context.newPage();
      await page.goto(list.path);
      await expect(page.locator("[data-cl-filter]")).toBeHidden();
      const rows = await page.locator(".cl-table tbody tr").count();
      expect(await visibleRows(page).count()).toBe(rows);
      expect(rows).toBeGreaterThan(300);
      await expect(page.locator(".ds-download a")).toHaveAttribute("href", /\/data\/.+\.csv$/);
      await context.close();
    });
  }

  test("filters by region and by name, keeping A to Z order", async ({ page }) => {
    await page.goto("/population/by-council/");
    const all = await visibleRows(page).count();
    await expect(page.locator("[data-cl-filter]")).toBeVisible();

    await page.getByLabel("Region").selectOption("Wales");
    const welsh = await names(page);
    expect(welsh.length).toBeGreaterThan(10);
    expect(welsh.length).toBeLessThan(all);
    expect(welsh).toEqual([...welsh].sort((a, b) => a.localeCompare(b)));
    for (const region of await page.locator(".cl-table tbody tr:visible td.cl-region-col").allInnerTexts()) expect(region).toBe("Wales");
    await expect(page.locator("[data-cl-status]")).toContainText(`Showing ${welsh.length} of ${all} councils`);

    await page.getByLabel("Council name").fill("card");
    expect(await names(page)).toEqual(["Cardiff"]);

    await page.getByLabel("Region").selectOption("");
    await page.getByLabel("Council name").fill("zzzz");
    expect(await visibleRows(page).count()).toBe(0);
    await expect(page.locator("[data-cl-status]")).toContainText("No council matches");

    await page.getByLabel("Council name").fill("");
    expect(await visibleRows(page).count()).toBe(all);
    await expect(page.locator("[data-cl-status]")).toBeEmpty();
  });

  test("keeps text at 12 px or more at 390 px wide", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const list of LISTS) {
      await page.goto(list.path);
      const { min, where } = await smallestText(page);
      expect(min, `${list.path}: "${where}"`).toBeGreaterThanOrEqual(12);
    }
  });
});
