import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Population change from each country's own publisher (src/components/PublisherChangePage.astro):
// Northern Ireland and its districts, from NISRA. Runs in both the mobile and desktop
// projects. No figure is typed here: each check reads what the page states and compares
// two views of it.

const NI = "/places/northern-ireland/population-change/";
const BELFAST = "/places/belfast/population-change/";
const LONG = "/places/armagh-city-banbridge-and-craigavon/population-change/";
const FERMANAGH = "/places/fermanagh-and-omagh/population-change/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("publisher population change", () => {
  test("shows both charts, the sentences and every table with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [NI, BELFAST, LONG]) {
      await page.goto(path);
      const charts = page.locator(".pop-change svg.pc-svg");
      await expect(charts).toHaveCount(2);
      await expect(charts.nth(0).locator("rect.pc-part")).not.toHaveCount(0);
      const answer = (await page.locator("[data-change-answer]").innerText()).trim();
      expect(answer).toContain("NISRA estimates");
      // The first sentence's end population is the figure the ledger prints last and the last row of the table.
      const end = /to ([\d,]+), NISRA estimates\./.exec(answer)![1];
      await expect(charts.nth(0).locator("text.pc-value").last()).toHaveText(end);
      for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
      const tables = page.locator(".pc-table");
      await expect(tables).toHaveCount(3);
      const years = await tables.nth(1).locator("tbody tr").count();
      expect(years).toBe(14);
      await expect(tables.nth(2).locator("tbody tr")).toHaveCount(years);
      await expect(tables.nth(1).locator("tbody tr").last().locator("td").last()).toHaveText(end);
      // NISRA's own category names head the gross table.
      await expect(tables.nth(2).locator("thead")).toContainText("Rest of world Inflows");
      await expect(page.locator("[data-pub-correction]")).toContainText("17 December 2026");
      await expect(page.locator("[data-pub-onspop]")).toContainText("found no difference");
      // The CSV gives the end population with its sheet and row.
      const csvHref = await page.locator('.change-notes a[download]').getAttribute("href");
      const csv = (await (await page.request.get(csvHref as string)).text()).split("\n");
      expect(csv[0]).toBe("area_code,area_name,from_mid_year,to_mid_year,category,publisher_category,value,unit,source_id,source_locator");
      const last = csv.filter((l) => l.includes(",end,End population,")).at(-1)!;
      expect(last).toContain(`,${end.replace(/,/g, "")},persons,nisra-components,file=MYE25-COC_NI_LGD_REVISED.xlsx;sheet=Flat;row=`);
    }
    await context.close();
  });

  test("Northern Ireland shows no moves within itself and lists its districts", async ({ page }) => {
    await page.goto(NI);
    await expect(page.locator("[data-change-answer]")).not.toContainText("elsewhere in Northern Ireland");
    await expect(page.locator("[data-pub-not-summed]")).toContainText("add up to more than Northern Ireland's");
    await expect(page.locator("[data-pub-councils] a")).toHaveCount(11);
  });

  test("says where NISRA's net differs from moves in minus moves out", async ({ page }) => {
    await page.goto(FERMANAGH);
    await expect(page.locator("[data-pub-gross-net]")).toContainText("moves within Northern Ireland in the year to mid-2017");
    await page.goto(BELFAST);
    await expect(page.locator("[data-pub-gross-net]")).toContainText("mid-2020");
  });

  for (const path of [NI, BELFAST, LONG]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }
  }

  test("keeps within a 390 px phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of [NI, LONG]) {
      await page.goto(path);
      for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const plot = await page.locator(".pc-plot").first().boundingBox();
      expect(plot!.width).toBeLessThanOrEqual(390);
    }
  });
});
