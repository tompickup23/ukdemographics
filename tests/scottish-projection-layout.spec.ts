import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The projection section of a Scottish council's page (src/components/ScottishProjection.astro)
// and what a Northern Irish district says instead. Shown once the UK release is on, or in a
// fixture build: set UKD_UK_FIXTURE here to the name the site was built with. In a fixture the
// four Scottish councils are the ones it gives a part to.

const SCOTTISH = ["clackmannanshire", "dumfries-and-galloway", "east-ayrshire", "east-lothian"].map((s) => `/places/${s}/`);
const DISTRICT = "/places/belfast/";
const on = !!process.env.UKD_UK_FIXTURE || JSON.parse(fs.readFileSync("src/data/live/uk-projections.json", "utf8")).status === "published";
const overflow = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("with the switch off, no council page has a projection and each says so", async ({ page }) => {
  test.skip(on, "the UK release is on");
  for (const path of [...SCOTTISH, DISTRICT]) {
    await page.goto(path);
    await expect(page.locator("#projection")).toHaveCount(0);
    await expect(page.locator(".ukc-producer")).toContainText("no projection");
  }
});

test.describe("projection by ethnic group", () => {
  test.skip(!on, "the UK release is off");

  test("shows a block for each year, the reason for no range and the start, with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of SCOTTISH) {
      await page.goto(path);
      const section = page.locator("#projection");
      expect(await section.locator(".tf-year").count()).toBeGreaterThan(3);
      for (const block of await section.locator(".tf-year").all()) {
        // Every year has figures or says why it has none.
        const shown = await block.getAttribute("data-shown");
        await expect(block.locator("table")).toHaveCount(shown === "withheld" ? 0 : 1);
        if (shown === "withheld") await expect(block).toContainText("So neither figure is shown for this year.");
      }
      await expect(section.locator("[data-ukc-no-range]")).toContainText("no range is shown for any Scottish council");
      await expect(section.locator("[data-ukc-past-misses]")).toContainText("We tested the method once in Scotland");
      await expect(section.locator("[data-not-tested]").first()).toContainText("ot tested in Scotland");
      await expect(section.locator("[data-ukc-start]")).toContainText("an estimate and not a count");
      await expect(page.locator(".ukc-producer")).not.toContainText("no projection");
      await expect(page.locator("#ukc-not-here")).not.toContainText("projection");
    }
    await page.goto(DISTRICT);
    await expect(page.locator("#projection")).toHaveCount(0);
    await expect(page.locator('#ukc-not-here a[href="/places/northern-ireland/population-projection/"]')).toBeVisible();
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`passes axe and fits the screen, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const path of [...SCOTTISH, DISTRICT]) {
        await page.goto(path);
        await disableMotion(page);
        await stabilizePage(page);
        expect(await overflow(page), path).toBeLessThanOrEqual(2);
        const { violations } = await new AxeBuilder({ page }).include("main").analyze();
        expect(violations.map((v) => `${path} ${v.id} ${v.nodes[0].target}`)).toEqual([]);
      }
    });
  }

  test("fits a 390 px screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of SCOTTISH) {
      await page.goto(path);
      expect(await overflow(page), path).toBeLessThanOrEqual(2);
      await expect(page.locator("#projection [data-two-figure-chart]")).toBeVisible();
    }
  });
});
