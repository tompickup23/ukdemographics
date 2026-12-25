import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The council list pages (register row R632). Runs in the mobile (390 px wide) and
// desktop projects. No figure is typed here: the page is checked against its own CSV.

const LISTS = [
  { path: "/population/by-council/", csv: "/data/population-by-council.csv" },
  { path: "/population-change/by-council/", csv: "/data/population-change-by-council.csv" },
  { path: "/population-density/by-council/", csv: "/data/population-density-by-council.csv" },
  { path: "/median-age/by-council/", csv: "/data/median-age-by-council.csv" },
];

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const visibleRows = (page: Page) => page.locator(".cl-table tbody tr:visible");
const names = (page: Page) => page.locator(".cl-table tbody tr:visible th a.cl-name").allInnerTexts();

/** The smallest rendered text on the page body, in CSS pixels, with SVG text scaled to its drawn size. */
const smallestText = (page: Page) =>
  page.evaluate(() => {
    let min = Infinity;
    let where = "";
    const root = document.querySelector(".ds-hub")!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent!.trim()) continue;
      const el = n.parentElement!;
      if (el.closest(".cl-hidden, [hidden], details:not([open]) > :not(summary)")) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      let px = parseFloat(getComputedStyle(el).fontSize);
      const svg = el.closest("svg");
      if (svg) px *= svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      if (px < min) { min = px; where = n.textContent!.trim().slice(0, 40); }
    }
    return { min, where };
  });

