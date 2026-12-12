/**
 * The scenario explorer on place pages (ScenarioSelector.astro) reads
 * scenario-summaries.json, a cohort-component run retired in April 2026. On 11 December
 * 2026 it differed from the published Hamilton-Perry projection by more than 5 percentage
 * points in 228 of the 296 places it covered, so it is hidden until model v8.1 ships.
 *
 * SCENARIO_EXPLORER=1 turns it back on. Off by default, following MAPS_PROJECTIONS in
 * src/lib/map/indicators.ts. astro.config.mjs also writes the flag into the code as
 * __SCENARIO_EXPLORER__, so with it off the component's import is dropped as dead code:
 * no explorer markup, data, script file or CSS is built. The data file and the component stay in the repo.
 */
export const scenarioExplorerEnabled = (): boolean => process.env.SCENARIO_EXPLORER === "1";

declare global {
  /**
   * Written in at build time by astro.config.mjs from SCENARIO_EXPLORER, so a build
   * with the flag off drops the component's import as dead code and emits no script
   * file or CSS for it. Read on place pages beside scenarioExplorerEnabled().
   */
  const __SCENARIO_EXPLORER__: boolean;
}
