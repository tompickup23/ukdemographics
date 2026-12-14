import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Moves within the UK by origin and destination on the council population change pages
// (src/components/InternalMoves.astro). Runs in both projects through test:mobile and
// test:desktop. Every figure the tables print is compared with the built JSON.

const data = JSON.parse(fs.readFileSync(path.resolve("src/data/live/internal-migration.json"), "utf8"));
const last = data.years.length - 1;
const n = (v: number) => v.toLocaleString("en-GB");
const signed = (v: number) => (v > 0 ? `+${n(v)}` : v < 0 ? `−${n(-v)}` : "0");
const PAGES = [
  { path: "/places/burnley/population-change/", code: "E07000117" },
  { path: "/places/cardiff/population-change/", code: "W06000015" },
  { path: "/places/north-yorkshire/population-change/", code: "E06000065" }
];

test.describe("moves within the UK", () => {
  test("shows both tables with no script, every figure as the JSON holds it", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const { path: url, code } of PAGES) {
      await page.goto(url);
      const a = data.areas[code];
      const section = page.locator(".uk-moves");
      await expect(section.locator("[data-moves-answer]")).toContainText(n(a.in[last]));
      const rows = section.locator("[data-moves-areas] tbody tr");
      await expect(rows).toHaveCount(data.groups.length);
      // Areas in ONS's order, every figure from the JSON.
      expect(await rows.evaluateAll((trs) => trs.map((tr) => tr.getAttribute("data-code")))).toEqual(data.groups.map((g: { code: string }) => g.code));
      for (let k = 0; k < data.groups.length; k++) {
        const cells = rows.nth(k).locator("td");
        await expect(cells.nth(0)).toHaveText(n(a.groupsIn[last][k]));
        await expect(cells.nth(1)).toHaveText(n(a.groupsOut[last][k]));
        await expect(cells.nth(2)).toHaveText(signed(a.groupsIn[last][k] - a.groupsOut[last][k]));
      }
      const total = section.locator("[data-moves-areas] tfoot td");
      await expect(total.nth(0)).toHaveText(n(a.in[last]));
      await expect(total.nth(1)).toHaveText(n(a.out[last]));
      // The named councils: A to Z, and each figure the matrix cell for that pair.
      await section.locator(".um-details summary").click();
      const named = section.locator("[data-moves-councils] tbody tr");
      const labels = await named.locator("th").allInnerTexts();
      expect(labels.length).toBeGreaterThan(0);
      expect(labels).toEqual([...labels].sort((x, y) => x.localeCompare(y, "en-GB")));
      const index = new Map<string, number>(data.partners.map((c: string, i: number) => [c, i]));
      const codes = await named.evaluateAll((trs) => trs.map((tr) => tr.getAttribute("data-code")!));
      for (let i = 0; i < codes.length; i++) {
        const cells = named.nth(i).locator("td");
        await expect(cells.nth(0)).toHaveText(n(a.latestIn[index.get(codes[i])!]));
        await expect(cells.nth(1)).toHaveText(n(data.areas[codes[i]].latestIn[index.get(code)!]));
      }
    }
    // No figure the section prints has a decimal point (the year to mid-2015 is held unrounded, but never shown).
    for (const { path: url } of PAGES) {
      await page.goto(url);
      // The tables, the answer and the notes; the source line is left out, as it names the Open Government Licence v3.0.
      const printed = await page.locator(".uk-moves table, .uk-moves [data-moves-answer], .uk-moves .um-notes p:not(.um-source)").allTextContents();
      expect(printed.length, url).toBeGreaterThan(2);
      expect(printed.join(" "), url).not.toMatch(/\d\.\d/);
    }
    // North Yorkshire was formed by merging councils: its two tables differ in the latest year, and the page says why.
    await page.goto(PAGES[2].path);
    await expect(page.locator(".uk-moves [data-moves-gap]")).toContainText("formed by merging councils");
    await context.close();
  });

  test("links the council's CSV, which carries the same total", async ({ page, request }) => {
    await page.goto(PAGES[0].path);
    const href = await page.locator(".uk-moves a[download]").getAttribute("href");
    expect(href).toBe("/data/internal-migration/burnley.csv");
    const csv = await (await request.get(href!)).text();
    const a = data.areas[PAGES[0].code];
    expect(csv).toContain(`E07000117,Burnley,${data.latestYear - 1},${data.latestYear},,All moves within the UK,total,${a.in[last]},${a.out[last]},`);
  });

  for (const { path: url } of PAGES) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations, no sideways scroll and no text under 12 px on ${url} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(url, { waitUntil: "networkidle" });
        await disableMotion(page);
        await page.locator(".uk-moves .um-details summary").click();
        const result = await new AxeBuilder({ page }).include(".uk-moves").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
        const smallest = await page.locator(".uk-moves").evaluate((root) =>
          Math.min(...[...root.querySelectorAll("*")].filter((e) => e.textContent?.trim() && e.children.length === 0).map((e) => parseFloat(getComputedStyle(e).fontSize)))
        );
        expect(smallest).toBeGreaterThanOrEqual(12);
      });
    }
  }
});
