# Arrivals and departures by area, and regions and counties as sums: spec and decisions, 2 December 2026

Built from `research_E_regional_and_improvements.md` (Reports, `Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02/`), item 2 ("council arrivals and departures, from data already held") and the first half of item 3 (a regional page), together with the item left open in `population-change-spec-2026-11-11.md` ("counties and regions as exact sums of whole councils: no gate").

## What it is

- **Moves in and out of the UK on every population change page** (318 councils and England and Wales): the two gross flows for every year from mid-2011 as counts, and for every 1,000 residents beside the council's region and England and Wales.
- **A population change page for each region of England, for Wales and for each county council area** (10 and 21 pages), at `/places/regions/<region>/population-change/` and `/places/counties/<county>/population-change/`, each with a CSV under `/data/population-change/regions/` or `/counties/`.
- **`/migration/by-region/`**: every region on one scale, the latest year as a table that adds up to England and Wales, how many councils fall in each range of the two rates, HMRC's payrolled employments by nationality group and region, and links to every area's page.

## Data

No new data and no download. Every count is ONS table MYEB3, already in `src/data/live/population-change.json`. The payroll table is `payroll-by-region-industry.json` (HM Revenue and Customs), already held and already used on place pages.

- A region or county is the plain sum of its whole councils (`sumChange` in `src/lib/population-change.ts`; membership in `src/lib/change-areas.ts`, from the same region names and county lookup the site already uses).
- `tests/migration-flows-by-area.test.ts` checks the sums against figures ONS itself publishes, held in `population-estimates.json` from a different workbook: every county's population in every year and its latest parts; Wales the same; the nine regions together against England. The ten areas' international moves add up to England and Wales in every year. ONS's own region rows are not held, so a single English region is checked only through those totals.
- The one figure worked out here is the rate: moves in the twelve months divided by the population at the start of them, times 1,000, to one decimal place. Both inputs are published; the page says the rate is worked out here.

## Decisions and what each rests on

1. **A section on the existing page, not 318 new pages.** The council population change page already tables gross international moves. A second set of council pages would repeat it, so the flows are a section there.
2. **Rates beside counts.** A count cannot be read across a district and a region. The rate puts them on one scale; the denominator is the start of year population, which the same table gives.
3. **Net UK moves only for a summed area.** The summed in and out moves include every move between two of the area's councils. Only the difference crosses its boundary, so the pages and the CSV give the difference, as England and Wales already did.
4. **No interval for a sum.** ONS publishes no confidence interval for a region or county built this way, so the section on certainty is left off those pages and a note says why.
5. **Order.** Regions in ONS code order, counties and councils A to Z. The distribution charts count councils and name none. Nothing is ordered by a value (`tests/area-order.test.ts`).
6. **Two lines told apart without colour.** The area is a solid line and England and Wales a dashed one, each with a written value at its end; the comparison value carries the label "E&W", which the key spells out.
7. **Round axis tops.** The smallest of 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a power of ten at or above the largest value, so a line is not flattened by an axis twice its height.
8. **Words.** "Moves in from outside the UK" and "moves out of the UK", after ONS's "originating from outside the UK" and "terminating outside the UK". Moves, not people.
9. **Place, region and county pages are not touched.** The search read falls on or after 5 December 2026. The new pages are linked from the population change hub, the council population change pages, `/migration/` and `/migration/by-region/` only.
10. **The mid-year figures are not the UK net migration figure.** They cover England and Wales to 30 June 2025; the page says so and links to `/migration/`.

## Left to do

- Links from the region, county and place pages: after the 5 December 2026 search read.
- A link from `/migration/arrivals-and-departures/` once PR 187 is on main.
- A release entry at merge.
- Regional spend beside the payroll table (HM Treasury Country and Regional Analysis): needs a fetch, and the caveat that the spend is not split by nationality.
- Council cash lines (grant against Revenue Outturn): after the 10 December 2026 release.
