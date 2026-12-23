import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The population change pages (register row R628;
// docs/product/population-change-spec-2026-11-11.md). Runs in both the mobile and
// desktop projects through test:mobile and test:desktop. No figure is typed here:
// each check reads what the page itself states and compares two views of it.

const BURNLEY = "/places/burnley/population-change/";
const HUB = "/population-change/";
// Regions and counties as sums of councils, and moves in and out of the UK
// (docs/product/arrivals-departures-by-area-spec-2026-12-02.md).
const REGION = "/places/regions/north-west/population-change/";
const COUNTY = "/places/counties/lancashire/population-change/";
const BY_REGION = "/migration/by-region/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("population change", () => {
  test("shows both charts, the sentences and every table with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(BURNLEY);
    const charts = page.locator(".pop-change svg.pc-svg");
    await expect(charts).toHaveCount(2);
    await expect(charts.nth(0).locator("rect.pc-part")).not.toHaveCount(0);
    const answer = (await page.locator("[data-change-answer]").innerText()).trim();
    // The first sentence's end population is the figure the ledger prints last.
    const end = /to ([\d,]+)\./.exec(answer)![1];
    await expect(charts.nth(0).locator("text.pc-value").last()).toHaveText(end);
    for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
    const tables = page.locator(".pc-table");
    await expect(tables).toHaveCount(3);
    const years = await tables.nth(1).locator("tbody tr").count();
    expect(years).toBeGreaterThan(10);
    await expect(tables.nth(2).locator("tbody tr")).toHaveCount(years);
    await expect(tables.nth(1).locator("tbody tr").last().locator("td").last()).toHaveText(end);
    await context.close();
  });

  for (const path of [BURNLEY, "/places/cardiff/population-change/", "/places/isles-of-scilly/population-change/", HUB, REGION, COUNTY, BY_REGION]) {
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

  test("shows moves in and out of the UK with no script, and the charts agree with the sentence and the table", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [BURNLEY, REGION, COUNTY]) {
      await page.goto(path);
      const section = page.locator(".intl-flows");
      await expect(section.locator("svg.pc-svg")).toHaveCount(2);
      await expect(section.locator("svg.if-flows rect.pc-part")).not.toHaveCount(0);
      // The first two rates in the sentence are the area's own: the chart prints them at the line ends.
      const answer = (await section.locator("[data-flow-answer]").innerText()).trim();
      const [rateIn, rateOut] = [...answer.matchAll(/\d+\.\d/g)].map((m) => m[0]);
      const ends = await section.locator("svg.if-rates text.pc-value").allTextContents();
      expect(ends).toEqual([rateIn, rateOut]);
      await section.locator(".if-details summary").click();
      const last = section.locator(".if-table tbody tr").last().locator("td");
      await expect(last.nth(3)).toHaveText(rateIn);
      await expect(last.nth(4)).toHaveText(rateOut);
      // One row per year, the same years the population change table gives.
      for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
      await expect(section.locator(".if-table tbody tr")).toHaveCount(await page.locator(".pc-table").nth(1).locator("tbody tr").count());
    }
    await context.close();
  });

  test("a region page says it is a sum, lists its councils and offers its download", async ({ page, request }) => {
    await page.goto(REGION);
    const sum = (await page.locator("[data-change-sum]").innerText()).trim();
    const councils = Number(/its (\d+) councils/.exec(sum)![1]);
    await expect(page.locator(".change-members a")).toHaveCount(councils);
    const csv = (await (await request.get("/data/population-change/regions/north-west.csv")).text()).trim().split("\n");
    expect(csv[0]).toBe("area_code,area_name,councils_summed,from_mid_year,to_mid_year,population_start,births,deaths,internal_net,international_in,international_out,other,population_end,source_id");
    expect(csv[1].split(",")[2]).toBe(String(councils));
    for (const summary of await page.locator(".pc-details summary").all()) await summary.click();
    expect(csv.length - 1).toBe(await page.locator(".pc-table").nth(1).locator("tbody tr").count());
  });

  test("the by-region page tables every region, adds up to England and Wales and links every area", async ({ page }) => {
    await page.goto(BY_REGION);
    const rows = page.locator("[data-flows-regions] tbody tr");
    const count = await rows.count();
    const num = (s: string) => Number(s.replace(/,/g, ""));
    let moveIn = 0, moveOut = 0;
    for (let i = 0; i < count - 1; i++) {
      const cells = await rows.nth(i).locator("td").allInnerTexts();
      moveIn += num(cells[0]);
      moveOut += num(cells[1]);
    }
    const total = await rows.last().locator("td").allInnerTexts();
    expect([moveIn, moveOut]).toEqual([num(total[0]), num(total[1])]);
    await expect(page.locator(".flows-group").first().locator("a")).toHaveCount(count - 1);
    await expect(page.locator(".flows-page svg.if-grid")).toHaveCount(1);
    for (const link of await page.locator(".flows-group a").all()) {
      expect(await link.getAttribute("href")).toMatch(/^\/places\/(regions|counties)\/[a-z-]+\/population-change\/$/);
    }
  });

  test("the hub finds a council and lists every one", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(HUB, { waitUntil: "networkidle" });
    const links = page.locator(".change-list:not(.change-groups) a");
    expect(await links.count()).toBe(await page.locator("#change-councils option").count());
    await page.getByLabel("Find a council").fill("Burnley");
    await page.getByRole("button", { name: "Open its page" }).click();
    await expect(page).toHaveURL(/\/places\/burnley\/population-change\/$/);
    // Northern Ireland and its 11 districts are listed apart, and the finder finds them too.
    await page.goto(HUB, { waitUntil: "networkidle" });
    await expect(page.locator("[data-pub-change-links] a")).toHaveCount(12);
    await page.getByLabel("Find a council").fill("Belfast");
    await page.getByRole("button", { name: "Open its page" }).click();
    await expect(page).toHaveURL(/\/places\/belfast\/population-change\/$/);
  });

  test("the download holds every year the page tables", async ({ page, request }) => {
    await page.goto(BURNLEY);
    const years = await page.locator(".pc-table").nth(1).locator("tbody tr").count();
    const csv = await (await request.get("/data/population-change/burnley.csv")).text();
    const rows = csv.trim().split("\n");
    expect(rows[0]).toBe("area_code,area_name,from_mid_year,to_mid_year,population_start,births,deaths,internal_in,internal_out,international_in,international_out,other,population_end,source_id");
    expect(rows.length - 1).toBe(years);
  });
});
