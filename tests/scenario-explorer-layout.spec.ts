import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, measureLineCharts, stabilizePage } from "./layout-helpers";

// The scenario explorer on place pages (ProjectionAlternatives.astro), on a build made with
// SCENARIO_EXPLORER=1 and MODEL_CANDIDATE naming a candidate run. Skipped on a default build,
// which tests/place-lead-layout.spec.ts sweeps for no explorer at all. Runs in the mobile
// (390 px) and desktop projects. No figure is typed here: each check compares two views
// of what the page itself states.

const PLACES = [
  { path: "/places/tower-hamlets/", name: "Tower Hamlets" }, // London borough
  { path: "/places/burnley/", name: "Burnley" }
];
const WALES = "/places/cardiff/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("scenario explorer, flag on", () => {
  test.skip(process.env.SCENARIO_EXPLORER !== "1", "explorer off in this build");

  for (const { path, name } of PLACES) {
    test(`${name}: chart, key and table with no script, and they agree`, async ({ browser, baseURL }, testInfo) => {
      const width = testInfo.project.name.startsWith("mobile") ? 390 : 1440;
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(path);
      const section = page.locator(".scenario-section");
      await expect(section).toHaveCount(1);
      await expect(section.locator("h3")).toHaveText("The same model with one setting changed");
      // One chart on show for the screen size, with one line per run.
      const chart = section.locator(".scenario-chart:visible");
      await expect(chart).toHaveCount(1);
      const runs = await section.locator(".scenario-key li").evaluateAll((els) => els.map((e) => e.getAttribute("data-scenario")));
      expect(runs).toEqual(["central", "england-3596", "total-cap"]);
      expect(await chart.locator("path.sc-line").evaluateAll((els) => els.map((e) => e.getAttribute("data-scenario")).sort())).toEqual([...runs].sort());
      // The table beneath: one row per run, one column per year the chart draws.
      const years = await chart.locator("text.sc-year").allTextContents();
      expect(await section.locator(".scenario-table").first().locator("thead th").allTextContents()).toEqual(["Run", ...years]);
      const rows = section.locator(".scenario-table").first().locator("tbody tr");
      await expect(rows).toHaveCount(runs.length);
      // The central end label is the central row's last cell.
      const end = (await chart.locator("text.sc-end").textContent())!.trim();
      await expect(rows.first().locator("td").last()).toHaveText(end);
      // The accessible name gives every run's last value, as the table does.
      const label = (await chart.getAttribute("aria-label"))!;
      for (const r of await rows.all()) {
        const run = (await r.locator("th").textContent())!.trim();
        const last = (await r.locator("td").last().textContent())!.trim();
        expect(label).toContain(`${run} ${last}`);
      }
      // A candidate build says so where the explorer starts.
      if (process.env.MODEL_CANDIDATE) await expect(section.locator(".scenario-candidate")).toContainText("candidate run, not published");
      await context.close();
    });

    for (const scheme of ["light", "dark"] as const) {
      test(`${name}: no axe violations in the explorer and no sideways scroll (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        await page.locator(".scenario-more summary").click();
        const result = await new AxeBuilder({ page })
          .include(".scenario-section")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
        // The tables fit their column: nothing wider than the section.
        const fit = await page.locator(".scenario-section").evaluate((s) => {
          const w = s.getBoundingClientRect().width;
          return [...s.querySelectorAll("table")].map((t) => t.getBoundingClientRect().width - w);
        });
        for (const d of fit) expect(d).toBeLessThanOrEqual(1);
      });
    }
  }

  test("the chart's text is legible and clear of other text", async ({ page }) => {
    await stabilizePage(page);
    await page.goto(PLACES[0].path, { waitUntil: "networkidle" });
    const charts = (await measureLineCharts(page)).filter((c) => c.chart.includes("scenario"));
    expect(charts.length).toBeGreaterThan(0);
    for (const c of charts) {
      expect(c.minPx, `${c.chart} smallest text`).toBeGreaterThanOrEqual(9);
      expect(c.overlaps).toEqual([]);
      expect(c.outside).toEqual([]);
    }
  });

  test("a Welsh council has no ONS 3596 line and says why", async ({ page }) => {
    await page.goto(WALES);
    const section = page.locator(".scenario-section");
    await expect(section.locator(".scenario-key li")).toHaveCount(2);
    await expect(section.locator(".scenario-notes")).toContainText("changes English councils only");
  });
});
