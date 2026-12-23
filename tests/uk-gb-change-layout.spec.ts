import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Population change for the United Kingdom and Great Britain, from ONS's table MYEB5
// (src/components/PublisherChangePage.astro, publisher "ons"). Runs in both the mobile and
// desktop projects. No figure is typed here: each check reads what the page states and
// compares two views of it.

const UK = "/places/united-kingdom/population-change/";
const GB = "/places/great-britain/population-change/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const num = (s: string) => Number(s.replace(/[,+\s]/g, "").replace(/^\u2212/, "-"));

test.describe("UK and Great Britain population change", () => {
  test("shows both charts, the sentences and every table with no script, and each row adds up", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [UK, GB]) {
      await page.goto(path);
      const charts = page.locator(".pop-change svg.pc-svg");
      await expect(charts).toHaveCount(2);
      const answer = (await page.locator("[data-change-answer]").innerText()).trim();
      expect(answer).toContain("ONS estimates");
      expect(answer).toContain("only as a net figure");
      const end = /to ([\d,]+), ONS estimates\./.exec(answer)![1];
      await expect(charts.nth(0).locator("text.pc-value").last()).toHaveText(end);
      for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
      const tables = page.locator(".pc-table");
      await expect(tables).toHaveCount(3);
      const yearly = tables.nth(1);
      await expect(yearly.locator("tbody tr")).toHaveCount(14);
      await expect(yearly.locator("tbody tr").last().locator("td").last()).toHaveText(end);
      // The difference left by rounding has a column, and is not zero in exactly three years.
      const heads = (await yearly.locator("thead th").allTextContents()).map((h) => h.trim());
      const gapCol = heads.indexOf("Difference left by rounding");
      expect(gapCol).toBeGreaterThan(0);
      await expect(yearly.locator("td[data-gap]")).toHaveCount(3);
      // Every row: the parts and the gap give the total change, which is the change in the population.
      const rows = await yearly.locator("tbody tr").all();
      let before: number | null = null;
      for (const row of rows) {
        const cells = (await row.locator("td").allInnerTexts()).map(num);
        const total = cells[cells.length - 2];
        const population = cells[cells.length - 1];
        const partsAndGap = cells.slice(0, cells.length - 2);
        // The columns are births minus deaths, each net flow, other changes and the gap.
        expect(partsAndGap.reduce((t, v) => t + v, 0)).toBe(total);
        if (before !== null) expect(population - before).toBe(total);
        before = population;
      }
      // ONS's own column names head the gross table, with no internal moves in or out.
      await expect(tables.nth(2).locator("thead")).toContainText("international_in");
      await expect(tables.nth(2).locator("thead")).not.toContainText("internal_in");
      await expect(page.locator("[data-pub-rounding]")).toContainText("cell B15");
      await expect(page.locator("[data-pub-rounding]")).toContainText("primarily due to rounding");
      await expect(page.locator("[data-pub-rounding]")).not.toContainText("unrounded");
      await expect(page.locator("[data-pub-internal]")).toContainText("cell B16");
      await expect(page.locator("[data-pub-union]")).toContainText("found no difference");
      await expect(page.locator("[data-pub-onspop]")).toContainText("found no difference");
    }
    await context.close();
  });

  test("the download holds every figure with its cell, and the gap as its own row", async ({ page, request }) => {
    for (const path of [UK, GB]) {
      await page.goto(path);
      const csvHref = await page.locator(".change-notes a[download]").getAttribute("href");
      const csv = (await (await request.get(csvHref as string)).text()).trim().split("\n");
      expect(csv[0]).toBe("area_code,area_name,from_mid_year,to_mid_year,category,publisher_category,value,unit,source_id,source_locator");
      const gaps = csv.filter((l) => l.includes(",rounding_difference,"));
      expect(gaps).toHaveLength(3);
      for (const l of gaps) expect(l).toContain("not a figure ONS publishes");
      const ends = csv.filter((l) => l.includes(",end,population,"));
      expect(ends).toHaveLength(14);
      expect(ends.at(-1)).toMatch(/,ons-components,file=myebtablesuk20112025\.xlsx;sheet=MYEB5;row=\d;cell=[A-Z]+\d$/);
      const end = /to ([\d,]+), ONS estimates\./.exec(await page.locator("[data-change-answer]").innerText())![1];
      expect(ends.at(-1)).toContain(`,${end.replace(/,/g, "")},persons,`);
    }
  });

  test("links to and from the pyramid pages and the hub", async ({ page }) => {
    for (const [path, pyramid] of [[UK, "/places/united-kingdom/population-pyramid/"], [GB, "/places/great-britain/population-pyramid/"]]) {
      await page.goto(pyramid);
      await page.locator(`[data-change-link] a[href="${path}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.locator(`.change-notes a[href="${pyramid}"]`).first()).toBeVisible();
    }
    await page.goto("/population-change/");
    await expect(page.locator("[data-ons-change-links] a")).toHaveCount(2);
    await page.getByLabel("Find a council").fill("Great Britain");
    await page.getByRole("button", { name: "Open its page" }).click();
    await expect(page).toHaveURL(new RegExp(`${GB}$`));
  });

  for (const path of [UK, GB]) {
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
    for (const path of [UK, GB]) {
      await page.goto(path);
      for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const plot = await page.locator(".pc-plot").first().boundingBox();
      expect(plot!.width).toBeLessThanOrEqual(390);
    }
  });
});
