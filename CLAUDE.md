# UK Demographics — Claude Code Context

## Overview
Population data for every community. Ethnic projections, school data, housing demand, health and tenure by ethnic group, and per-constituency political mapping across **1,701 pages** in the sitemap: 318 local authority profiles, each with a population pyramid and a population change page (954) + 21 county profiles and 10 region pages, each with a population change page (62) + 632 UK constituencies + 21 findings + the homepage + 4 section indexes (`/places/`, `/places/counties/`, `/constituencies/`, `/findings/`) + 27 dashboard, hub and static pages (including `/migration/` and its six sub-pages, `/housing/tenure-by-ethnic-group/`, `/population-pyramids/`, `/population-change/` and `/releases/`). The build also writes 8 redirect stubs that stay out of the sitemap, so `find dist -name index.html | wc -l` returns 1,709. Counted on a `BUILD_OG=1` build of main at f1f6a60 (after PR 211) with the PR that hid the scenario explorer, 12 December 2026.

**Coverage counts come from `src/lib/coverage.ts`.** `PLACE_COUNT` (318) is derived from `ethnic-projections.json`, `PCON_COUNT` (632) from `pcon-dataset.json`, and `PCON_UNIVERSE` (650) is the size of the Commons. Never type a coverage count into copy: use `formatPlaceCount()` / `formatPconCount()`, or import the constants. `tests/coverage.test.ts` sweeps `src/` and `public/` and fails on any hard-coded `320`/`650` next to a coverage noun, excluding `src/data` and `src/lib/releases.ts` (verbatim history: the release entries, which `/releases/` and the RSS feed at `/feed.xml` both read). It also pins both counts, so a dataset change breaks the test and has to be an explicit decision. The 320 that was published in the nav and on `/compare/` predates the Barnsley and Sheffield duplicate-code fix of 29 Aug 2026; it is stale by exactly two. Recompute the page total with `find dist -name index.html | wc -l` after a build.

**Stack:** Astro 7 (`astro` ^7.4.7 in `package.json`), design tokens (Tailwind dropped 19 to 20 May 2026) and TypeScript. Inline SVG charts (no chart library).
**Hosting:** GitHub Pages only (NOT Cloudflare).
**Domain:** ukdemographics.co.uk.
**Data:** ONS Census 2021 tables held as committed JSON (TS012, TS029, RM134, RM043, RM192, RM021; the Nomis dataset API is not used since 12 October 2026, see below), DWP NINo + PIP (Stat-Xplore), ONS births, MHCLG CTB1, DfE School Census, ONS Open Geography Portal LAD24↔CTY24 + PCON24↔LAD25 crosswalks, UKE GE 2024 shares, Parliament Members API.

**Cross-repo data dependency (10 Aug 2026):** `scripts/transform/transform_asylum_bridge.py` reads `/Users/tompickup/asylumstats/data/raw/uk_routes/*.xlsx` directly off disk — a hardcoded absolute path, not an API. Local-only (not in CI); output gets committed. Only works on this Mac with `asylumstats` present at that exact path.

## Key surfaces

- `/places/<slug>/`: 318 LA profiles, 23 sections each. The scenario explorer (`ScenarioSelector.astro`, reading the retired April 2026 run in `scenario-summaries.json`) is off until model v8.1: `SCENARIO_EXPLORER=1` turns it on (`src/lib/scenario-explorer.ts`, and the `__SCENARIO_EXPLORER__` define in `astro.config.mjs`). Census tables wired from the committed JSON (TS029 English proficiency, RM134 tenure by ethnic group, RM043 health by ethnic group). District pages fall back to parent county for ASC with a clear caveat banner.
- `/places/counties/<county>/` and `/places/counties/` use published county Census rows, with complete district reconciliations. `npm run build` first verifies the pinned source and reconciliation evidence; do not refresh the reviewed manifest without checking the new source rows.
- `/constituencies/<slug>/` — 632 of the 650 UK PCONs (every seat in Great Britain; Ynys Môn was missing until 27 November 2026 because the slug rule in `build-pcon-dataset.mjs` dropped its accent), with sitting MP card, 2024 GE bar chart, PIP claimants, constituent LAs. Index at `/constituencies/`.
- `/national/` — Rebuilt with NINo 2002-2025 arc + births-by-COB 2008-2024 share charts (inline SVG). From 27 November 2026 it also carries the ONS provisional UK population estimate (`src/data/live/uk-provisional-estimate.json`, read through `src/lib/uk-provisional-estimate.ts`): one UK figure entered by hand from the November bulletin, with no breakdown below the UK, so it goes on no place page. Replace the whole file each November; `tests/uk-provisional-estimate.test.ts` checks the published parts add up.
- `/findings/`: 22 URLs in the sitemap (the index plus 21 Tom-voice pieces). Schema enum: `demographics | projections | fertility | schools | housing | health | migration | validation | crime | social-care | send` ("economy" is NOT valid).
- Dashboards: `/regional/` `/your-area/` `/pressure/` `/schools/` `/housing/` `/compare/`.
- `/data/` lists the CSV downloads: `/data/places/<slug>.csv` for each place, `/data/constituencies/<slug>.csv` for each constituency, `/data/pyramids/` per council, `/data/population-change/` per council, region and county, and `/data/places.csv`, `/data/sources.csv`, `/data/release-calendar.csv`, `/data/county-reconciliation.csv`, `/data/births-by-mothers-country-of-birth.csv`, `/data/tenure-by-ethnic-group.csv` and `/data/state-pension-paid-abroad.csv`. `/about/`, `/maps/` and the generated `/llms.txt` are also built.

