import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disableMotion, stabilizePage } from "./layout-helpers";

/** Splits one CSV line into cells, honouring double-quoted cells that hold commas. */
function csvCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else cell += ch;
  }
  cells.push(cell);
  return cells;
}

// Northern Ireland's constituency pages (src/components/NiConstituencyPage.astro) and the
// constituency index that lists them. Runs in the mobile project (390 px, iPhone 13) and
// the desktop project. No figure is typed here: each check reads what the page states and
// compares it with the CSV the page links.

const SEATS = ["/constituencies/north-down/", "/constituencies/upper-bann/"];
const INDEX = "/constituencies/";
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("Northern Ireland constituencies", () => {
  test("each page states its result, population and districts with no script, as its CSV does", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    for (const path of SEATS) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator(".meta-tag").first()).toHaveText("Northern Ireland");
      const csvHref = await page.locator('a[href^="/data/constituencies/"]').first().getAttribute("href");
      const csv = await (await page.request.get(csvHref as string)).text();
      const rows = csv.trim().split("\n").slice(1).map(csvCells);
      const value = (measure: string) => rows.find((r) => r[2] === measure)?.[5];
      const population = Number(value("population")).toLocaleString("en-GB");
      await expect(page.locator("[data-ni-lead]")).toContainText(`${population} residents at mid-`);
      await expect(page.locator("#population")).toContainText(population);
      await expect(page.locator("#population")).toContainText("NISRA");
      await expect(page.locator("#ge2024")).toContainText(Number(value("general_election_valid_votes")).toLocaleString("en-GB"));
      // The bar is drawn on the server: one segment per candidate over 0.1% of the vote.
      const shares = rows.filter((r) => r[2] === "general_election_vote_share").length;
      await expect(page.locator("#ge2024 .hero-race-segment")).toHaveCount(shares);
      await expect(page.locator("#ge2024 .hero-race-legend li")).toHaveCount(shares);
      // Every district links to its page, which exists.
      const links = await page.locator("#constituent-las a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(links.length).toBeGreaterThan(0);
      for (const href of links) expect((await page.request.get(href as string)).status()).toBe(200);
      // No PIP block, and the page says why.
      await expect(page.locator("#pip")).toHaveCount(0);
      await expect(page.locator("#ni-not-here")).toContainText("Department for Communities");
      expect(csv).not.toMatch(/pip_claimants/);
    }
    await page.goto("/constituencies/upper-bann/");
    await expect(page.locator("[data-ni-party-change]")).toContainText("Parliament has listed");
    await context.close();
  });

  test("the index lists Northern Ireland's seats, linked, with no script", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto(INDEX);
    const block = page.locator(".country-block", { has: page.locator("h2", { hasText: "Northern Ireland" }) });
    const names = await block.locator(".pcon-name").allInnerTexts();
    expect(names).toHaveLength(18);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    await expect(block.locator('a[href="/constituencies/north-down/"]')).toBeVisible();
    await expect(page.locator(".page-eyebrow")).toContainText("650");
    await context.close();
  });

  for (const path of [...SEATS, INDEX]) {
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
