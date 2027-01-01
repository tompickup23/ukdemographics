import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The UK observed layer, stage 1: pyramids for the United Kingdom, Great Britain,
// Northern Ireland and Scotland (src/components/UkPyramidPage.astro). Runs in both the
// mobile and desktop projects through test:mobile and test:desktop. No figure is typed
// here: each check reads what the page states and compares two views of it.

const PAGES = [
  "/places/united-kingdom/population-pyramid/",
  "/places/great-britain/population-pyramid/",
  "/places/northern-ireland/population-pyramid/",
  "/places/scotland/population-pyramid/"
];
const HUB = "/population-pyramids/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("UK observed layer pyramids", () => {
  test("each page draws its chart, figures and table with no script, citing the UK edition", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      const svg = page.locator("[data-age-pyramid] svg.ap-svg");
      await expect(svg).toHaveCount(1);
      await expect(svg.locator('[data-ap-bar="M"]')).toHaveCount(91);
      await expect(svg).toContainText("United Kingdom, table MYEB4");
      // The population in the opening sentence is the one the chart prints.
      const answer = (await page.locator("[data-pyramid-answer]").innerText()).trim();
      const residents = /had ([\d,]+) residents/.exec(answer)![1];
      await expect(svg.locator('[data-ap="sub-now"]')).toContainText(`${residents} residents`);
      await expect(page.locator(".pyramid-notes")).toContainText("MYEB4");
      // Northern Ireland's change page is built from NISRA's own tables, the UK's and Great
      // Britain's from ONS's MYEB5; Scotland's waits for National Records of Scotland's tables.
      if (path.includes("scotland")) {
        await expect(page.locator(".pyramid-notes [data-change-not-held]")).toContainText("National Records of Scotland");
        await expect(page.locator(".pyramid-notes [data-change-link]")).toHaveCount(0);
      } else {
        await expect(page.locator(`.pyramid-notes [data-change-link] a[href="${path.replace("population-pyramid", "population-change")}"]`)).toBeVisible();
      }
      const csv = page.locator('.pyramid-notes a[download]');
      const res = await page.request.get(await csv.getAttribute("href") as string);
      expect(res.status()).toBe(200);
      expect((await res.text()).split("\n")[1]).toMatch(/,ons-myeb4-uk\r?$/);
    }
    await context.close();
  });

  test("the hub lists the four areas in ONS code order", async ({ page }) => {
    await page.goto(HUB);
    // The second list, of projections, is there from the UK release; this test is about the pyramids.
    const links = page.locator(".pyramid-uk > ul:not([data-nation-projections]) a");
    await expect(links).toHaveText(["United Kingdom", "Great Britain", "Northern Ireland", "Scotland"]);
    for (const [i, path] of PAGES.entries()) await expect(links.nth(i)).toHaveAttribute("href", path);
  });

  for (const path of [...PAGES, HUB]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`has no axe violations and no sideways scroll on ${path} (${scheme})`, async ({ page }) => {
        await stabilizePage(page);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path, { waitUntil: "networkidle" });
        await disableMotion(page);
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
        expect(await overflow(page)).toBeLessThanOrEqual(2);
      });
    }
  }
});