## Map module (`src/lib/map/`, Oct 2026)

One SVG renderer for the web map (`inline`, 600-unit viewBox), county and regional desktop maps (`wide`, 1000-unit viewBox), share cards (`portrait`, `story`, `og`) and clip frames. `indicators.ts` is the registry (population change from MYE4, White British share from Census 2011 and 2021); projected years stay off unless `MAPS_PROJECTIONS=1`, which waits for model v8.1. `geo.ts` reads `data/geography/lad26-uk-bsc.geojson` (fetch script and source record beside it). `brand.ts` is shared with the OG route. `tests/map.test.ts` holds the QA gates (contrast, dashes, brand marks, values re-read from source, fixed classes). `node scripts/media/build-cards.mjs [--png --sheet]` sweeps every frame and template into `.cache/media/` (never committed). Eleven councils formed since 2011 have no 2011 figure in `ethnic-projections.json` (`baseline.year` is 2021); the maps read exact sums of their 2011 districts from `src/data/live/census-2011-successors.json`, built by `scripts/build/derive-census-2011-successors.mjs` from the held KS201EW extract. The plan and staging live in the Reports repo, `ukd-maps-2026-10-13/HANDOFF_UKD_Maps_Execution.md`.

## Age pyramids (`src/lib/age-pyramid.ts`, Nov 2026)

`/places/<slug>/population-pyramid/` (one per council) and the hub `/population-pyramids/` show population by single year of age and sex for every year from mid-2011, from ONS table MYEB1. Observed estimates only: no projection and no ethnicity dimension. `scripts/build/build-age-pyramids.mjs` builds `src/data/live/age-pyramids.json` from the 48.8 MB workbook held outside git (found through `data/model/INPUTS.json`, checked by sha256), so it runs locally and the output is committed. `AgePyramid.astro` draws the latest year at build time with mid-2011 as an outline; `public/scripts/age-pyramid.js` adds the year slider, play, share of population and the comparison outlines. `tests/age-pyramids.test.ts` checks every council-year against `population-estimates.json` (a different workbook and script), the mid-2025 bands against MYE2 and the median age against MYE6; `tests/age-pyramid-layout.spec.ts` covers the controls, no script and axe. The spec, the decisions taken and what is left (cohort follow, projected years after v8.1) are in `docs/product/age-pyramid-spec-2026-11-09.md`. Place pages link to their pyramid since PR 201 (10 December 2026).

## Population change (`src/lib/population-change.ts`, Nov 2026)

`/places/<slug>/population-change/` (one per council) and the hub `/population-change/` show births, deaths, moves within the UK, international migration and ONS's other term for every year from mid-2011, adding up exactly to the change in the estimate (register row R628). From table MYEB3 of the same held workbook: `scripts/build/build-population-change.mjs` writes `src/data/live/population-change.json` and refuses to write unless every council's parts add up in every year. Both charts are server-drawn SVG with tables, so nothing needs script. England and Wales is the sum of councils, so only its net UK flow is shown. `tests/population-change.test.ts` checks every council-year against `population-estimates.json`, the mid-2025 parts against MYE3, every label against every bar, and ONS quotes against its own notes; `tests/population-change-layout.spec.ts` covers no script, axe in both schemes and the download. Place pages link here since PR 201 (10 December 2026). Spec and decisions: `docs/product/population-change-spec-2026-11-11.md`.

## Moves in and out of the UK, and summed areas (`src/lib/migration-flows.ts`, `src/lib/change-areas.ts`, Dec 2026)

Every population change page also shows gross moves in from outside the UK and out of the UK since mid-2011, as counts and for every 1,000 residents beside the region and England and Wales (`MigrationFlows.astro`). Regions, Wales and county council areas have population change pages of their own at `/places/regions/<region>/population-change/` and `/places/counties/<county>/population-change/` (`PopulationChangeGroup.astro`), each the exact sum of its whole councils, with only the net UK flow shown. `/migration/by-region/` sets the regions on one scale. No new data: all of it is MYEB3 from `population-change.json`; the rate is the one figure worked out. `tests/migration-flows-by-area.test.ts` checks county, Wales and England sums against ONS's own rows in `population-estimates.json`. Regions go in ONS code order, never by value. Spec and decisions: `docs/product/arrivals-departures-by-area-spec-2026-12-02.md`.

