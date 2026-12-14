import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The place page lead and length (R622, 12 December 2026 audit).
// - On a phone the first screen holds the name, the mid-year estimate and its source,
//   before the profile line; the outline map is left to the map section.
// - On a wide screen the estimate and the answer text sit side by side.
// - The contents list names only sections the page has, with no script.
// - Long tables sit behind disclosures whose summary says what is inside; opened, they
//   carry no text under 12 px and do not widen the page.
const PLACES = [
  { slug: "burnley", code: "E07000117" },
  { slug: "tower-hamlets", code: "E09000030" },
  { slug: "cardiff", code: "W06000015" },
] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const mye = JSON.parse(readFileSync(resolve("src/data/live/population-estimates.json"), "utf8"));
const latest = String(mye.latestYear);

async function openAllDetails(page: Page) {
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
}

for (const p of PLACES) {
  test(`${p.slug}: the first screen leads with the mid-${latest} estimate and its source`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "phone layout only");
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    const viewport = page.viewportSize()!;
    const figure = mye.areas[p.code].series[latest].toLocaleString("en-GB");
    const value = page.locator(".place-answer .stat-card-value").first();
    await expect(value).toHaveText(figure);
    const bottom = async (selector: string) => {
      const b = (await page.locator(selector).first().boundingBox())!;
      return b.y + b.height;
    };
    expect(await bottom("h1")).toBeLessThan(viewport.height);
    expect(await bottom(".place-answer .stat-card-value")).toBeLessThan(viewport.height);
    const source = page.locator(".place-answer-source").first();
    await expect(source).toContainText(`table MYE4`);
    expect(await bottom(".place-answer-source")).toBeLessThan(viewport.height);
    const summaryTop = (await page.locator(".place-summary").boundingBox())!.y;
    expect(summaryTop).toBeGreaterThan(await bottom(".place-answer-source"));
    await expect(page.locator(".place-lead .mini-map")).toBeHidden();
  });

  test(`${p.slug}: the question block asks about the build year and answers with ONS's figure`, async ({ page }) => {
    await page.goto(`/places/${p.slug}/`, { waitUntil: "domcontentloaded" });
    const year = new Date().getUTCFullYear();
    const heading = page.locator("#place-question-title");
    await expect(heading).toHaveText(new RegExp(`^What is the population of .+ in ${year}\\?$`));
    const text = page.locator(".place-question-text");
    await expect(text).toContainText(`${mye.areas[p.code].series[latest].toLocaleString("en-GB")} residents (ONS, table MYE4, published`);
    await expect(text).toContainText(`does not make an estimate of its own for ${year}`);
  });

  test(`${p.slug}: on a wide screen the estimate and the answer sit side by side`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("desktop"), "desktop layout only");
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    const estimate = (await page.locator(".place-answer-estimate").boundingBox())!;
    const body = (await page.locator(".place-answer-body").boundingBox())!;
    const summary = (await page.locator(".place-summary").boundingBox())!;
    expect(body.x).toBeGreaterThanOrEqual(estimate.x + estimate.width);
    expect(Math.abs(body.y - estimate.y)).toBeLessThanOrEqual(24);
    // The profile line runs under the estimate, at the estimate column's width.
    expect(summary.y).toBeGreaterThan(estimate.y + estimate.height - 1);
    expect(summary.width).toBeGreaterThan(400);
    await expect(page.locator(".place-lead .mini-map")).toBeVisible();
  });

  test(`${p.slug}: opened disclosures keep text at 12 px or more and the page within the screen`, async ({ page }) => {
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    for (const s of await page.locator("details.place-more > summary").allInnerTexts()) {
      expect(s.trim().length, s).toBeGreaterThan(20);
    }
    await openAllDetails(page);
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll("main *"))) {
        if (el.closest("svg")) continue;
        if (!Array.from(el.childNodes).some((c) => c.nodeType === 3 && c.textContent!.trim())) continue;
        if (!el.getClientRects().length) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 11.95) out.push(`${(el as HTMLElement).className || el.tagName} ${size.toFixed(1)}px: ${el.textContent!.trim().slice(0, 30)}`);
      }
      return out;
    });
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  });

  test(`${p.slug}: opened disclosures pass axe in both schemes`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "colours are the same tokens at both widths");
    await stabilizePage(page);
    await page.goto(`/places/${p.slug}/`, { waitUntil: "networkidle" });
    await disableMotion(page);
    await openAllDetails(page);
    const found: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      for (const v of result.violations) found.push(`${scheme}: ${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    }
    expect(found).toEqual([]);
  });
}

test.describe("contents list without script", () => {
  test.use({ javaScriptEnabled: false });
  for (const p of PLACES) {
    test(`${p.slug}: every contents link reaches a section on the page`, async ({ page }) => {
      await page.goto(`/places/${p.slug}/`);
      const targets = await page.locator(".place-rail-link").evaluateAll((links) =>
        links.map((a) => (a.getAttribute("href") ?? "").replace(/^#/, ""))
      );
      expect(targets.length).toBeGreaterThan(10);
      const missing = await page.evaluate((ids) => ids.filter((id) => !document.getElementById(id)), targets);
      expect(missing).toEqual([]);
      for (const group of await page.locator(".place-rail-group").all()) {
        expect(await group.locator(".place-rail-link").count()).toBeGreaterThan(0);
      }
    });
  }
});

// The scenario explorer was withdrawn from place pages on 14 December 2026; the alternatives
// are one table on the v8.1 methodology page. No place page may carry its markup or script.
test("no place page carries the scenario explorer", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep is enough");
  const dist = resolve("dist/places");
  expect(existsSync(dist)).toBe(true);
  const hits: string[] = [];
  let pages = 0;
  for (const slug of readdirSync(dist)) {
    const file = join(dist, slug, "index.html");
    if (!existsSync(file)) continue;
    pages++;
    const html = readFileSync(file, "utf8");
    for (const m of ["scenario-section", "Scenario explorer", "scenario-chart", "data-scenario"]) if (html.includes(m)) hits.push(`${slug}: ${m}`);
  }
  expect(pages).toBeGreaterThan(300);
  expect(hits).toEqual([]);
  expect(readdirSync(resolve("dist/_astro")).filter((f) => /ScenarioSelector|ProjectionAlternatives/.test(f))).toEqual([]);
  await page.goto("/places/burnley/");
  await expect(page.locator(".scenario-section")).toHaveCount(0);
});
