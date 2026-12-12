import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { scenarioExplorerEnabled } from "../src/lib/scenario-explorer";

// The scenario explorer reads a retired April 2026 cohort-component run that differs from
// the published Hamilton-Perry projection by more than 5 points in 228 of 296 places
// (11 December 2026). It stays off place pages until model v8.1, unless a build sets
// SCENARIO_EXPLORER=1. tests/place-lead-layout.spec.ts sweeps the built pages in CI.
const MARKERS = ["scenario-section", "Scenario explorer", "scenario-chart", "data-scenario"];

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
    const reads = src.split("\n").filter((l) => /scenarioSummaries\b/.test(l) && !/^import /.test(l.trim()));
    expect(reads.length).toBeGreaterThan(0);
    for (const line of reads.filter((l) => /\.areas\b/.test(l))) expect(line).toContain("scenarioExplorerEnabled()");
    expect(src).toMatch(/\{ScenarioSelector && areaScenarios && centralScenario && \(/);
    expect(src).not.toMatch(/^import ScenarioSelector/m);
    // The import sits behind the build time constant, so a default build drops it as dead code.
    expect(src).toMatch(/const ScenarioSelector = __SCENARIO_EXPLORER__ && scenarioExplorerEnabled\(\)/);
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
  expect(readdirSync(resolve("dist/_astro")).filter((f) => /ScenarioSelector/.test(f))).toEqual([]);
  });
});