## Area registry (`src/lib/areas/`, Dec 2026)

Every UK council and every larger area as a list of whole councils, independent of any dataset. `scripts/fetch/fetch-area-lookups.mjs` holds five ONS Open Geography lookups in `data/geography/lookups/` with their sha256; `scripts/build/build-area-registry.mjs` writes `src/data/lookups/area-registry.json` from them, from the 361 codes of the held May 2026 boundary file, and from two hand-held files (ceremonial counties, the Barnsley and Sheffield code aliases). `registry.ts` reads it: countries, regions, county council areas, metropolitan counties, combined authorities, police force areas, ceremonial counties for the 21 counties with a county council, and the unions England and Wales, Great Britain and the United Kingdom. `dataset-coverage.ts` reads `src/data/lookups/dataset-coverage.json`, which declares for every file in `src/data/live` its level and extent; `canReport()` refuses a figure for an area the file does not cover. `aggregate.ts` holds one rule per kind of measure (counts summed, shares recomputed from summed parts, medians from the publisher, service figures for the provider's area only) and refuses a total when any council has no figure. `tests/area-registry.test.ts`, `tests/dataset-coverage.test.ts` and `tests/area-aggregate.test.ts` check the registry against the regions and counties already published, every declaration against its file, and sums against ONS's own county and country rows. **No page reads the registry yet**: `site.ts` still takes its council list from `ethnic-projections.json` and each region from the Home Office file. A new data file needs a line in `dataset-coverage.json` or the test fails.

## CI / deploy

- GH Actions on `ubuntu-24.04` with Node 22 and Python 3.11: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/setup-python@v5` and `actions/upload-artifact@v7`; deploy uses `actions/upload-pages-artifact@v5` and `actions/deploy-pages@v4`.
- `npm test` (vitest) + `npm run check` (astro check, strict) + `BUILD_OG=1 npm run build` + Playwright (mobile + desktop chromium).
- `BUILD_OG=1` is set in both deploy.yml + site-checks.yml via `env:` block (PreToolUse security hook rejects inline `KEY=val` form). Iteration `npm run build` (without `BUILD_OG`) skips the ~340-card Satori pass.
- `Refresh data` cron runs Mondays 08:00 UTC. Wires six datasets with no API key: stop-and-search (data.police.uk), ONS births by parents' country of birth, UKHSA TB, MHCLG Council Taxbase, DHSC adult social care, and DfE SEN. Datasets that need DWP Stat-Xplore, Companies House or Land Registry secrets are still separate once those secrets are set.
- Site-checks.yml + deploy.yml are kept in lockstep — same step list.

## Rules

- **No AI tells, no hedging.** Findings use declarative voice. Numbers cross-reference the data files. Sources cited with exact NOMIS / ONS / DWP table.
- **Attribution in the footer only (15 Nov 2026).** The site footer (`BaseLayout.astro`, `MapLayout.astro`) says "An independent demographic research project by Tom Pickup", linked to tompickup.co.uk, which already lists the site as his. Nowhere else: page copy, privacy/terms/about, JSON-LD and OG cards keep "an independent demographic research project" + "© ukdemographics.co.uk". `tests/anonymity.test.ts` and `scripts/check/published-anonymity.mjs` enforce this, reading every file and page with the `<footer>` taken out. The `tompickup23` GitHub URLs in data sources are kept as functional links.
- **British English** throughout.
- **Mobile-first** — every chart `viewBox`-sized; no horizontal scroll allowed (Playwright enforces ≤2px tolerance).
- **NOMIS sub-level codes have a leading underscore** (`_1, _2, ...`). Don't assume bare digits.
- **ASC/SEND are upper-tier services.** Non-met districts (E07) fall back to parent county (E10) via `src/lib/area-hierarchy.ts`.
- **Findings collection schema is fixed** — see enum above. Build will fail fast if you use a new value.
- **Design tokens, no Tailwind.** Use `--space-*`, `--text-*`, `--accent`, `--status-*`, `--surface`, `--panel`, `--ink-*`, `--muted`, `--border*`, `--shadow*`, `--radius*`. Light mode via `@media (prefers-color-scheme: light)`. Hover backgrounds use `color-mix(in srgb, var(--accent) 8%, transparent)` so they adapt.
- **Components**: `StatCard.astro` for any new big-number or hero-stat surface and `RaceBar.astro` for a categorical share. CSS classes live in global.css (`.stat-card`, `.stat-card-row`, `.hero-race`). `HeroClock.astro`, `KpiCard.astro`, `TrendChart.astro`, `BenchmarkStrip.astro` and seven other components that nothing imported were removed on 10 December 2026 (R638); do not bring them back for new work.
- **Distributions**: `DistributionChart.astro` (binning in `src/lib/distribution.ts`, tests in `tests/distribution.test.ts`) draws how many councils fall in each range of one measure, with the counts in a table beneath. It names and orders no area, so it keeps to `tests/area-order.test.ts`; use it where a dashboard needs a chart of all councils. Text is 13 units on a 480-unit viewBox, 10 px on a 390 px phone.
- **OG cards on shared standard** with UKE + AS — dark gradient, 40×40 brand tile, hero block, single-line footer. Render pipeline: Satori → @resvg/resvg-js.
- **GH Pages, not CF.** Don't run a "remove oversized files" step pattern from AI DOGE.

## Refresh / rebuild scripts

| Script | Purpose | Cadence |
|---|---|---|
| `scripts/fetch/fetch-nomis-census.mjs` | TS029 + RM134 + RM043, formerly from the NOMIS dataset API. Stops before any request since 12 Oct 2026 (see below); the committed JSON is the record | Retired |
| `scripts/fetch/fetch-la-hierarchy.mjs` | District → county lookup from ONS Open Geography | Annual or after LGR events |
| `scripts/fetch/fetch-lad-successors.mjs` | LAD22 → LAD23 successor lookup from ONS Open Geography | After LGR events |
| `scripts/build/derive-census-english-successors.mjs` | Sums TS029 counts for the four April 2023 unitaries; runs on the committed JSON without a fetch | When the successor lookup changes |
| `scripts/model/sync_english_proficiency.mjs` | Rewrites `englishProficiency` + `currentProficiency` from the committed TS029 file | After a TS029 refresh |
| `scripts/fetch/fetch-stop-and-search.mjs` | data.police.uk monthly | Weekly via cron |
| `scripts/transform/transform_ons_ltim.py` | ONS net migration (LTIM) for `/migration/`, methodology and sources. By hand: download the newest workbook from the ONS dataset page, point `XLSX` at it, add its `RELEASE_NOTES` entry (the run stops without one), run with `uv run --with openpyxl python`, read the diff | Twice a year: late May and late November. Next release 27 May 2027 |
| `scripts/build/build-pcon-dataset.mjs` | Join UKE GE 2024 + crosswalk + PIP into per-PCON | When upstream changes |

**No Nomis dataset API (12 Oct 2026).** Nomis's robots.txt disallows `nomisweb.co.uk/api/` for all agents. Eight scripts that called it now stop at `refuseNomisDatasetApi()` (`scripts/lib/nomis-guard.mjs`) before any request, and print the raw files already held and the ONS download for the same table, where one is identified: `fetch-census-ethnicity`, `fetch-census-2001-ethnicity-age`, `fetch-census-2011-ethnicity-age`, `fetch-census-2011-migration`, `fetch-country-of-birth`, `fetch-econ-activity-passport`, `fetch-economic-data` and `fetch-nomis-census`. `tests/nomis-guard.test.ts` fails if any other file under `scripts/` mentions the dataset API, and runs each guarded script to show it exits before `fetch()`. A replacement fetch follows `scripts/fetch/fetch-ons-mye.mjs`.

Other Python transforms in `scripts/transform/transform_*.py` handle the NINo / PIP / payroll / births / TB / etc. pipelines. Most run manually because raw data is gitignored.

## Related projects

- **asylumstats.co.uk** — Asylum & immigration data (sister site, cross-linked footer + sister-pill in header). OG cards on shared standard.
- **ukelections.co.uk** — UKE (data source for 2024 GE shares + PCON↔LAD crosswalk; sister-pill + footer link). OG cards on shared standard.
- **burnleycouncil** — AI DOGE council transparency platform (different domain, different stack)

## Session memory

End-of-session state for the 19 May 2026 P0+P1+P2 sprint: `~/.claude/projects/-Users-tompickup-clawd/memory/session_19may_ukd_p0_p1_p2.md`. End-of-session state for the 19-20 May aesthetic + OG harmonisation: `session_19_20may_ukd_elevation_og_harmonisation.md`. P3 plan: `ukdemographics_p3_plan.md`.

## Cross-repo lessons (5 Jul 2026)

Hard-won gotchas for this site live in the clawd repo: `/Users/tompickup/clawd/docs/lessons/sister-sites.md` (deploy flows, CSP/Pagefind/Astro 6 gotchas, OG-card standard, em-dash sweep method) and `/Users/tompickup/clawd/docs/lessons/editorial-method.md` (fact-check protocol, factual anchors). Read the relevant one before major work, and append new lessons there, not here.
