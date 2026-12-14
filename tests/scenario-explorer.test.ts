import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { scenarioExplorerEnabled } from "../src/lib/scenario-explorer";

// The scenario explorer stays off place pages until model v8.1 is published, unless a
// build sets SCENARIO_EXPLORER=1 (src/lib/scenario-explorer.ts). Its data and the
// consistency rule are tested in tests/projection-scenarios.test.ts.
// tests/place-lead-layout.spec.ts sweeps the built pages in CI.
const MARKERS = ["scenario-section", "Scenario explorer", "scenario-chart", "data-scenario", "The same model with one setting changed"];

describe("scenario explorer flag", () => {
  it("is off unless SCENARIO_EXPLORER=1", () => {
    const was = process.env.SCENARIO_EXPLORER;
    try {
      delete process.env.SCENARIO_EXPLORER;
      expect(scenarioExplorerEnabled()).toBe(false);
      process.env.SCENARIO_EXPLORER = "true";
      expect(scenarioExplorerEnabled()).toBe(false);
      process.env.SCENARIO_EXPLORER = "1";
      expect(scenarioExplorerEnabled()).toBe(true);
    } finally {
      if (was === undefined) delete process.env.SCENARIO_EXPLORER;
      else process.env.SCENARIO_EXPLORER = was;
    }
  });

  it("the place page reads the scenario data only through the flag", () => {
    const src = readFileSync(resolve("src/pages/places/[slug].astro"), "utf8");
    // The retired April 2026 file is no longer read anywhere on the page.
    expect(src).not.toContain("scenario-summaries");
    expect(src).not.toMatch(/^import .*(ProjectionAlternatives|projection-scenarios)/m);
    // The component and its reader sit behind the build time constant, so a default build drops both.
    expect(src).toMatch(/const ScenarioSelector = __SCENARIO_EXPLORER__ && scenarioExplorerEnabled\(\)\s*\? \(await import\("..\/..\/components\/ProjectionAlternatives.astro"\)\)/);
    expect(src).toMatch(/const scenarioView = ScenarioSelector\s*\? \(await import\("..\/..\/lib\/projection-scenarios"\)\)\.alternativesFor\(area\.areaCode\)/);
    expect(src).toMatch(/\{ScenarioSelector && scenarioView && \(/);
    const config = readFileSync(resolve("astro.config.mjs"), "utf8");
    expect(config).toContain('__SCENARIO_EXPLORER__: JSON.stringify(process.env.SCENARIO_EXPLORER === "1")');
  });

  // Local check after `npm run build`; CI builds after vitest, so the Playwright sweep covers it there.
  const dist = resolve("dist/places");
  it.skipIf(!existsSync(dist) || scenarioExplorerEnabled())("no built place page carries the explorer", () => {
    const hits: string[] = [];
    for (const slug of readdirSync(dist)) {
      const file = join(dist, slug, "index.html");
      if (!existsSync(file)) continue;
      const html = readFileSync(file, "utf8");
      for (const m of MARKERS) if (html.includes(m)) hits.push(`${slug}: ${m}`);
    }
    expect(hits).toEqual([]);
  expect(readdirSync(resolve("dist/_astro")).filter((f) => /ScenarioSelector|ProjectionAlternatives/.test(f))).toEqual([]);
  });
});
