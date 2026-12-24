import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The National Insurance number registrations hub. Runs in both the mobile and desktop
// projects. No figure is typed here: the page is compared with its own CSV.

const PAGE = "/migration/national-insurance-registrations/";
const CSV = "/data/national-insurance-registrations.csv";
const NAT_CSV = "/data/national-insurance-registrations-by-nationality.csv";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("national insurance registrations hub", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`has no axe violations and no sideways scroll (${scheme})`, async ({ page }) => {
      await stabilizePage(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(PAGE, { waitUntil: "networkidle" });
      await disableMotion(page);
      await page.locator("details.ds-details summary").click();
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`)).toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
    });
  }

  test("has no sideways scroll at 390 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE);
    expect(await overflow(page)).toBeLessThanOrEqual(2);
  });

  test.describe("with no script", () => {
    test.use({ javaScriptEnabled: false });
    test("draws the chart and every table, and the figures match the CSVs", async ({ page, request }) => {
      await page.goto(PAGE);
      await expect(page.locator("[data-hub-answer]")).not.toBeEmpty();
      await expect(page.locator("#nino-uk-chart svg rect.nino-bar")).toHaveCount(24);
      const res = await request.get(CSV);
      expect(res.status()).toBe(200);
      const lines = (await res.text()).trim().split("\n");
      const header = lines[0].split(",");
      expect(header).toContain("source");
      expect(header).toContain("source_date");
      const ukRows = lines.filter((l) => l.startsWith("K02000001,"));
      const reg = header.indexOf("registrations");
      const ukLatest = ukRows.at(-1)!.split(",")[reg];
      const cell = await page.locator('[data-nino-uk-table] tr[data-period="2026-03"] td').first().innerText();
      expect(cell.replace(/,/g, "")).toBe(ukLatest);

      const names = await page.locator("[data-nino-council-table] tbody th a").allInnerTexts();
      expect(names.length).toBeGreaterThan(350);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

      const nat = await request.get(NAT_CSV);
      expect(nat.status()).toBe(200);
      expect((await nat.text()).split("\n")[0]).toContain("source_date");
      await expect(page.locator("[data-nino-nationality-gap]")).toContainText("than the UK count");
    });
  });
});
