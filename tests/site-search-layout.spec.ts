import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The site search (audit of 14 December 2026, D2 and D3). Runs in both projects through
// test:mobile (a phone) and test:desktop. Figures are not typed here: each result is
// held to the page it links to.

const results = (page: Page) => page.locator("[data-site-search-results] .site-search-link");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function openSearch(page: Page, path = "/") {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.locator("[data-site-search-open]").first().click();
  await expect(page.locator("[data-site-search-input]")).toBeFocused();
}

test.describe("site search", () => {
  test("finds a constituency with or without its accent and follows it", async ({ page }) => {
    await openSearch(page);
    const input = page.locator("[data-site-search-input]");
    for (const q of ["ynys mon", "Ynys Môn"]) {
      await input.fill(q);
      await expect(results(page).first()).toHaveAttribute("href", "/constituencies/ynys-mon/");
    }
    const figure = (await results(page).first().locator(".site-search-figure").innerText()).trim();
    await results(page).first().click();
    await expect(page).toHaveURL(/\/constituencies\/ynys-mon\/$/);
    // The figure in the result is the one the page shows.
    const shown = /Population ([\d,]*\d), (mid-\d{4})/.exec(figure)!;
    await expect(page.locator("#population")).toContainText(shown[1]);
    await expect(page.locator("#population")).toContainText(shown[2]);
  });

  test("shows a council's mid-year estimate, not a Census count or an ethnic code", async ({ page }) => {
    await openSearch(page);
    await page.locator("[data-site-search-input]").fill("burnley");
    const top = page.locator("[data-site-search-results] .site-search-result").first();
    await expect(top.locator(".site-search-link")).toHaveAttribute("href", "/places/burnley/");
    await expect(top).toContainText("Council, North West");
    await expect(top.locator(".site-search-subs a")).toHaveCount(2);
    const list = await page.locator("[data-site-search-results]").innerText();
    expect(list).not.toMatch(/WBI|White British|2021\)/);
    await expect(page.locator(".site-search-sources")).toContainText("table MYE4");
    const value = /Population ([\d,]*\d)/.exec(await top.locator(".site-search-figure").innerText())![1];
    await top.locator(".site-search-link").click();
    await expect(page).toHaveURL(/\/places\/burnley\/$/);
    await expect(page.locator("main")).toContainText(value);
  });

  test("reaches a council's pyramid by name and a county by keyboard alone", async ({ page }) => {
    await openSearch(page);
    const input = page.locator("[data-site-search-input]");
    await input.fill("burnley pyramid");
    await expect(results(page).first()).toHaveAttribute("href", "/places/burnley/population-pyramid/");
    await input.fill("lancashire");
    await expect(page.locator("[data-site-search-status]")).toHaveText(/^\d+ results?/);
    await expect(results(page).first()).toHaveAttribute("href", "/places/counties/lancashire/");
    await page.keyboard.press("ArrowDown");
    await expect(results(page).first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/places\/counties\/lancashire\/$/);
  });

  test("announces the count, closes with Escape and returns focus", async ({ page }) => {
    await openSearch(page);
    const status = page.locator("[data-site-search-status]");
    await expect(status).toHaveAttribute("role", "status");
    await page.locator("[data-site-search-input]").fill("st albans");
    await expect(status).toHaveText(/^\d+ results?/);
    await expect(results(page).first()).toHaveAttribute("href", "/places/st-albans/");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-site-search]")).toBeHidden();
    await expect(page.locator("[data-site-search-open]").first()).toBeFocused();
  });

  test("the search link leads to the council list without script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/");
    const link = page.locator("a[data-site-search-open]").first();
    await expect(link).toHaveAttribute("href", "/places/");
    await link.click();
    await expect(page).toHaveURL(/\/places\/$/);
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`open search has no axe violations and no sideways scroll (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await openSearch(page);
      await disableMotion(page);
      await page.locator("[data-site-search-input]").fill("bristol");
      await expect(results(page).first()).toBeVisible();
      const result = await new AxeBuilder({ page })
        .include("[data-site-search-panel]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const tooSmall = await page.locator("[data-site-search-panel] :is(p, span, strong, a, label)").evaluateAll((els) =>
        els.filter((e) => (e as HTMLElement).offsetParent && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent?.slice(0, 40))
      );
      expect(tooSmall).toEqual([]);
    });
  }
});
