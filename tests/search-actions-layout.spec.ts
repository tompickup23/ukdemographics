import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Search plan of 2 December 2026: the not found page with suggestions (estate kit
// adoption 2) and the constituency CSV and citation (action 8). Runs in both the
// mobile and desktop projects through test:mobile and test:desktop.

const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("not found page", () => {
  test("answers a wrong address with a 404 status, shows it back and suggests the page meant", async ({ page }) => {
    const response = await page.goto("/places/burnly/", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.locator("[data-ek-asked] .ek-state-path")).toHaveText("/places/burnly/");
    const suggested = page.locator("[data-ek-suggest] a");
    await expect(suggested.first()).toHaveAttribute("href", "/places/burnley/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("offers the hub for a mistyped pyramid address, not a tie across councils", async ({ page }) => {
    await page.goto("/places/burnly/population-pyramid/", { waitUntil: "networkidle" });
    const hrefs = await page.locator("[data-ek-suggest] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs).toContain("/population-pyramids/");
    expect(hrefs.filter((h) => /^\/places\/[^/]+\/population-pyramid\/$/.test(h ?? ""))).toEqual([]);
  });

  test("says nothing it cannot back up when nothing is close", async ({ page }) => {
    await page.goto("/zebra-crossing-timetable/", { waitUntil: "networkidle" });
    await expect(page.locator("[data-ek-suggest]")).toBeHidden();
    await expect(page.locator(".ek-state-links a").first()).toHaveAttribute("href", "/your-area/");
  });

  test("keeps the sentence and the main links with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/places/burnly/");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page.locator("[data-ek-suggest]")).toBeHidden();
    await expect(page.locator("[data-ek-asked]")).toBeHidden();
    const links = page.locator(".ek-state-links:visible a");
    await expect(links).toHaveCount(5);
    for (const href of ["/your-area/", "/places/", "/constituencies/", "/findings/", "/"]) {
      await expect(page.locator(`.ek-state-links a[href="${href}"]`)).toHaveCount(1);
    }
    await context.close();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations and no sideways scroll (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/places/burnly/", { waitUntil: "networkidle" });
      await disableMotion(page);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }
});

test.describe("constituency citation and CSV", () => {
  test("the page offers its CSV, which holds the result the page shows", async ({ page, request }) => {
    await page.goto("/constituencies/burnley/", { waitUntil: "networkidle" });
    const link = page.locator(".cite-page-download");
    await expect(link).toHaveAttribute("href", "/data/constituencies/burnley.csv");
    await expect(page.locator("[data-cite-text]")).toContainText("Available at: https://ukdemographics.co.uk/constituencies/burnley/");
    const csv = await (await request.get("/data/constituencies/burnley.csv")).text();
    expect(csv.split("\n")[0]).toBe("area_code,area_name,measure,category,period,value,unit,source,source_date");
    const votes = csv.split("\n").find((l) => l.includes(",general_election_valid_votes,"))!.split(",")[5];
    await expect(page.locator(".stat-card", { hasText: "Valid votes cast" })).toContainText(Number(votes).toLocaleString());
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.join("")).toContain('"contentUrl":"https://ukdemographics.co.uk/data/constituencies/burnley.csv"');
  });
});
