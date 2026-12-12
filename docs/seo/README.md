# Search listings: baseline and the October 2026 listing test

Started 4 October 2026. The place pages rank on page one for population and demographics
queries and almost nobody clicks. This folder holds the baseline taken before any change, the
design of the test that changed the place listings, and its result. Arm B won, and since
2 November 2026 every place page uses its format (see "Result" below).

## Baseline, taken 4 October 2026

Source for every figure in this section: Google Search Console, property
`https://ukdemographics.co.uk/`, Performance report, search type Web, exported through the
Search Console interface on 4 October 2026. The files are in `baseline-2026-10/`.

| File | What it is |
|---|---|
| `pages-3m.csv`, `queries-3m.csv` | Pages and Queries tables, "Last 3 months" (data runs 19 August to 29 September 2026) |
| `pages-28d.csv`, `queries-28d.csv` | The same tables for "Last 28 days" (2 to 29 September 2026). These are the control numbers. |
| `chart-*.csv`, `countries-*.csv`, `devices-*.csv`, `filters-*.csv` | The rest of each export, kept unedited |
| `index-not-indexed-2026-10-04.csv` | The Page indexing report's "Page with redirect" and "Not found (404)" lists, copied from the drilldown pages the same day |

Search Console caps a table export at 1,000 rows. Both Pages exports hit the cap, so pages
with the fewest impressions are missing from them; the totals below come from the Chart file,
which is not capped. Every place page is in both exports.

**Whole property, 19 August to 29 September 2026** (`chart-3m.csv`): 960,047 impressions,
3,784 clicks, a click rate of 0.4% and an average position of 8.6.

**Click rate by page** (`pages-3m.csv`):

| Page | Impressions | Clicks | Rate |
|---|---:|---:|---:|
| /your-area/ (postcode tool) | 2,444 | 164 | 6.7% |
| /constituencies/holborn-and-st-pancras/ | 2,820 | 68 | 2.4% |
| /findings/birmingham-demographic-transformation/ | 15,259 | 186 | 1.2% |
| /places/newcastle-upon-tyne/ | 22,209 | 53 | 0.2% |
| /places/manchester/ | 19,555 | 39 | 0.2% |

**Click rate by section** (`pages-3m.csv`, summed by first path segment):

| Section | Impressions | Clicks | Rate |
|---|---:|---:|---:|
| /places/ (all paths) | 828,265 | 2,683 | 0.32% |
| /constituencies/ | 63,692 | 317 | 0.50% |
| / (home) | 34,743 | 166 | 0.48% |
| /findings/ | 30,808 | 368 | 1.19% |
| /your-area/ | 2,446 | 164 | 6.70% |

**Queries** (`queries-3m.csv`): "slough demographics 2026" drew 8 clicks from 45 impressions;
"isle of wight population", a query Google answers on the results page, drew 4 from 2,625.

The Reports-session review that prompted this work also recorded Cloudflare Web Analytics for
the 30 days to 3 October 2026 (11,190 page loads, 7,470 visits, 66% from Great Britain). Those
figures were not re-checked here.

### Index report, 4 October 2026

- **15 "Page with redirect"**: every one is a section URL without its trailing slash
  (`/your-area`, `/findings`, `/places/barking-and-dagenham` and so on). GitHub Pages redirects
  these to the slash form, which is the canonical. They are not stale slugs. This note first said
  no internal link used the slashless form; that was wrong. Fourteen of the header menu links in
  `src/components/SiteHeader.astro` had no trailing slash and redirected on every click, on every
  page. They were fixed on 2 November 2026, and `tests/site-metadata.test.ts` now checks them.
- **8 "Not found (404)"**: seven Scottish and Northern Irish council pages the site no longer
  builds (Belfast, Glasgow City, Aberdeenshire, City of Edinburgh, Derry City and Strabane,
  Antrim and Newtownabbey, Perth and Kinross; last crawled 23 to 31 May 2026) and
  `/places/regions/unknown/`, left from before the Barnsley and Sheffield code fix. These are
  stale, and the areas have no page to redirect to, so a 404 is the correct status. The site had
  no 404 page; `src/pages/404.astro` now sends readers to the postcode tool, the place profiles,
  the constituencies and the findings, and keeps the 404 status.

## Diagnosis

