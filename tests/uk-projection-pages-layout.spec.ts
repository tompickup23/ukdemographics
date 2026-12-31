import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The projection pages of the United Kingdom, Great Britain, Northern Ireland and Scotland
// (src/components/NationProjectionPage.astro). They are built once the UK release is on, or
// in a fixture build: set UKD_UK_FIXTURE here to the name the site was built with. With the
// switch off the test is that they are nowhere. No figure is typed.

const PAGES = ["united-kingdom", "great-britain", "northern-ireland", "scotland"].map((s) => `/places/${s}/population-projection/`);
const on = !!process.env.UKD_UK_FIXTURE || JSON.parse(fs.readFileSync("src/data/live/uk-projections.json", "utf8")).status === "published";
const overflow = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("with the switch off, no address exists or is listed", async ({ request }) => {
  test.skip(on, "the UK release is on");
  for (const path of PAGES) expect((await request.get(path)).status(), path).toBe(404);
  for (const list of ["/sitemap.xml", "/search-index.json", "/llms.txt"]) {
    const text = await (await request.get(list)).text();
    for (const path of PAGES) expect(text, list).not.toContain(path);
  }
});

test.describe("nation projection pages", () => {
  test.skip(!on, "the UK release is off");

  test("show the total, both charts, every table and the reason for no range with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator("[data-npp-lead]")).toContainText("ONS projects that the population of");
      await expect(page.locator("[data-npp-chart]")).toBeVisible();
      const groups = await page.locator("[data-two-figure-chart] svg[data-group]").count();
      expect(groups).toBeGreaterThan(2);
      const years = page.locator(".tf-year");
      expect(await years.count()).toBeGreaterThan(3);
      await expect(years.first().locator("tbody tr")).toHaveCount(groups);
      await expect(page.locator("[data-npp-no-range]").first()).toContainText("No range is given for");
      await expect(page.locator("[data-npp-back-test]")).toHaveCount(/scotland|northern-ireland/.test(path) ? 1 : 0);
      await page.locator(".npp-details summary").click();
      await expect(page.locator("[data-npp-population] tbody tr").first()).toBeVisible();
    }
    await expect(page.locator("[data-npp-no-range]").nth(1)).toContainText("did not hold for the Mixed group in Scotland");
    await expect(page.locator("[data-npp-councils] li")).toHaveCount(32);
    await context.close();
  });

  test("are linked from the pyramid hub, and offer a download that says there is no range", async ({ page, request }) => {
    await page.goto("/population-pyramids/");
    for (const path of PAGES) await expect(page.locator(`[data-nation-projections] a[href="${path}"]`)).toBeVisible();
    for (const path of PAGES) {
      await page.goto(path);
      const csv = await (await request.get((await page.locator(".npp-notes a[download]").getAttribute("href"))!)).text();
      expect(csv).toContain("range=none;level=none");
      expect(csv.split("\n")[0]).toContain("rule,year_label,source_id");
    }
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`pass axe and fit the screen, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const path of PAGES) {
        await page.goto(path);
        await disableMotion(page);
        await stabilizePage(page);
        expect(await overflow(page), path).toBeLessThanOrEqual(2);
        const { violations } = await new AxeBuilder({ page }).include("main").analyze();
        expect(violations.map((v) => `${path} ${v.id} ${v.nodes[0].target}`)).toEqual([]);
      }
    });
  }

  test("fit a 390 px screen with text of 12 px or more in the charts", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of PAGES) {
      await page.goto(path);
      expect(await overflow(page), path).toBeLessThanOrEqual(2);
      const smallest = await page.locator("main svg[role=img] text").evaluateAll((nodes) => Math.min(...nodes.map((n) => {
        const svg = (n as SVGTextElement).ownerSVGElement!;
        return Number(n.getAttribute("font-size")) * (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width);
      })));
      expect(smallest, path).toBeGreaterThanOrEqual(12);
      // No label runs past the edge of its drawing.
      const cut = await page.locator("main svg[role=img] text").evaluateAll((nodes) => nodes.filter((n) => {
        const t = n.getBoundingClientRect(), s = (n as SVGTextElement).ownerSVGElement!.getBoundingClientRect();
        return t.right > s.right + 0.5 || t.left < s.left - 0.5;
      }).map((n) => n.textContent));
      expect(cut, path).toEqual([]);
    }
  });
});
