import { expect, test } from "@playwright/test";
import { disableMotion, measureLineCharts, stabilizePage } from "./layout-helpers";

// Smoke test set covering the UK Demographics page surface.
// Each entry: a route, the heading text we expect to find, and an optional
// stable element id we expect to be rendered on the page.
const pages = [
  { name: "home", path: "/", h1Match: /how is your area changing/i },
  { name: "places", path: "/places/", h1Match: /compare every area/i },
  { name: "place-burnley", path: "/places/burnley/", h1Match: /Burnley/i },
  { name: "national", path: "/national/", h1Match: /National demographic/i },
  { name: "regional", path: "/regional/", h1Match: /Regional demographic/i },
  { name: "compare", path: "/compare/", h1Match: /put two places side by side/i },
  { name: "your-area", path: "/your-area/", h1Match: /start with the postcode/i },
  { name: "pressure", path: "/pressure/", h1Match: /Demographic change and service exposure/i },
  { name: "schools", path: "/schools/", h1Match: /School/i },
  { name: "housing", path: "/housing/", h1Match: /Housing/i },
  { name: "migration", path: "/migration/", h1Match: /Net migration/i },
  { name: "findings", path: "/findings/", h1Match: /what the data has turned up/i },
  { name: "methodology", path: "/methodology/", h1Match: /Methodology/i },
  { name: "about", path: "/about/", h1Match: /About this site/i },
  { name: "sources", path: "/sources/", h1Match: /Sources/i },
  { name: "constituencies", path: "/constituencies/", h1Match: /find your seat/i },
  { name: "constituency-burnley", path: "/constituencies/burnley/", h1Match: /Burnley/i },
] as const;

test.describe("mobile smoke", () => {
  for (const pageConfig of pages) {
    test(`${pageConfig.name} renders without horizontal overflow`, async ({ page }, testInfo) => {
      await stabilizePage(page);
      await page.goto(pageConfig.path, { waitUntil: "networkidle" });
      await disableMotion(page);

      const h1 = page.locator("h1").first();
      await expect(h1).toBeVisible();
      await expect(h1).toContainText(pageConfig.h1Match);

      // No horizontal scrollbar on mobile (allow a 2px sub-pixel tolerance). Measured
      // against clientWidth: a phone widens innerWidth to fit overflowing content.
      const overflowWidth = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflowWidth).toBeLessThanOrEqual(2);

      const screenshot = await page.screenshot({ fullPage: false });
      await testInfo.attach(`${pageConfig.name}-mobile`, {
        body: screenshot,
        contentType: "image/png",
      });
    });
  }
});

test.describe("how to cite this page", () => {
  test("the citation names the page title, copies without a framework and links the CSV", async ({ page, request }) => {
    await stabilizePage(page);
    await page.goto("/places/burnley/", { waitUntil: "networkidle" });
    await disableMotion(page);

    const box = page.locator("[data-cite-page]");
    await box.scrollIntoViewIfNeeded();
    await expect(box).toBeVisible();
    const title = (await page.title()).replace(/ \| UK Demographics$/, "");
    await expect(box.locator("[data-cite-text]")).toContainText(`UK Demographics (`);
    await expect(box.locator("[data-cite-text]")).toContainText(title);

    await box.locator("[data-cite-copy]").click();
    await expect(box.locator("[data-cite-status]")).not.toBeEmpty();

    const href = await box.locator("a[download]").getAttribute("href");
    expect(href).toBe("/data/places/burnley.csv");
    const csv = await request.get(href!);
    expect(csv.status()).toBe(200);
    expect((await csv.text()).startsWith("area_code,")).toBe(true);

    const overflowWidth = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowWidth).toBeLessThanOrEqual(2);
  });
});

// Place page charts on a 390 px phone (ideas register I033, register row R627): every
// line chart's text at 9 px or more, no label printed over another or outside its
// picture, the scenario chart drawn with scripts off, and the two HTML bar charts
// named for a screen reader with a table of every value they draw.
const CHART_PLACES = ["burnley", "tower-hamlets", "birmingham", "rutland", "cardiff"];
test.describe("place page charts at 390 px", () => {
  for (const slug of CHART_PLACES) {
    test(`${slug}: line chart text is 9 px or more, with nothing printed over or outside`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await stabilizePage(page);
      await page.goto(`/places/${slug}/`, { waitUntil: "networkidle" });
      const charts = await measureLineCharts(page);
      expect(charts.length).toBeGreaterThan(0);
      for (const c of charts) {
        expect(c.minPx, `${c.chart} smallest text`).toBeGreaterThanOrEqual(9);
        expect(c.overlaps, `${c.chart} overprinting`).toEqual([]);
        expect(c.outside, `${c.chart} outside the picture`).toEqual([]);
      }
    });
  }

  // The explorer is off until model v8.1 (src/lib/scenario-explorer.ts); this runs on a
  // build made with SCENARIO_EXPLORER=1.
  test("the scenario chart is drawn with scripts off", async ({ browser }) => {
    test.skip(process.env.SCENARIO_EXPLORER !== "1", "scenario explorer off until model v8.1");
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(new URL("/places/burnley/", test.info().project.use.baseURL).href);
    const chart = page.locator(".scenario-chart:visible");
    await expect(chart).toHaveCount(1);
    expect(await chart.locator("path").count()).toBeGreaterThan(0);
    await expect(chart.locator("text.sc-end")).toHaveText(/^\d+(\.\d)?%$/);
    await expect(page.locator(".scenario-table").first().locator("tbody tr").first().locator("td").last()).toHaveText(
      (await chart.locator("text.sc-end").textContent())!.trim()
    );
    await context.close();
  });

  test("the shift-share and ethnicity charts are named and have a table of every value", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stabilizePage(page);
    await page.goto("/places/burnley/", { waitUntil: "networkidle" });

    const ss = page.locator(".shift-share-chart");
    await expect(ss.locator('[role="img"]')).toHaveAttribute("aria-label", /^Bar chart of the components of change in White British share in Burnley, 2011 to 2021: national trend .+ Total change .+\.$/);
    await ss.locator("summary").click();
    await expect(ss.locator("tbody tr")).toHaveCount(3);
    const printed = await ss.locator(".ss-value").allTextContents();
    expect(await ss.locator("tbody td").allTextContents()).toEqual(printed);

    const eth = page.locator(".eth-timeline");
    const bars = await eth.locator(".eth-bar-row").count();
    await expect(eth.locator('[role="img"]')).toHaveAttribute("aria-label", /^Stacked bar chart of the ethnic composition of Burnley/);
    await eth.locator("summary").click();
    await expect(eth.locator("thead th")).toHaveCount(bars + 1);
    await expect(eth.locator("tbody tr")).toHaveCount(6);
    const cells = (await eth.locator("tbody td").allTextContents()).map((t) => parseFloat(t));
    expect(cells.every((v) => Number.isFinite(v))).toBe(true);
    // The sentence about what the bars leave out is there exactly when a bar leaves a group out.
    const segments = await eth.locator(".eth-segment").count();
    expect(cells).toHaveLength(bars * 6);
    await expect(eth.locator(".eth-left-out")).toHaveCount(segments < bars * 6 ? 1 : 0);

    const overflowWidth = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflowWidth).toBeLessThanOrEqual(2);
  });
});
