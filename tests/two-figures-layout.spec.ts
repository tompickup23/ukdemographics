import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FIXTURE_FILES, MARKER, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The two figures on the England and Wales place pages, against the files the site was built
// from: the live ones, or the fixture named in UKD_UK_FIXTURE for a build made with it. While
// the UK release is off the one test that runs checks that no place page shows them.
const DIST = resolve("dist");
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const html = (slug: string) => readFileSync(join(DIST, "places", slug, "index.html"), "utf8");
const live = (file: string) => JSON.parse(readFileSync(resolve("src/data/live", file), "utf8"));
const built = existsSync(join(DIST, "places/burnley/index.html")) ? html("burnley") : "";
const files: any = built.includes(MARKER)
  ? makeFixture(process.env.UKD_UK_FIXTURE ?? "complete")
  : { published: live(FIXTURE_FILES.published), second: live(FIXTURE_FILES.second), uk: live(FIXTURE_FILES.uk) };
const ON = files.uk.status === "published";
const YEARS = Object.keys(files.uk.yearBasis);
const GROUPS = [["white_british", "White British"], ["white_other", "White Other"], ["asian", "Asian"], ["black", "Black"], ["mixed", "Mixed"], ["other", "Other"]];
const areas = Object.entries(files.published.areas) as [string, any][];
const shownIn = (code: string, year: string) => {
  const p = !(files.published.areas[code].withheldYears ?? []).includes(Number(year)), s = !(files.second.areas[code]?.withheldYears ?? []).includes(Number(year));
  return p && s ? "both" : p ? "published only" : s ? "second only" : "withheld";
};
const at2061 = ON ? areas.find(([, a]) => a.withheldYears[0] === 2061 && !a.areaName.includes(" ")) : undefined;
const CASES = [
  ["both figures in every year", "E07000117"],
  ["the second alone from 2061", at2061?.[0] ?? ""],
  ["Enfield", "E09000010"],
  ["a London borough", "E09000030"],
  ["a Welsh council", "W06000015"]
].filter(([, code]) => code);

test("every place page shows what the files allow, and nothing while the release is off", async ({}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep is enough");
  expect(areas).toHaveLength(318);
  for (const [code, a] of areas) {
    const page = html(slugOf(a.areaName));
    const blocks = [...page.matchAll(/data-year="(\d+)" data-shown="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(blocks, a.areaName).toEqual(ON ? YEARS.map((y) => [y, shownIn(code, y)]) : []);
    expect(page.includes("If each group keeps"), a.areaName).toBe(ON);
  }
});

test.describe("two figures on a place page", () => {
  test.skip(!ON, "the UK release is off");

  for (const [what, code] of CASES) {
    const slug = ON ? slugOf(files.published.areas[code].areaName) : code;

    test(`${what} (${slug}): tables equal the files with no script`, async ({ browser, baseURL }, testInfo) => {
      const context = await browser.newContext({ ...testInfo.project.use, javaScriptEnabled: false, baseURL });
      const page = await context.newPage();
      await page.goto(`/places/${slug}/`);
      for (const year of YEARS) {
        const block = page.locator(`#ethnic-composition .tf-year[data-year="${year}"]`), shown = shownIn(code, year);
        await expect(block).toBeVisible();
        const want = GROUPS.map(([g, label]) => {
          const pub = `${files.published.areas[code].projections[year][g].toFixed(1)}%`, sec = `${files.second.areas[code].projections[year][g].toFixed(1)}%`;
          return [label, ...(shown === "second only" ? [] : [pub]), ...(shown === "published only" ? [] : [sec])];
        });
        const got = await block.locator("tbody tr").evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll("th, td:not(.tf-range)")].map((c) => c.textContent!.trim())));
        expect(got, year).toEqual(want);
        await expect(block.locator(".tf-range")).toHaveCount(Number(year) <= 2041 && shown !== "second only" ? 6 : 0);
        if (shown === "second only") await expect(block).toContainText("The one that is shown is not a best estimate.");
        else if (Number(year) > 2031) await expect(block).toContainText("They are not a highest and a lowest, and the outcome can fall outside both.");
      }
      // The chart draws a dotted line for every group it draws, inside its own box, and names each group once.
      const svg = page.locator("#ethnic-composition svg.proj-svg:visible");
      const groups = await page.locator("#ethnic-composition .projection-chart thead th").count() - 1;
      await expect(svg.locator("path.proj-second")).toHaveCount(groups);
      await expect(svg.locator(".proj-line-label")).toHaveCount(groups);
      const box = (await svg.boundingBox())!;
      for (const label of await svg.locator("text").all()) {
        const b = (await label.boundingBox())!;
        expect(b.x).toBeGreaterThanOrEqual(box.x - 1);
        expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 1);
      }
      // The cards state the published figure or are not there.
      for (const year of ["2041", "2051"]) await expect(page.locator(".place-key-stats .stat-card", { hasText: `White British (${year}` })).toHaveCount(shownIn(code, year) === "second only" ? 0 : 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      await context.close();
    });

    test(`${what} (${slug}): axe in both schemes`, async ({ page }) => {
      await stabilizePage(page);
      await page.goto(`/places/${slug}/`);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await disableMotion(page);
        for (const d of await page.locator("#ethnic-composition .proj-table:not([open]) summary, #ethnic-composition .eth-table:not([open]) summary").all()) await d.click();
        const result = await new AxeBuilder({ page }).include("#ethnic-composition").include(".place-key-stats").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
      }
    });
  }
});
