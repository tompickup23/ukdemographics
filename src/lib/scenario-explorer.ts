/**
 * The scenario explorer on place pages. Until 14 December 2026 it read
 * scenario-summaries.json (written by scripts/model/build_scenario_summary.mjs from the
 * cohort-component run's projections.json, generated 14 April 2026): a 3 by 3 grid of
 * fertility and migration scenarios from a model the site no longer publishes. On
 * 11 December 2026 its central scenario differed from the published Hamilton-Perry
 * projection by more than 5 percentage points in 228 of the 296 places it covered.
 *
 * It is now ProjectionAlternatives.astro, reading projection-scenarios.json
 * (src/lib/projection-scenarios.ts): the central projection beside runs of the same model
 * with one setting changed, whose central line equals the central projection exactly.
 * The file comes from the v8.1 run (scripts/model/build_projection_scenarios.mjs); until
 * the publishing run, a flagged build names a candidate folder with MODEL_CANDIDATE.
 *
 * SCENARIO_EXPLORER=1 turns it on. Off by default, following MAPS_PROJECTIONS in
 * src/lib/map/indicators.ts. astro.config.mjs also writes the flag into the code as
 * __SCENARIO_EXPLORER__, so with it off the component's import is dropped as dead code:
 * no explorer markup, data, script file or CSS is built.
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
