import { expect, test } from "@playwright/test";

// The homepage's "future" area finder card (src/pages/index.astro), read from
// /area-finder.json: the ONS mid-year estimate the place page leads with, with its year
// and source, the White British share in full words, and 2051 withheld where the place
// page withholds it (Barnet, src/lib/projection-plausibility.ts).
const pick = async (page: import("@playwright/test").Page, name: string) => {
  await page.locator("#future-search").fill(name);
  await page.locator("#future-results button", { hasText: new RegExp(`^${name} \\(`) }).click();
  await expect(page.locator("#future-preview")).toBeVisible();
};

test("finder card shows the mid-year estimate with its source, and White British in full", async ({ page, request }) => {
  const areas = (await (await request.get("/area-finder.json")).json()) as Array<{
    areaName: string;
    wbiNow: number;
    wbi2051: number | null;
    mye: { year: number; population: number };
  }>;
  const burnley = areas.find((a) => a.areaName === "Burnley")!;
  await page.goto("/");
  await pick(page, "Burnley");
  const card = page.locator("#future-preview");
  await expect(card.locator(".future-stat-label").first()).toHaveText(`Population, mid-${burnley.mye.year}`);
  await expect(page.locator("#future-pop")).toHaveText(burnley.mye.population.toLocaleString("en-GB"));
  await expect(page.locator("#future-wb-now")).toHaveText(`${burnley.wbiNow.toFixed(1)}%`);
  await expect(page.locator("#future-wb-2051")).toHaveText(`${burnley.wbi2051!.toFixed(1)}%`);
  await expect(card.locator(".future-source")).toContainText(`ONS mid-${burnley.mye.year} population estimate, table MYE4`);
  await expect(card.locator(".future-source")).toContainText("table TS021");
  await expect(card).not.toContainText("WBI");
  await expect(page.locator("main")).not.toContainText(/\bWBI\b/);

  expect(areas.find((a) => a.areaName === "Barnet")!.wbi2051).toBeNull();
  await pick(page, "Barnet");
  await expect(page.locator("#future-wb-2051")).toHaveText("withheld");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
});
