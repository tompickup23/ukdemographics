import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { disableMotion, stabilizePage } from "./layout-helpers";

// Links from constituency pages to the same seat on UK Elections and UK Places
// (Brief C part 1, 10 December 2026). Runs in the mobile and desktop projects.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const snapshot = JSON.parse(readFileSync("src/data/live/sister-sites-snapshot.json", "utf8"));
const known = new Set<string>(Object.values(snapshot.sites).flatMap((s: any) => s.urls));

const SEATS = [
  { path: "/constituencies/burnley/", name: "Burnley", slug: "burnley" },
  { path: "/constituencies/ynys-mon/", name: "Ynys Môn", slug: "ynys-mon" },
  { path: "/constituencies/caerfyrddin/", name: "Caerfyrddin", slug: "caerfyrddin" },
];

for (const seat of SEATS) {
  test(`${seat.path} links the same seat on UK Elections and UK Places, from the snapshot`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(seat.path, { waitUntil: "networkidle" });
    const block = page.locator("#other-sites");
    await expect(block.getByRole("heading", { level: 2, name: `${seat.name} on other UK data sites` })).toBeVisible();
    const hrefs = await block.locator("a[data-sister-link]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual([
      `https://ukelections.co.uk/seats/parliament/${seat.slug}/`,
      `https://ukplaces.co.uk/constituencies/${seat.slug}/`,
    ]);
    for (const h of hrefs) expect(known.has(h!)).toBe(true);
    await expect(block.locator("a").first()).toContainText(`The ${seat.name} seat on UK Elections`);
  });
}

test("the block passes axe in light and dark, and nothing overflows at 390 px", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) await page.setViewportSize({ width: 390, height: 844 });
  await stabilizePage(page);
  await page.goto("/constituencies/ynys-mon/", { waitUntil: "networkidle" });
  await disableMotion(page);
  const found: string[] = [];
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const result = await new AxeBuilder({ page }).include("#other-sites").withTags(TAGS).analyze();
    for (const v of result.violations) found.push(`${scheme}: ${v.id} x${v.nodes.length}`);
  }
  expect(found).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  const block = await page.locator("#other-sites").boundingBox();
  const vw = page.viewportSize()!.width;
  expect(block!.x + block!.width).toBeLessThanOrEqual(vw + 1);
});

// Links from place pages to the council on UK Council Tax and UK Councils (PR 155,
// reworked 12 December 2026). Shown only where both saved sitemaps list the address;
// UK Councils has no Welsh profiles, so Welsh councils carry no line.
const taxSitemap = JSON.parse(readFileSync("data/links/ukcounciltax-councils.json", "utf8"));
const councilSitemap = JSON.parse(readFileSync("data/links/ukcouncils-councils.json", "utf8"));
const taxKnown = new Set<string>([...taxSitemap.urls, ...councilSitemap.urls]);

const COUNCILS = [
  { path: "/places/burnley/", name: "Burnley", slug: "burnley" },
  { path: "/places/camden/", name: "Camden", slug: "camden" },
  { path: "/places/ribble-valley/", name: "Ribble Valley", slug: "ribble-valley" },
];

for (const council of COUNCILS) {
  test(`${council.path} links the council on UK Council Tax and UK Councils, from the saved sitemaps`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(council.path, { waitUntil: "networkidle" });
    const block = page.locator("[data-tax-site-links]");
    await expect(block).toHaveCount(1);
    const hrefs = await block.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual([
      `https://ukcounciltax.co.uk/councils/${council.slug}/`,
      `https://ukcouncils.co.uk/councils/${council.slug}/`,
    ]);
    for (const h of hrefs) expect(taxKnown.has(h!)).toBe(true);
    await expect(block.locator(".as-cross-desc")).toHaveText(
      `Council tax bands and the 2026/27 Band D for ${council.name} on UK Council Tax; the council's profile on UK Councils.`,
    );
  });
}

test("a Welsh place page carries no council tax line and no link to either site", async ({ page }) => {
  await stabilizePage(page);
  await page.goto("/places/cardiff/", { waitUntil: "networkidle" });
  await expect(page.locator("[data-tax-site-links]")).toHaveCount(0);
  await expect(page.locator('a[href^="https://ukcounciltax.co.uk/councils/"], a[href^="https://ukcouncils.co.uk/councils/"]')).toHaveCount(0);
});

test("the council tax line passes axe in light and dark, and nothing overflows at 375 px", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) await page.setViewportSize({ width: 375, height: 812 });
  await stabilizePage(page);
  await page.goto("/places/burnley/", { waitUntil: "networkidle" });
  await disableMotion(page);
  const found: string[] = [];
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const result = await new AxeBuilder({ page }).include("[data-tax-site-links]").withTags(TAGS).analyze();
    for (const v of result.violations) found.push(`${scheme}: ${v.id} x${v.nodes.length}`);
  }
  expect(found).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  const block = await page.locator("[data-tax-site-links]").boundingBox();
  const vw = page.viewportSize()!.width;
  expect(block!.x).toBeGreaterThanOrEqual(0);
  expect(block!.x + block!.width).toBeLessThanOrEqual(vw + 1);
});
