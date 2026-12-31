import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// NISRA's Census 2021 count by ethnic group on the Northern Irish district pages
// (src/components/UkCouncilPage.astro). No figure is typed here: each check reads what the
// page states and compares two views of it. The first two have a difference between the
// categories and the published total; Lisburn and Castlereagh has none.
const WITH_DIFFERENCE = ["/places/belfast/", "/places/armagh-city-banbridge-and-craigavon/"];
const WITHOUT = "/places/lisburn-and-castlereagh/";
const NI = JSON.parse(readFileSync("src/data/live/ni-census-ethnic-group.json", "utf8")).northernIreland as { counts: number[]; sumOfCategories: number };
/** A share as the page writes it, worked out here again. */
const share = (n: number, of: number) => { const p = (n / of) * 100; return p > 0 && p < 0.05 ? "under 0.1%" : `${p.toFixed(1)}%`; };
const number = (text: string) => Number(text.replace(/[^\d-]/g, ""));

test.describe("Census 2021 ethnic group, Northern Irish districts", () => {
  test("states counts, shares, both totals and the difference with no script, as the CSV does", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of [...WITH_DIFFERENCE, WITHOUT]) {
      await page.goto(path);
      const table = page.locator("[data-ni-ethnic-table]");
      await expect(table).toBeVisible();
      const rows = await table.locator("tr[data-category]").evaluateAll((trs) => trs.map((tr) => ({ label: tr.querySelector("th")!.textContent!.trim(), value: Number(tr.getAttribute("data-value")), shown: [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()) })));
      expect(rows).toHaveLength(13);
      for (const r of rows) expect(number(r.shown[0])).toBe(r.value);
      const sum = number(await table.locator('[data-row="sum"] td').first().innerText());
      const total = number(await table.locator('[data-row="published-total"] td').first().innerText());
      expect(rows.reduce((t, r) => t + r.value, 0)).toBe(sum);
      // The share columns: the district's from its own counts on the page, Northern Ireland's from NISRA's row.
      rows.forEach((r, i) => {
        expect(r.shown).toHaveLength(3);
        expect(r.shown[1], `${path} ${r.label}`).toBe(share(r.value, sum));
        expect(r.shown[2], `${path} ${r.label}, NI`).toBe(share(NI.counts[i], NI.sumOfCategories));
      });
      const difference = table.locator('[data-row="difference"]');
      await expect(difference).toHaveCount(path === WITHOUT ? 0 : 1);
      if (path === WITHOUT) expect(sum).toBe(total);
      else {
        expect(number(await difference.locator("td").first().innerText())).toBe(sum - total);
        await expect(difference.locator("th")).toContainText("worked out by this site");
      }
      await expect(page.locator("[data-ni-ethnic]")).toContainText("not the ones used for England and Wales");
      await expect(page.locator("[data-ni-ethnic-noise]")).toContainText("NISRA says:");
      await expect(page.locator("[data-ni-ethnic-source]")).toContainText("table C21005LGD");
      const csv = await (await page.request.get(`/data${path.replace(/\/$/, "")}.csv`)).text();
      for (const r of rows) expect(csv).toContain(`census_ethnic_group,${r.label} (NISRA category),Census 2021,${r.value},persons,nisra-c21005lgd,`);
    }
    await context.close();
  });

  test("the citation and its note name every publisher and table the page and CSV hold", async ({ page }) => {
    await page.goto(WITH_DIFFERENCE[0]);
    const text = (await page.locator("[data-cite-text]").innerText()).trim();
    for (const words of ["Office for National Statistics", "MYEB1 and MYEB3", "Life expectancy for local areas of the UK", "Northern Ireland Statistics and Research Agency", "Census 2021", "C21005LGD", "C21005NI", "C21001LGD"]) expect(text).toContain(words);
    const note = page.locator(".cite-page-note");
    for (const words of ["MYEB3", "MYEB1", "NISRA", "C21001LGD", "C21005LGD"]) await expect(note).toContainText(words);
    await expect(note).not.toContainText("published ONS figures behind this citation");
    // A page with no census count keeps the wording it had.
    await page.goto("/places/glasgow-city/");
    await expect(page.locator("[data-cite-text]")).not.toContainText("NISRA");
    await expect(page.locator(".cite-page-note")).toContainText("The CSV holds the published ONS figures behind this citation");
  });

  test("a Scottish council page has no ethnic group table", async ({ page }) => {
    await page.goto("/places/glasgow-city/");
    await expect(page.locator("[data-ni-ethnic]")).toHaveCount(0);
  });

  for (const path of WITH_DIFFERENCE) {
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
          const wrap = document.querySelector("[data-ni-ethnic-table]")!.parentElement!;
          return [document.documentElement.scrollWidth - document.documentElement.clientWidth, wrap.scrollWidth - wrap.clientWidth];
        });
        // Neither the page nor the table's own box scrolls sideways.
        for (const px of over) expect(px).toBeLessThanOrEqual(2);
      });
    }
  }
});