Every place listing led with "White British X% (2021) to Y% (2051 projected)", the title
repeated the population Google's knowledge panel already shows, and the first visible sentence,
which Google uses when it rewrites a description, said "Already below a White British majority"
or named the crossing year. The listing gave away the two facts the page is distinctive for, to
an audience of students, movers, officers and journalists, many of whom read an ethnicity-led
snippet as a campaign site. Constituency pages, with a neutral description, convert at about
1.6 times the rate of place pages, and the postcode tool at about twenty times.

## The test

Three arms on the place pages, assigned by a hash of the page slug.

| Arm | Title | Description | First visible sentence |
|---|---|---|---|
| Control | As before: `{Area} demographics: {n}k population (2021 Census)` | As before: population, White British 2021 to 2051 | As before |
| A, breadth, no number | `{Area} demographics: population, ethnicity, arrivals, housing and projections to {horizon}` | What the page covers and where it comes from; no group named, no percentage | A neutral summary of the same shape |
| B, as A with the data year | `{Area} demographics {year}: population, ethnicity and projections to {horizon}` | Says when the profile was updated and that the population is the Census count | The same, with the update month |

Every year in the copy is read from the data: the Census year from the projection base, the
horizon from the plausibility guard (the furthest publishable year, capped at 2051, so Enfield
reads "projections to 2041"), the arrivals start year from the NINo series and arm B's year and
month from the projection file's `lastUpdated`. The copy is built in `src/lib/search-listing.ts`;
a topic is only listed when its section renders for that area.

For A and B the White British trajectory sentence, the crossing year and the hero stat stay on
the page directly below the summary, as before. The Dataset structured data takes the meta
description, so it follows the arm.

### Assignment

`src/lib/listing-arm.ts`. Take the slug (the path segment after `/places/`), hash it with
32-bit FNV-1a (offset basis `0x811c9dc5`, prime `0x01000193`, XOR then multiply, per character),
and take the result modulo 3: 0 is control, 1 is arm A, 2 is arm B. No salt. Worked example:
`birmingham` hashes to `0xd4ab7d67`, which is 2 modulo 3, so arm B.

The full list is `listing-arms-2026-10.csv` (slug, area code, name, region, hash, remainder,
arm). It is now a historical record: `tests/listing-arm.test.ts` checks every row against the
hash rule and never regenerates it. While the test ran, each live page carried its arm as
`data-listing-arm` on the header block; that attribute went with the rollout.

### Baseline by arm

From `node scripts/seo/ctr-by-arm.mjs <export>`:

| Arm | Places | 3 months: clicks / impressions | Rate | 28 days: clicks / impressions | Rate |
|---|---:|---:|---:|---:|---:|
| Control | 111 | 822 / 233,748 | 0.352% | 559 / 161,891 | 0.345% |
| A | 102 | 929 / 276,913 | 0.335% | 661 / 202,213 | 0.327% |
| B | 105 | 910 / 309,442 | 0.294% | 675 / 231,606 | 0.291% |

The arms do not start level. A hash does not stratify by page size, and arm B holds several of
the largest pages (Birmingham and Newcastle upon Tyne among them). Compare each arm's change
against its own baseline, not the raw rates against each other.

### Changes that apply to every arm

These went out in the same release and affect control as much as A and B, so they move the
baseline but not the comparison.

1. **Sitemap lastmod** for place, region and constituency pages: the later of the data release
   behind them (the projection file's `lastUpdated`, or the constituency dataset's
   `generatedAt`) and the last commit to the template and copy code. The commit date is what
   stands in for a build date: a raw build date would stamp all of these pages on every deploy,
   and the deploy job sends every URL with today's lastmod to IndexNow. Both workflows now check
   out full history so the commit date is real; a shallow clone falls back to the data date.
2. **A direct-answer paragraph** at the top of each place page, 64 to 82 words across the 318
   areas: the Census population and its change since 2011, the three largest ethnic groups with
   shares, and the projection's three largest groups at the horizon year, with the model name,
   version and inputs read from the projection file. `tests/search-listing.test.ts` checks the
   length and that every number in it is in the data files. The eleven unitaries formed after
   2011 have no 2011 figure on their boundaries in the data, and the paragraph says so.
3. **A "look up your postcode" line** under that paragraph, and **related findings** (those
   naming the area, then its region, then the newest on composition and migration) below the
   key figures.
4. **Constituency pages**: a description that says what is on the page, an Open Graph card
   (the winner's vote share), and BreadcrumbList, AdministrativeArea and Dataset structured data.
5. **Region pages**: arm A's treatment (breadth title and description, no group or share in the
   listing).
