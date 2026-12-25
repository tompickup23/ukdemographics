import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Life expectancy: the A to Z list (/life-expectancy/by-council/), the block on an England,
// a Wales, a Scottish and a Northern Irish council page, and the page of a council ONS leaves
// out. Runs in the mobile and desktop projects. No figure is typed here: each check compares
// two views of what the page states.

const LIST = "/life-expectancy/by-council/";
const CSV = "/data/life-expectancy-by-council.csv";
const BLOCKS = ["/places/blackpool/", "/places/cardiff/", "/places/glasgow-city/", "/places/belfast/"];
const EXCLUDED = "/places/isles-of-scilly/";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const axe = async (page: Page, include?: string) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    let builder = new AxeBuilder({ page }).withTags(TAGS);
    if (include) builder = builder.include(include);
    const result = await builder.analyze();
    expect(result.violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
  }
};

test.describe("life expectancy", () => {
  test.beforeEach(async ({ page }) => {
    await stabilizePage(page);
    await disableMotion(page);
  });

  test("the list has both charts, a row for every council in the CSV and no horizontal scroll", async ({ page, request }) => {
    // Axe over the 316-row table in two colour schemes takes most of a minute.
    test.setTimeout(180000);
    await page.goto(LIST, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Life expectancy");
    await expect(page.locator(".dist-chart svg")).toHaveCount(2);
    const csv = (await (await request.get(CSV)).text()).trim().split("\n");
    // Header, England, Wales and the nine English regions are not council rows.
    const rows = await page.locator(".cl-table tbody tr").count();
    expect(rows).toBe(csv.length - 12);
    expect(await overflow(page)).toBeLessThanOrEqual(2);
    await axe(page);
  });

  test("the list has no order control and ignores ?order=", async ({ page }) => {
    await page.goto(`${LIST}?order=population-high`);
    await expect(page.locator("[data-cl-filter]")).toBeVisible();
    await expect(page.locator("[data-cl-order], [aria-sort]")).toHaveCount(0);
    const names = await page.locator(".cl-table tbody tr:visible th a.cl-name").allInnerTexts();
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  test("the list's region filter keeps A to Z order", async ({ page }) => {
    await page.goto(`${LIST}?region=wales`);
    await expect(page.getByLabel("Region")).toHaveValue("Wales");
    const names = await page.locator(".cl-table tbody tr:visible th a.cl-name").allInnerTexts();
    expect(names.length).toBeGreaterThan(5);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  for (const path of BLOCKS) {
    test(`the block on ${path} has four figures, each with its interval`, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const block = page.locator("#life-expectancy");
      await expect(block).toHaveCount(1);
      const cards = block.locator(".stat-card");
      await expect(cards).toHaveCount(4);
      for (const text of await cards.allInnerTexts()) {
        expect(text).toMatch(/\d+\.\d years/);
        expect(text).toMatch(/95% interval \d+\.\d to \d+\.\d/);
      }
      await expect(block).toContainText("not a forecast");
      await expect(block).toContainText("ONS");
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const px = await block.locator("p, a, .stat-card *").evaluateAll((els) =>
        Math.min(...els.filter((e) => e.textContent?.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize))),
      );
      expect(px).toBeGreaterThanOrEqual(12);
      await axe(page, "#life-expectancy");
    });
  }

  test("a council ONS leaves out says so and shows no figure", async ({ page }) => {
    await page.goto(EXCLUDED, { waitUntil: "networkidle" });
    const block = page.locator("#life-expectancy");
    await expect(block).toHaveCount(1);
    await expect(block.locator(".stat-card")).toHaveCount(0);
    await expect(block).toContainText("insufficient population counts");
    await axe(page, "#life-expectancy");
  });
});
