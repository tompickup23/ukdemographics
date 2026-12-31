import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// National Records of Scotland's Census 2022 count by ethnic group on the Scottish council
// pages (src/components/UkCouncilPage.astro). No figure is typed here: each check reads what
// the page states and holds it to the page's own sums, the data file or the CSV. Scottish
// Borders has a difference from the published total; Dumfries and Galloway has none.
const WITH_DIFFERENCE = "/places/scottish-borders/";
const WITHOUT = "/places/dumfries-and-galloway/";
const LONG_NAME = "/places/argyll-and-bute/";
const data = JSON.parse(readFileSync("src/data/live/scotland-census-ethnic-group.json", "utf8")) as { categories: Array<{ label: string; kind: string }>; scotland: { counts: number[]; sumOfCategories: number } };
/** A share as the page writes it, worked out here again. */
const share = (n: number, of: number) => { const p = (n / of) * 100; return p > 0 && p < 0.05 ? "under 0.1%" : `${p.toFixed(1)}%`; };
const number = (text: string) => Number(text.replace(/[^\d-]/g, ""));

test.describe("Census 2022 ethnic group, Scottish council areas", () => {
  test("states counts, shares, totals and the difference with no script, as the CSV does", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [WITH_DIFFERENCE, WITHOUT]) {
      await page.goto(path);
      const table = page.locator("[data-scotland-ethnic-table]");
      await expect(table).toBeVisible();
      const rows = await table.locator("tr[data-category]").evaluateAll((trs) => trs.map((tr) => ({ label: tr.querySelector("th")!.textContent!.trim(), value: Number(tr.getAttribute("data-value")), shown: [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()) })));
      expect(rows).toHaveLength(data.categories.length);
      const sum = number(await table.locator('[data-row="sum"] td').first().innerText());
      const total = number(await table.locator('[data-row="published-total"] td').first().innerText());
      expect(rows.reduce((t, r, i) => t + (data.categories[i].kind === "category" ? r.value : 0), 0)).toBe(sum);
      const csv = await (await page.request.get(`/data${path.replace(/\/$/, "")}.csv`)).text();
      rows.forEach((r, i) => {
        expect(data.categories[i].label.endsWith(r.label), r.label).toBe(true);
        expect(number(r.shown[0])).toBe(r.value);
        expect(r.shown.slice(1), `${path} ${r.label}`).toEqual([share(r.value, sum), share(data.scotland.counts[i], data.scotland.sumOfCategories)]);
        expect(csv).toContain(`${data.categories[i].label} (NRS category)`);
        expect(csv).toContain(`Census 2022,${r.value},persons,nrs-uv201a,`);
      });
      const difference = table.locator('[data-row="difference"]');
      await expect(difference).toHaveCount(path === WITHOUT ? 0 : 1);
      if (path === WITHOUT) expect(sum).toBe(total);
      else expect(number(await difference.locator("td").first().innerText())).toBe(sum - total);
      await expect(page.locator("[data-scotland-ethnic]")).toContainText("a year after the one in the rest of the UK");
      await expect(page.locator("[data-scotland-ethnic-noise]")).toContainText("NRS says of the table:");
      await expect(page.locator("[data-scotland-ethnic-roma]")).toContainText("we recommend that users consider this when interpreting results for the Roma population");
      await expect(page.locator("[data-scotland-ethnic-source]")).toContainText("table UV201a");
      await expect(page.locator("[data-ni-ethnic]")).toHaveCount(0);
    }
    await context.close();
  });

  test("the citation and its note name every publisher and table the page and CSV hold", async ({ page }) => {
    await page.goto(WITH_DIFFERENCE);
    const cite = page.locator("[data-cite-text]");
    for (const words of ["Office for National Statistics", "MYEB1 and MYEB3", "Life expectancy for local areas of the UK", "National Records of Scotland", "Scotland's Census 2022", "UV201a"]) await expect(cite).toContainText(words);
    await expect(cite).not.toContainText("NISRA");
    const note = page.locator(".cite-page-note");
    for (const words of ["MYEB3", "MYEB1", "National Records of Scotland", "UV201a"]) await expect(note).toContainText(words);
    await expect(note).not.toContainText("published ONS figures behind this citation");
  });

  for (const path of [WITH_DIFFERENCE, LONG_NAME]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll at 390 px on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        const over = await page.evaluate(() => {
          const wrap = document.querySelector("[data-scotland-ethnic-table]")!.parentElement!;
          return [document.documentElement.scrollWidth - document.documentElement.clientWidth, wrap.scrollWidth - wrap.clientWidth];
        });
        // Neither the page nor the table's own box scrolls sideways.
        for (const px of over) expect(px).toBeLessThanOrEqual(2);
      });
    }
  }
});