6. **A 404 page**, see the index report above.

## Measuring

Four weeks after deploy, export the Pages table for the 28 days after the deploy date through
Search Console, save it here as `after-2026-11/pages-28d.csv`, and run:

```
node scripts/seo/ctr-by-arm.mjs docs/seo/after-2026-11/pages-28d.csv
```

- Deploy date: 4 October 2026 (PR #68 merged to main). Re-measure on or after 1 November 2026, using the 28 days from 4 to 31 October 2026, and check the deploy run succeeded on that date before counting from it.
- Exclusions (12 October 2026): the Census Mixed/Black fix (PR 73) changed the direct-answer
  paragraph on 15 place pages, five in each arm, mid-window. They are listed in
  `docs/seo/listing-test-exclusions-2026-10.csv` and `ctr-by-arm.mjs` drops them from every arm by
  default (`--include-excluded` keeps them). The same day's data refreshes (TB, SEND, Council
  Taxbase, schools, payroll, crime, births) changed place-page body text and sitemap `lastmod` on
  every page, equally across arms, but no title, meta description or direct answer. Compare
  the arms with each other, not with the September baseline alone, and note any crawl jump
  after 12 October.
- Two-model spread (12 October 2026): the cohort-component re-run changed the spread in the
  two-model comparison's body text on 260 place pages and removed the comparison from the 49
  pages whose projections come from an earlier run (20 control, 10 arm A, 19 arm B). No title,
  meta description or direct answer changed on any of the 318 pages (checked against a build of
  main).
- Decide on clicks per impression, not clicks. Record average position by arm too, because a
  listing change can move ranking.
- If one arm wins, roll it to every place in a follow-up PR and record the result here.
- If Google rewrites the descriptions anyway, say so, and compare the rewritten snippets by arm
  from 20 screenshots taken through Chrome.

## Result

Measured 2 November 2026. Arm B won.

**Data.** Google Search Console, ukdemographics.co.uk, Performance, Pages, web search, 4 to 31
October 2026, read by hand in the Search Console web interface. The full table had 1,000 rows
summing to 4,534 clicks, matching the property total of 4.53k, so no page was cut off. The 319
place-page rows are in `after-2026-11/place-pages-2026-10-04_to_2026-10-31.csv`.

**Method.** `node scripts/seo/ctr-by-arm.mjs <export>` (repo at origin/main of 28 October
2026), which drops the 15 pages in `listing-test-exclusions-2026-10.csv`. Baseline is the same
script on `baseline-2026-10/pages-3m.csv`. Re-running the script on the committed place-page
file on 2 November 2026 gives the same clicks, impressions and rates.

| Arm | Pages | Clicks | Impressions | Clicks per impression | Baseline (3 months to 3 Oct) |
|---|---:|---:|---:|---:|---:|
| Control | 106 | 485 | 136,814 | 0.354% | 0.350% |
| A (breadth, no number) | 97 | 813 | 165,790 | 0.490% | 0.334% |
| B (breadth plus data year) | 100 | 1,409 | 228,065 | 0.618% | 0.292% |

**Robustness.** Without each arm's three highest-click pages: control 0.376%, A 0.480%, B
0.621%. Median page rate among pages with 500 or more impressions: control 0.384% (63 pages),
A 0.483% (73), B 0.657% (68). B started lowest and finished highest; control did not move.

Average position by arm was not recorded in this measurement.

**Rollout, 2 November 2026.** Every place page now takes arm B's title, description and
opening sentence from `buildPlaceListing` in `src/lib/search-listing.ts`. The control copy is
gone from the template. `src/lib/listing-arm.ts` and `listing-arms-2026-10.csv` stay as the
record of the assignment, and `ctr-by-arm.mjs` still splits a later export by the former arms.

**Next.** Re-measure four weeks after the rollout deploys: the former control and A pages
should move towards B's rate. Leading with the ONS mid-year estimate instead of the 2021 Census
count is a separate change, to test after this one.

## T08 re-measure clock

- Clock start: 5 November 2026. PR 146 (population first homepage and place answer box, R359)
  merged to main at 10:06 UTC as `b610709e`; its deploy run (42007978427) succeeded at 10:17
  UTC the same day. From that date every place page opens its answer box with the ONS mid-2025
  estimate (table MYE4, published 29 July 2026) ahead of the 2021 Census count.
