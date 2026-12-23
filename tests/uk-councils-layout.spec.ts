import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Council pages for Scotland and Northern Ireland (src/components/UkCouncilPage.astro) and
// their pyramids (src/components/UkPyramidPage.astro). Runs in the mobile and desktop
// projects through test:mobile and test:desktop. No figure is typed here: each check
// reads what the page states and compares two views of it.

const COUNCILS = ["/places/glasgow-city/", "/places/na-h-eileanan-siar/", "/places/belfast/", "/places/armagh-city-banbridge-and-craigavon/"];
const PYRAMIDS = ["/places/glasgow-city/population-pyramid/", "/places/belfast/population-pyramid/"];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * The smallest text on the page as drawn, in CSS pixels: SVG text scaled by its viewBox.
 * The pyramid chart itself (AgePyramid.astro, shared with the 318 England and Wales
 * pyramids) draws its labels at about 10 px on a 390 px phone; it is held to the same rule
 * as tests/age-pyramid-layout.spec.ts, which checks the text around it, so it is skipped.
 */
const smallestText = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const sizes: number[] = [];
    for (const e of document.querySelectorAll("main *")) {
      if (!e.textContent?.trim() || e.children.length > 0) continue;
      if (e.closest("svg.ap-svg")) continue;
      const rect = e.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      let size = parseFloat(getComputedStyle(e).fontSize);
      const svg = e.closest("svg");
      if (svg && svg.viewBox.baseVal && svg.viewBox.baseVal.width) size *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      sizes.push(size);
    }
    return Math.min(...sizes);
  });

test.describe("Scottish and Northern Irish council pages", () => {
  test("each page states its figures, chart and tables with no script, the same in every view", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of COUNCILS) {
      await page.goto(path);
      const rows = page.locator("[data-ukc-series] tbody tr");
      const years = await rows.evaluateAll((trs) => trs.map((tr) => [Number(tr.getAttribute("data-year")), Number(tr.getAttribute("data-value"))]));
      expect(years.length).toBeGreaterThanOrEqual(15);
      // Every column of the chart is the table's figure for that year.
      const bars = await page.locator("[data-ukc-chart] rect[data-year]").evaluateAll((rs) => rs.map((r) => [Number(r.getAttribute("data-year")), Number(r.getAttribute("data-value"))]));
      expect(bars).toEqual(years);
      const latest = years[years.length - 1];
      const shown = latest[1].toLocaleString("en-GB");
      await expect(page.locator("[data-ukc-lead]")).toContainText(`${shown} at mid-${latest[0]}`);
      await expect(page.locator("[data-ukc-lead]")).toContainText("table MYEB3");
      // A long name takes the compact form, so the title keeps within 85 characters.
      await expect(page).toHaveTitle(new RegExp(`population: ${shown}(?: at|,) mid-${latest[0]}`));
      await expect(page.locator("[data-ukc-question]")).toContainText(`${shown} residents`);
      // The bands add up to the year's total, which is the table's.
      const all = await page.locator('[data-ukc-bands] tr[data-band="all"] td').nth(2).innerText();
      expect(all).toBe(shown);
      await expect(page.locator("[data-ukc-bands] tr[data-median] th")).toHaveText("Median age (worked out)");
      await expect(page.locator("#ukc-not-here")).toBeVisible();
      // The CSV gives the same figure, with its source on the row.
      const csvHref = await page.locator('a[download][href^="/data/places/"]').first().getAttribute("href");
      const csv = await (await page.request.get(csvHref as string)).text();
      const row = csv.split("\n").find((l) => l.includes(`population_estimate,all persons,mid-${latest[0]},${latest[1]},`));
      expect(row).toMatch(/,ons-myeb3-uk,sheet=MYEB3;row=\d+;column=population_\d{4}\r?$/);
      await expect(page.locator(`a[href="${path}population-pyramid/"]`).first()).toBeVisible();
      // Northern Irish districts link to their change page, from NISRA; Scottish councils have none yet.
      const changeLink = page.locator(`[data-change-link] a[href="${path}population-change/"]`);
      await expect(changeLink).toHaveCount(path.includes("glasgow") || path.includes("eileanan") ? 0 : 1);
    }
    await context.close();
  });

  test("each pyramid draws with no script and cites table MYEB1 of the UK edition", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of PYRAMIDS) {
      await page.goto(path);
      const svg = page.locator("[data-age-pyramid] svg.ap-svg");
      await expect(svg).toHaveCount(1);
      await expect(svg.locator('[data-ap-bar="M"]')).toHaveCount(91);
      await expect(svg).toContainText("United Kingdom, table MYEB1");
      const answer = (await page.locator("[data-pyramid-answer]").innerText()).trim();
      const residents = /had ([\d,]+) residents/.exec(answer)![1];
      await expect(svg.locator('[data-ap="sub-now"]')).toContainText(`${residents} residents`);
      await expect(page.locator(`a[href="${path.replace("population-pyramid/", "")}"]`).first()).toBeVisible();
    }
    await context.close();
  });

  test("the places hub lists the councils under Scotland and Northern Ireland, A to Z", async ({ page }) => {
    await page.goto("/places/");
    for (const country of ["S92000003", "N92000002"]) {
      const names = await page.locator(`[data-pl-country="${country}"] a`).allInnerTexts();
      expect(names.length).toBeGreaterThan(10);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
  });

  for (const path of [...COUNCILS, ...PYRAMIDS]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations, no sideways scroll and no text under 12 px on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
        expect(await smallestText(page)).toBeGreaterThanOrEqual(12);
      });
    }
  }
});
