import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { stabilizePage } from "./layout-helpers";

// The /your-area/ card (December 2026): one sentence saying which council the postcode
// is in, then the ONS mid-year estimate, the change since mid-2011 and the median age the
// place page leads with, and links to the place page, its pyramid and its change page.
// No projected figure. Postcodes.io is answered here, so the test sends no postcode out.
const mye = JSON.parse(readFileSync(resolve("src/data/live/population-estimates.json"), "utf8"));
const latest = String(mye.latestYear);
const BURNLEY = "E07000117";

test.beforeEach(async ({ page }) => {
  await page.route("https://api.postcodes.io/postcodes/**", async (route) => {
    const url = route.request().url();
    const body = url.endsWith("/BB111AA")
      ? { status: 200, result: { postcode: "BB11 1AA", admin_district: "Burnley", codes: { admin_district: BURNLEY } } }
      : url.endsWith("/EH11AA")
        ? { status: 200, result: { postcode: "EH1 1AA", admin_district: "City of Edinburgh", codes: { admin_district: "S12000036" } } }
        : { status: 404, error: "Postcode not found" };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
});

test("a postcode gives the council, the mid-year figures and the three links, and no projection", async ({ page }) => {
  await stabilizePage(page);
  await page.goto("/your-area/", { waitUntil: "networkidle" });
  await page.getByRole("searchbox", { name: "Postcode or area name" }).fill("bb11 1aa");
  const card = page.locator("#preview-card");
  await expect(card).toBeVisible();
  await expect(page.locator("#preview-sentence")).toHaveText("BB11 1AA is in Burnley, in the North West.");
  const a = mye.areas[BURNLEY];
  const pop = a.series[latest];
  const base = a.series["2011"];
  await expect(page.locator("#preview-pop")).toHaveText(pop.toLocaleString("en-GB"));
  await expect(page.locator("#preview-change")).toHaveText(`+${(pop - base).toLocaleString("en-GB")}`);
  await expect(page.locator("#preview-age")).toHaveText(a.medianAge.toFixed(1));
  await expect(card).toContainText(`ONS mid-${latest} population estimate, table MYE4, published`);
  await expect(page.locator("#preview-link")).toHaveAttribute("href", "/places/burnley/");
  await expect(page.locator("#preview-link")).toHaveText("Burnley population and full profile");
  await expect(page.locator("#preview-pyramid")).toHaveAttribute("href", "/places/burnley/population-pyramid/");
  await expect(page.locator("#preview-change-link")).toHaveAttribute("href", "/places/burnley/population-change/");
  const text = await card.innerText();
  expect(text).not.toMatch(/projected|projection|2031|2041|2051|White British/i);
  const results = await new AxeBuilder({ page }).include("#preview-card").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
  // Nothing wider than the screen, and no text under 12 px in the card.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  const small = await card.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("*")].filter((n) => n.childElementCount === 0 && n.textContent?.trim() && parseFloat(getComputedStyle(n).fontSize) < 12).map((n) => n.textContent)
  );
  expect(small).toEqual([]);
});

test("a postcode in a council with no page says so, with no link to a missing page", async ({ page }) => {
  await page.goto("/your-area/", { waitUntil: "networkidle" });
  await page.getByRole("searchbox", { name: "Postcode or area name" }).fill("EH1 1AA");
  await expect(page.locator("#preview-sentence")).toHaveText("EH1 1AA is in City of Edinburgh. This site has no council page for City of Edinburgh.");
  await expect(page.locator("#preview-body")).toBeHidden();
});

test("a name search opens the same card with the plain name", async ({ page }) => {
  await page.goto("/your-area/", { waitUntil: "networkidle" });
  await page.getByRole("searchbox", { name: "Postcode or area name" }).fill("bristol");
  await page.getByRole("button", { name: /^Bristol/ }).click();
  await expect(page.locator("#preview-sentence")).toHaveText("Bristol, in the South West.");
  await expect(page.locator("#preview-link")).toHaveAttribute("href", "/places/bristol-city-of/");
});

test("without script the page sends readers to the A to Z lists", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/your-area/");
  await expect(page.locator(".ya-noscript")).toBeVisible();
  await expect(page.locator(".ya-noscript a[href='/places/']")).toBeVisible();
  await expect(page.locator("#preview-card")).toBeHidden();
  await context.close();
});