- Window: the 28 days from 6 November to 3 December 2026, four weeks from 146's deploy (Reports
  `Website_Audits/Project_Plans_2026-11-04.md` section 5). Read on or after 5 December 2026, once
  Search Console has the last day, and before the due date of 16 December 2026 (register R381,
  Traffic/seo/tasks.csv T08). Same method as the result above: the Pages export split by the
  former arms with `ctr-by-arm.mjs`, deciding on clicks per impression and recording average
  position by arm.
- Changes inside the window to note before counting: PRs 148, 143, 144 and 147 (neighbour links,
  density and median age, schema and the plain name under the H1, the cite block) change place
  page body text after 5 November. None changes a place page title or meta description; 144
  changes the hub pages' titles and descriptions, which sit outside the arm split. Record each
  one's deploy date here when it lands.
- Deployed inside the window: PR 148 (neighbour links, related findings, /about/), merged
  `c0b7479a`, deploy run 42011618134 green at 10:44 UTC on 5 November 2026.
- The rest, from `gh pr view` and `gh run list` on 18 November 2026, in order of merge except PR 163, the last. Deploy runs end at the
  UTC time given; a cancelled run is covered by the next green one, which carries its commit.
  - PR 143 (density and median age, place page body): merged `7dac38a4`, run 42015262193 green
    at 11:12 UTC on 5 November.
  - PRs 144 and 147 (schema, the plain name under the H1, the cite block; hub titles and
    descriptions): merged `1b02f328` and `66e397d3`; 144's own run was cancelled, and run
    42042027389 for `66e397d3` carried both, green at 14:18 UTC on 5 November.
  - PR 158 (age pyramids): merged `7aa37109`, run 42792135346 green at 09:50 UTC on 10
    November. It adds 318 addresses under `/places/<slug>/population-pyramid/` and changes no
    place page; `ctr-by-arm.mjs` counts exact place addresses, so they fall outside the arms.
  - PR 160 (postcode line under each search box): merged `1482abd0`, run 42994861405 green at
    09:35 UTC on 11 November. It touches no place page file.
  - PR 161 (phone overflow, spacing before links in the shell): merged `d630175b`, run
    43019654913 green at 12:35 UTC on 11 November. Shell change on every page.
  - PR 162 (contrast tokens and label ink, `global.css`): merged `9f7192f3`, run 43021863468
    green at 12:51 UTC on 11 November. Colours on every page; no text change.
  - PR 167 (footer line on Cloudflare Web Analytics, dashboards, constituency pages): merged
    `7cc09c10`, run 43701022152 green at 10:06 UTC on 15 November. Footer text on every page.
  - PR 169 (footer names the publisher): merged `8506aebc`, run 43764035285 green at 21:43 UTC
    on 15 November. Footer text on every page.
  - PR 163 (population change): merged `16259904`, run 44324569980 green at 14:49 UTC on 18
    November. It adds 318 addresses under `/places/<slug>/population-change/` and the hub
    `/population-change/`, and changes no place page; like the pyramids, they fall outside the arms.
  - The weekly data refresh of 16 November (`c1ee115`, run 43927316550, 18:29 UTC) changed
    stop and search and SEN data only.
