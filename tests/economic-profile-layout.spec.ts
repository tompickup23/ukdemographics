import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { stabilizePage } from "./layout-helpers";

// The Economic profile section (2 January 2027): three shares of all households from the Total
// row of Census 2021 RM134, on every council page, and no employment or qualification figure.
const json = (f: string) => JSON.parse(readFileSync(resolve(f), "utf8"));
const rm134 = json("src/data/live/census-tenure-ethnic.json").areas;
const areas = json("src/data/live/ethnic-projections.json").areas as Record<string, { areaName: string }>;
const successors = json("src/data/lookups/lad22-to-lad23.json").successors;
const slugOf = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const SHOWN = [["Own their home", "Owned"], ["Social rent", "Rented: Social rented"], ["Private rent", "Rented: Private rented or lives rent free"]] as const;
const totals = (code: string) => {
  const from: string[] = rm134[code] ? [code] : successors[code].predecessors.map((p: { code: string }) => p.code);
  return (cell: string) => from.reduce((n, c) => n + rm134[c].byEthnic.Total[cell], 0);
};

test("every council page prints RM134's own shares, and nothing else, in the section", async ({}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep of the built files is enough");
  let pages = 0;
  for (const [code, { areaName }] of Object.entries(areas)) {
    const file = resolve("dist/places", slugOf(areaName), "index.html");
    expect(existsSync(file), `${areaName}: ${file}`).toBe(true);
    const html = readFileSync(file, "utf8"), from = html.indexOf('id="economy"');
    expect(from, areaName).toBeGreaterThan(0);
    const section = html.slice(from, html.indexOf("</section>", from)), n = totals(code);
    const items = [...section.matchAll(/class="data-label"[^>]*>([^<]+)<\/span>\s*<span class="data-value"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]]);
    expect(items.map(([label]) => label), areaName).toEqual(SHOWN.map(([label]) => label));
    SHOWN.forEach(([label, cell], i) => {
      expect(items[i][1], `${areaName} ${label}`).toMatch(/^\d{1,2}\.\d%$/);
      expect(Math.abs(parseFloat(items[i][1]) - (100 * n(cell)) / n("Total")), `${areaName} ${label}: ${items[i][1]}`).toBeLessThanOrEqual(0.05 + 1e-9);
    });
    expect(section, areaName).toContain(`${n("Total").toLocaleString("en-GB")} households`);
    expect(section, areaName).not.toMatch(/employ|qualification|degree/i);
    pages++;
  }
  expect(pages).toBe(318);
});

for (const [slug, own] of [["harrow", "59.9%"], ["burnley", "60.0%"], ["cardiff", "58.3%"]] as const) {
  test(`${slug}: the section reads the Census share and names the table`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(`/places/${slug}/`, { waitUntil: "domcontentloaded" });
    const section = page.locator("#economy");
    await expect(section.locator(".data-value").first()).toHaveText(own);
    await expect(section.locator(".section-note").first()).toContainText("RM134 Tenure by ethnic group, Household Reference Persons");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  });
}