test.describe("council lists", () => {
  for (const list of LISTS) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${list.path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(list.path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }

    test(`lists every council A to Z, matching its CSV, on ${list.path}`, async ({ page, request }) => {
      await page.goto(list.path);
      await expect(page.locator("[data-hub-answer]")).not.toBeEmpty();
      await expect(page.locator("[data-national]")).toContainText("England and Wales");
      await expect(page.locator(".dist-chart svg")).toHaveCount(1);
      const shown = await names(page);
      const csv = (await (await request.get(list.csv)).text()).trim().split("\n");
      const header = csv[0].split(",");
      expect(header).toContain("source");
      expect(header).toContain("source_date");
      // One table row per council row of the CSV (the first CSV row is England and Wales).
      expect(shown.length).toBe(csv.length - 2);
      expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
      // It opens A to Z whatever the control offers.
      await expect(page.getByLabel("Order")).toHaveValue("");
      await expect(page.locator("[aria-sort]")).toHaveCount(0);
    });

    test(`works with no script on ${list.path}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
      const page = await context.newPage();
      await page.goto(list.path);
      await expect(page.locator("[data-cl-filter]")).toBeHidden();
      const rows = await page.locator(".cl-table tbody tr").count();
      expect(await visibleRows(page).count()).toBe(rows);
      expect(rows).toBeGreaterThan(300);
      await expect(page.locator(".ds-download a")).toHaveAttribute("href", /\/data\/.+\.csv$/);
      await context.close();
    });
  }

  // R631, 25 December 2026. Expected orders are worked from the CSV, not from the page's own attributes.
  const ORDERS = [
    { list: 0, key: "population", col: "population" },
    { list: 1, key: "year", col: /^change_mid_2\d+_to_mid_\d+_pct$/, pick: 0 },
    { list: 1, key: "span", col: /^change_mid_2\d+_to_mid_\d+_pct$/, pick: 1 },
    { list: 2, key: "density", col: "people_per_sq_km" },
    { list: 3, key: "median-age", col: "median_age" },
  ];
  for (const o of ORDERS) {
    test(`orders ${LISTS[o.list].path} by ${o.key}, both ways, equal figures A to Z`, async ({ page, request }) => {
      const { path, csv } = LISTS[o.list];
      const lines = (await (await request.get(csv)).text()).trim().split("\n").map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((f) => f.replace(/,$/, "").replace(/^"|"$/g, "")));
      const columns = lines[0].flatMap((h, i) => ((typeof o.col === "string" ? h === o.col : o.col.test(h)) ? [i] : []));
      const column = columns[o.pick ?? 0];
      const councils = lines.slice(2).map((l) => ({ name: l[1], v: Number(l[column]) }));
      expect(councils.every((c) => Number.isFinite(c.v))).toBe(true);
      await page.goto(path);
      const before = await names(page);
      for (const [way, sign] of [["high", -1], ["low", 1]] as const) {
        await page.getByLabel("Order").selectOption(`${o.key}-${way}`);
        const expected = [...councils].sort((a, b) => sign * (a.v - b.v) || a.name.localeCompare(b.name)).map((c) => c.name);
        expect(await names(page)).toEqual(expected);
        await expect(page.locator("[aria-sort]")).toHaveCount(1);
        await expect(page.locator("[aria-sort]")).toHaveAttribute("aria-sort", way === "high" ? "descending" : "ascending");
        await expect(page.locator("[data-cl-status]")).toContainText(way === "high" ? "high to low" : "low to high");
        await expect(page).toHaveURL(new RegExp(`\\?order=${o.key}-${way}$`));
      }
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      await page.getByLabel("Order").selectOption("");
      expect(await names(page)).toEqual(before);
      await expect(page.locator("[aria-sort]")).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    });
  }

  test("orders within a region, from the address, and ignores an order it does not offer", async ({ page }) => {
    await page.goto("/population/by-council/?region=wales&order=population-high");
    await expect(page.getByLabel("Order")).toHaveValue("population-high");
    await expect(page.getByLabel("Region")).toHaveValue("Wales");
    const welsh = await names(page);
    expect(welsh[0]).toBe("Cardiff");
    const figures = (await page.locator(".cl-table tbody tr:visible td:last-child").allInnerTexts()).map((t) => Number(t.replace(/,/g, "")));
    expect(figures).toEqual([...figures].sort((a, b) => b - a));
    await page.getByLabel("Region").selectOption("");
    await expect(page).toHaveURL(/\?order=population-high$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/population\/by-council\/$/);
    for (const value of ["density-high", "nowhere", "%3Cscript%3E", ""]) {
      await page.goto(`/population/by-council/?order=${value}`);
      await expect(page.getByLabel("Order")).toHaveValue("");
      const shown = await names(page);
      expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
    }
  });

  test("filters by region and by name, keeping A to Z order", async ({ page }) => {
    await page.goto("/population/by-council/");
    const all = await visibleRows(page).count();
    await expect(page.locator("[data-cl-filter]")).toBeVisible();

    await page.getByLabel("Region").selectOption("Wales");
    const welsh = await names(page);
    expect(welsh.length).toBeGreaterThan(10);
    expect(welsh.length).toBeLessThan(all);
    expect(welsh).toEqual([...welsh].sort((a, b) => a.localeCompare(b)));
    for (const region of await page.locator(".cl-table tbody tr:visible td.cl-region-col").allInnerTexts()) expect(region).toBe("Wales");
    await expect(page.locator("[data-cl-status]")).toContainText(`Showing ${welsh.length} of ${all} councils`);

    await page.getByLabel("Council name").fill("card");
    expect(await names(page)).toEqual(["Cardiff"]);

    await page.getByLabel("Region").selectOption("");
    await page.getByLabel("Council name").fill("zzzz");
    expect(await visibleRows(page).count()).toBe(0);
    await expect(page.locator("[data-cl-status]")).toContainText("No council matches");

    await page.getByLabel("Council name").fill("");
    expect(await visibleRows(page).count()).toBe(all);
    await expect(page.locator("[data-cl-status]")).toBeEmpty();
  });

  test("keeps text at 12 px or more at 390 px wide", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const list of LISTS) {
      await page.goto(list.path);
      const { min, where } = await smallestText(page);
      expect(min, `${list.path}: "${where}"`).toBeGreaterThanOrEqual(12);
    }
  });

  test("opens with the region filter set by ?region=, and ignores a value it does not offer", async ({ page }) => {
    await page.goto("/population/by-council/");
    const all = await visibleRows(page).count();
    const regionOf = () => page.locator(".cl-table tbody tr:visible td.cl-region-col").allInnerTexts();

    // A slug, an ONS code and a name each set the filter.
    for (const [value, name] of [["wales", "Wales"], ["E12000002", "North West"], ["North%20West", "North West"]]) {
      await page.goto(`/population-density/by-council/?region=${value}`);
      await expect(page.getByLabel("Region")).toHaveValue(name);
      const regions = await regionOf();
      expect(regions.length).toBeGreaterThan(5);
      expect(new Set(regions)).toEqual(new Set([name]));
      const shown = await names(page);
      expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
      await expect(page.locator("[data-cl-status]")).toContainText(`Showing ${shown.length} of ${all} councils`);
    }

    // Anything else is ignored: every council shown, no status.
    for (const value of ["nowhere", "Lancashire", "%3Cscript%3E", ""]) {
      await page.goto(`/median-age/by-council/?region=${value}`);
      await expect(page.getByLabel("Region")).toHaveValue("");
      expect(await visibleRows(page).count()).toBe(all);
      await expect(page.locator("[data-cl-status]")).toBeEmpty();
    }

    // Changing the filter writes the slug to the address; clearing it takes the parameter away.
    await page.goto("/population-change/by-council/?region=wales");
    await page.getByLabel("Region").selectOption("London");
    await expect(page).toHaveURL(/\/population-change\/by-council\/\?region=london$/);
    await page.getByLabel("Region").selectOption("");
    await expect(page).toHaveURL(/\/population-change\/by-council\/$/);
    expect(await visibleRows(page).count()).toBe(all);

    // The canonical address never carries the parameter.
    await page.goto("/population/by-council/?region=wales");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/population\/by-council\/$/);
  });

  test("shows every council with no script, whatever ?region= says", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/population/by-council/?region=wales");
    const rows = await page.locator(".cl-table tbody tr").count();
    expect(await visibleRows(page).count()).toBe(rows);
    expect(rows).toBeGreaterThan(300);
    await context.close();
  });

  // The place, region and county pages each carry a link to every list. A place page's
  // links and a county page's are unfiltered; a region page's set its own region.
  const PAGES_WITH_LINKS = [
    { path: "/places/burnley/", query: "", where: "" },
    { path: "/places/regions/north-west/", query: "?region=north-west", where: " in the North West" },
    { path: "/places/regions/wales/", query: "?region=wales", where: " in Wales" },
    { path: "/places/counties/lancashire/", query: "", where: "" },
  ];
  for (const p of PAGES_WITH_LINKS) {
    test(`links to the four lists from ${p.path}`, async ({ page }) => {
      await page.goto(p.path);
      for (const list of LISTS) {
        const link = page.locator(`a[href="${list.path}${p.query}"]`);
        await expect(link, list.path).toHaveCount(1);
        await expect(link).toBeVisible();
        await expect(link).toContainText(`every council${p.where}, A to Z`);
      }
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      // The links' text is 12 px or more, and axe passes on them in both colour schemes.
      const lists = page.locator(".place-answer-lists, .region-lists, .county-lists");
      await expect(lists).toHaveCount(1);
      const px = await lists.locator("a").evaluateAll((as) => Math.min(...as.map((a) => parseFloat(getComputedStyle(a).fontSize))));
      expect(px).toBeGreaterThanOrEqual(12);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        const result = await new AxeBuilder({ page }).include(".place-answer-lists, .region-lists, .county-lists").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${scheme} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      }
    });
  }

  test("a region page's link opens its list filtered to that region", async ({ page }) => {
    await page.goto("/places/regions/wales/");
    await page.locator('a[href="/median-age/by-council/?region=wales"]').click();
    await expect(page).toHaveURL(/\/median-age\/by-council\/\?region=wales$/);
    await expect(page.getByLabel("Region")).toHaveValue("Wales");
    expect(new Set(await page.locator(".cl-table tbody tr:visible td.cl-region-col").allInnerTexts())).toEqual(new Set(["Wales"]));
  });
});