- After that list, from `gh run list` on 27 November 2026 (no other deploy run between 18 and 27 November):
  - PR 170 (this log, docs only): merged `e83645ed`, run 44337961955 green at 15:57 UTC on 18
    November. No page changes.
  - PR 173 (releases feed and the releases page, R950): merged `a086296b`, run 45996725907
    green at 12:26 UTC on 27 November. It adds `/feed.xml`, brings `/releases/` up to date and
    puts one feed link tag in the head of every page, place pages included. No place page
    title, meta description or body text changes.
  - PR 174 (this log, docs only): merged `246ec9a4`, run 46021354058 green at 15:16 UTC on 27
    November. No page changes.
  - PR 176 (the ONS provisional UK population for mid-2026 on `/national/`, R951): merged
    `06d4059a`, run 46043612420 green at 17:54 UTC on 27 November. It changes `/national/`,
    `/releases/` and `/feed.xml` only. No place page changes; `/places/burnley/` read live
    after the deploy does not carry the figure.
  - PR 177 (this log, docs only): merged `b01bcb7c`, run 46068772355 green at 21:31 UTC on 27
    November. No page changes.
  - PR 183 (net migration, ONS year ending June 2026): merged `71d5266d`, run 46771726331
    green at 23:52 UTC on 1 December. It changes `/migration/`, `/methodology/` and
    `/sources/` only. No place page changes.
  - 3 December, the last day of the window: PRs 182 and 181 (workflow action versions), then
    184, 185, 188 and 189 (data files, scripts, tests and the fiscal ledger library; no page
    imports any of them). Merged `d41f867e`, `6efc850c`, `600239e5`, `959bc4d2`, `4fc42339`
    and `470f68d3`. Run 47007482355 (`6efc850c`) green at 01:12 UTC and run 47009815587
    (`470f68d3`) green at 01:37 UTC; the runs between were cancelled by the next merge. No
    rendered page changes; `/`, `/places/burnley/` and `/migration/` read live after the
    last deploy.
  - PR 195 (this log, docs only): merged `202083e9`, run 47016568929 green at 02:17 UTC on 3
    December. No page changes.
  - PR 186 (the finding `/findings/fiscal-estimates-one-basis/`) and PR 187 (the new page
    `/migration/arrivals-and-departures/`, with entries in `/migration/`, site search, the
    sitemap and `llms.txt`): merged `88e6d889` and `6b90e8f2`. Run 47081139633 (`6b90e8f2`)
    green at 10:11 UTC on 3 December; the run for `88e6d889` was cancelled by it. No place page
    changes; `/places/burnley/` read live after the deploy carries no link to the new page.
- None of these changes a place page title or meta description, and each change after 5
  November reached every arm alike. Read the arms as planned and report these dates beside
  the result.

## T08 result

Measured 10 December 2026. The former arms have converged: the former control and A pages
moved up to and past B's rate, as the 2 November result said they should once every place
page carried arm B's listing.

**Data.** Google Search Console, URL-prefix property `https://ukdemographics.co.uk/`,
Performance, web search, Pages, custom range 6 November to 3 December 2026, filtered with the
regex `^https://ukdemographics\.co\.uk/places/[^/]+/$` (place pages only, so the 1,000 row cap
on the unfiltered table cannot cut any off). Read by hand in the Search Console web interface
on 10 December 2026. The filter returned 320 rows (318 place pages, `/places/counties/` and a
stray `/places/isles-scilly/` with one impression) summing to 4,725 clicks and 732,501
impressions, matching the filtered totals on the report's cards (4.73k and 733k). The rows,
with average position, are in `after-2026-12/place-pages-2026-11-06_to_2026-12-03.csv`.
There is no Domain property (`sc-domain:ukdemographics.co.uk` returned no access), which is
one of R381's open items.

**Method.** `node scripts/seo/ctr-by-arm.mjs docs/seo/after-2026-12/place-pages-2026-11-06_to_2026-12-03.csv`,
which drops the 15 pages in `listing-test-exclusions-2026-10.csv`, as on 2 November. Average
position by arm is the impression-weighted mean of the page positions in the same file.

| Former arm | Pages | Clicks | Impressions | Clicks per impression | 4 to 31 October | Average position |
|---|---:|---:|---:|---:|---:|---:|
| Control | 106 | 1,252 | 197,559 | 0.634% | 0.354% | 7.43 |
| A (breadth, no number) | 97 | 1,444 | 214,870 | 0.672% | 0.490% | 7.20 |
| B (breadth plus data year) | 100 | 1,881 | 296,469 | 0.634% | 0.618% | 7.05 |
| All three | 303 | 4,577 | 708,898 | 0.646% | 0.510% | |

**Robustness.** Without each arm's three highest-click pages: control 0.649%, A 0.653%, B
0.600%. Median page rate among pages with 500 or more impressions: control 0.604% (82 pages),
A 0.676% (76), B 0.630% (78). With the 15 excluded pages kept: control 0.630%, A 0.672%, B
0.636%.

**What this does and does not show.** Every place page has carried the same listing since PR
130 (arm B's title, description and opening sentence, merged 3 November 2026) and PR 146 (the
mid-2025 estimate first in the answer box, deployed 5 November), so the arms are no longer a
test: the former arms' convergence is the expected sign that the rollout reached every page.
The rise across all place pages, from 0.510% in October to 0.646%, covers both changes and a
different four weeks of the year, so it cannot be credited to either change alone. The body
changes listed under the T08 clock reached every arm alike, and none changed a place page
title or meta description.

**Next.** The population first listing is now the baseline. The place page changes held for
this read (R357, R618, R624 and the place page links) can go ahead; measure the next listing
change against this table.
