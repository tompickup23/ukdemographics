import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Model v8.1 projection ranges on place pages (src/lib/projection-ranges.ts), behind
// PROJECTION_RANGES=1. In CI the build has the flag off, so only the first test runs: no
// place page carries any range markup. The rest run against a build with the flag on and
// the fixture standing in for the data:
//
//   PROJECTION_RANGES=1 PROJECTION_RANGES_DATA=tests/fixtures/projection-ranges.json npm run build
//   PROJECTION_RANGES=1 npx playwright test tests/projection-ranges-layout.spec.ts
//
// The fixture holds Tower Hamlets (London, no stated level), Burnley (outside London, 80
// per cent) and leaves Pendle out (a projection, no range).

const ON = process.env.PROJECTION_RANGES === "1";
const LONDON = "/places/tower-hamlets/";
const REST = "/places/burnley/";
const NONE = "/places/pendle/";
const MARKERS = ["projection-range-note", "proj-ranges", "data-range-stratum"];
// The stochastic band's fill in ProjectionChart.astro, and its legend.
const OLD_BAND = 'fill="rgba(129, 140, 248, 0.16)"';
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("no place page carries a projection range with the flag off", async ({}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep is enough");
  test.skip(ON, "ranges switched on for this build");
  const dist = resolve("dist/places");
  expect(existsSync(dist)).toBe(true);
  const hits: string[] = [];
  for (const slug of readdirSync(dist)) {
    const file = join(dist, slug, "index.html");
    if (!existsSync(file)) continue;
    const html = readFileSync(file, "utf8");
    for (const m of MARKERS) if (html.includes(m)) hits.push(`${slug}: ${m}`);
  }
  expect(hits).toEqual([]);
  const csv = readFileSync(resolve("dist/data/places/burnley.csv"), "utf8");
  expect(csv.split("\n")[0]).not.toContain(",low,high");
});

test.describe("projection ranges, flag on", () => {
  test.skip(!ON, "needs a build with PROJECTION_RANGES=1 and the fixture");

  test("draws whiskers, table rows and the sentence with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const [path, stratum] of [[LONDON, "london"], [REST, "rest"]] as const) {
      await page.goto(path);
      const section = page.locator("#ethnic-composition");
      const html = await section.innerHTML();
      expect(html).not.toContain(OLD_BAND);
      await expect(section.locator(".proj-legend")).not.toContainText("80% interval");
      const note = section.locator(".projection-range-note");
      await expect(note).toHaveAttribute("data-range-stratum", stratum);
      const text = await note.innerText();
      if (stratum === "london") {
        expect(text).not.toContain("80");
        expect(text).toMatch(/no stated level/i);
      } else expect(text).toContain("80 per cent of areas");
      // No sentence that names 2041 states a level.
      for (const s of text.split(/(?<=\.)\s+/)) if (s.includes("2041")) expect(s).not.toMatch(/\d+ per cent/);
      // Whiskers only at 2031 and 2041, one per drawn line in each picture.
      const titles = await section.locator("svg.proj-svg-wide g.proj-ranges title").allTextContents();
      expect(titles.length).toBeGreaterThan(0);
      for (const t of titles) expect(t).toMatch(/, (2031|2041): \d+\.\d% to \d+\.\d%$/);
      const lines = await section.locator(".projection-chart").first().locator("thead th").count();
      expect(titles.length).toBe((lines - 1) * 2);
      await expect(section.locator("svg.proj-svg-narrow g.proj-ranges title")).toHaveCount(titles.length);
      // The table gives each low and high under its year, and nothing past 2041.
      const rows = await section.locator(".projection-chart").first().locator("tbody th").allTextContents();
      const labels = rows.map((r) => r.replace(/\s+/g, " ").trim());
      for (const y of ["2031", "2041"]) {
        const at = labels.findIndex((l) => l.startsWith(`${y} modelled`));
        expect(labels.slice(at + 1, at + 3)).toEqual([`${y} low of range`, `${y} high of range`]);
      }
      expect(labels.filter((l) => /low of range|high of range/.test(l))).toHaveLength(4);
    }
    await page.goto(NONE);
    const none = page.locator("#ethnic-composition");
    await expect(none.locator(".projection-range-note")).toHaveCount(0);
    await expect(none.locator("g.proj-ranges")).toHaveCount(0);
    expect(await none.innerHTML()).not.toContain(OLD_BAND);
    await context.close();
  });

  for (const path of [LONDON, REST, NONE]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        for (const summary of await page.locator("#ethnic-composition .proj-table summary").all()) await summary.click();
        const result = await new AxeBuilder({ page })
          .include("#ethnic-composition")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
        // The picture on screen is the one sized for the viewport, and its whiskers are drawn.
        const svg = page.locator("#ethnic-composition svg.proj-svg:visible").first();
        const box = (await svg.boundingBox())!;
        expect(box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1);
        if (path !== NONE) {
          const whisker = svg.locator("g.proj-ranges line").first();
          const wb = (await whisker.boundingBox())!;
          expect(wb.height).toBeGreaterThan(2);
        }
      });
    }
  }

  test("the place CSV carries low and high for 2031 and 2041", async ({ request }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "one check is enough");
    const read = async (slug: string) => (await (await request.get(`/data/places/${slug}.csv`)).text()).trim().split("\n");
    const header = (lines: string[]) => lines[0].split(",");
    const burnley = await read("burnley");
    expect(header(burnley).slice(-2)).toEqual(["low", "high"]);
    const ranged = burnley.filter((l) => l.includes(",projected_ethnic_group_share,"));
    expect(ranged).toHaveLength(12);
    // Only 2031 states a level; 2041 is an assumption with none.
    for (const l of ranged) expect(l).toMatch(/,(2031 projection,.*stratum=rest;level=80|2041 projection,.*stratum=rest;level=none),\d+(\.\d+)?,\d+(\.\d+)?$/);
    expect(ranged.some((l) => l.includes("2041 projection") && l.includes("level=80"))).toBe(false);
    // Every other row leaves the two columns blank.
    for (const l of burnley.slice(1).filter((l) => !ranged.includes(l))) expect(l.endsWith(",,")).toBe(true);
    const london = (await read("tower-hamlets")).filter((l) => l.includes(",projected_ethnic_group_share,"));
    expect(london).toHaveLength(12);
    for (const l of london) {
      expect(l).toContain("stratum=london;level=none");
      expect(l).not.toContain("level=80");
    }
    const pendle = await read("pendle");
    expect(header(pendle).slice(-2)).toEqual(["low", "high"]);
    expect(pendle.filter((l) => l.includes("projected_ethnic_group_share"))).toHaveLength(0);
    const data = await (await request.get("/data/")).text();
    expect(data).toMatch(/<code[^>]*>low<\/code>/);
    expect(data).toContain("ukd-projection-ranges");
  });
});
