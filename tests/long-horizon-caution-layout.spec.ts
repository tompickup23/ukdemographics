import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// The caution on Mixed and Other after 2041 (src/lib/long-horizon-caution.ts).

test("every built place page carries the caution exactly where a later year is shown", async ({}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one sweep is enough");
  const dist = resolve("dist/places");
  const years: Record<string, number> = {};
  for (const slug of readdirSync(dist)) {
    const file = join(dist, slug, "index.html");
    if (!existsSync(file)) continue;
    const html = readFileSync(file, "utf8");
    if (!html.includes('id="ethnic-composition"')) continue;
    const found = [...html.matchAll(/data-caution-years="([^"]*)"/g)].map((m) => m[1]);
    expect(found.length, slug).toBeLessThanOrEqual(1);
    const key = found[0] ?? "none";
    years[key] = (years[key] ?? 0) + 1;
  }
  // Once the UK release is on, the second figure runs to the last year in every council.
  const on = readFileSync(join(dist, "burnley", "index.html"), "utf8").includes("two-figures");
  expect(Object.values(years).reduce((t, n) => t + n, 0)).toBe(318);
  if (on) expect(Object.keys(years)).toHaveLength(1);
  else expect(years).toEqual({ "2051 2061": 304, "2051": 10, none: 4 });
});

test("the caution reads without script, and is absent where the years are withheld", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/places/burnley/");
  const note = page.locator("#ethnic-composition .projection-caution");
  await expect(note).toBeVisible();
  await expect(note).toContainText(/Mixed and Other shares for 2051(?:,| and) 2061/);
  await expect(note.getByRole("link")).toHaveAttribute("href", "/methodology/#limitations");
  await page.goto("/places/enfield/");
  await expect(page.locator(".projection-caution")).toHaveCount((await page.locator(".two-figures").count()) ? 1 : 0);
  await context.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe and width, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/places/burnley/");
    const results = await new AxeBuilder({ page }).include("#ethnic-composition .projection-caution").analyze();
    expect(results.violations).toEqual([]);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(2);
  });
}
