import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { disableMotion, stabilizePage } from "./layout-helpers";

// The v8.1 methodology page (src/components/methodology/MethodologyV81.astro), behind
// MODEL_V81=1. In CI the build has the flag off, so only the first test runs: the page
// is the v8.0 page. The rest run against a build with the flag on, on a candidate
// folder (or the fixture) and the ranges stand-in:
//
//   MODEL_V81=1 MODEL_V81_CANDIDATE=tests/fixtures/model-v81 \
//     PROJECTION_RANGES_DATA=tests/fixtures/projection-ranges.json npm run build
//   MODEL_V81=1 npx playwright test tests/methodology-v81-layout.spec.ts
//
// Mobile runs at 390 px (iPhone 13), desktop at 1440 px; each test runs in both schemes.

const ON = process.env.MODEL_V81 === "1";
const PATH = "/methodology/";
const STALE = "No out-of-sample validation beyond DfE school data";
const V81_SECTIONS = ["model", "data", "control-totals", "cap", "validation", "uncertainty", "correction", "adjustments", "alternatives", "migration-data", "reproducibility", "limitations", "evidence", "references"];
const overflow = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the default build is the v8.0 page", async ({}, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "one read is enough");
  test.skip(ON, "v8.1 switched on for this build");
  const file = resolve("dist/methodology/index.html");
  expect(existsSync(file)).toBe(true);
  const html = readFileSync(file, "utf8");
  expect(html).toContain("Out-of-sample forecast error, Census 2021 target, 285 areas");
  expect(html).not.toContain('id="correction"');
  expect(html).not.toContain("Model v8.1");
});

test.describe("methodology, model v8.1", () => {
  test.skip(!ON, "needs a build with MODEL_V81=1");

  for (const scheme of ["light", "dark"] as const) {
    test(`reads whole, passes axe and does not scroll sideways (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await stabilizePage(page);
      await page.goto(PATH);
      await disableMotion(page);
      await expect(page.locator("h1")).toHaveText("Methodology");
      for (const id of V81_SECTIONS) await expect(page.locator(`section#${id}`), id).toHaveCount(1);
      expect(await overflow(page)).toBeLessThanOrEqual(2);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test("drops the stale limitation and the simulation interval wording", async ({ page }) => {
    await page.goto(PATH);
    const text = await page.locator("main").innerText();
    expect(text).not.toContain(STALE);
    expect(text).not.toContain("Monte Carlo simulations with stochastic perturbation");
    expect(text).toContain("Model v8.1 covers all");
  });

  test("never states a level for London", async ({ page }) => {
    await page.goto(PATH);
    const london = page.locator("#uncertainty p", { hasText: "In London" });
    await expect(london).toHaveCount(1);
    expect(await london.innerText()).not.toMatch(/\d+ per cent/);
    const rest = await page.locator("#uncertainty p", { hasText: "Outside London" }).innerText();
    expect(rest).toMatch(/held the Census 2021 figure in \d+ per cent of areas/);
  });

  test("draws the back-test chart with its table and every table fits", async ({ page }) => {
    await page.goto(PATH);
    await expect(page.locator("#validation svg")).toHaveCount(1);
    const tables = page.locator("main table");
    expect(await tables.count()).toBeGreaterThanOrEqual(5);
    const wide = await tables.evaluateAll((ts) => ts.filter((t) => t.getBoundingClientRect().right > document.documentElement.clientWidth + 2).length);
    expect(wide).toBe(0);
  });
});
