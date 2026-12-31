# The first UK release: the contract for the build sessions

**Status: draft for the owner. Nothing here is published and no page changes with it.** Written on 31 December 2026, before Scotland's scored run, from the code at `a0d1a4f`. Every session in section 7 builds against this note and `src/lib/uk-projection-types.ts`, not against another session. A change to either goes through the manager session.

It rests on decisions already made in `UK_HORIZON_DESIGN.md` (two figures), `UK_BACKTEST_CRITERIA.md` (Wales control, ranges), `SCOTLAND_RESULT_TEMPLATE.md` (words for each result) and `NI_BACKTEST_RESULT.md`. Where this note and one of those differ, that one holds, except where section 8 asks the owner to settle it.

"Published figure" is the site's own (each group keeps growing at the same rate). "Second figure" is the one beside it (each group keeps adding the same number of people, called GM in the model notes).

## 1. The outcomes this must cover

Two answers come from Scotland's one run: how the published rule did, and whether the second rule was within tests 1 to 3.

| Case | Published rule | Second rule | Scottish councils | Second figure | Great Britain and UK by group |
|---|---|---|---|---|---|
| A | passes 1 to 4 | within | both figures, ranges with no level | shown everywhere | all four years, if every area has a figure |
| B | passes 1 to 3, fails 4 | within | both figures, no range | shown everywhere | as A |
| C | passes 1 to 3 or 1 to 4 | outside | published figure only | **dropped in every nation** | Great Britain while no published figure is stopped, then "areas shown". UK 2031 only |
| D | fails | within | none; census counts and the failure are shown | shown for England and Wales and Northern Ireland | none |
| E | fails | outside | none, as D | **dropped in every nation** (section 8, question 1) | none |

* **On hold** (the independent rebuild does not match): no UK release. It is not a case to publish.
* **In C and E,** the 7 council-years named in section 3 are blank as well as the 18 withheld today, and Northern Ireland stops at 2031.
* **In every case** total population is shown for the UK, Great Britain and each nation, from ONS, because it rests on no model result.
* **The second rule recommended as the next model** changes nothing in this release. It becomes a later version (section 2.7).

The case is worked out by the publish script from the committed result records. Nobody types it.

## 2. The published data files

### 2.1 Decision: Scotland and Northern Ireland do not join `ethnic-projections.json`

| File in `src/data/live/` | Holds | In every case? |
|---|---|---|
| `ethnic-projections.json` | the 318 councils of England and Wales, published figure, as now | yes |
| `projections-second.json` | the second figure, every area that has one | yes; `areas` empty when dropped |
| `uk-projections.json` | the result for each nation, Scottish councils, Northern Ireland, every total, ONS populations | yes; Scottish councils absent in D and E |

Why not one file:

* **Sister sites would go wrong silently.** Asylum Stats reads every key of `areas` with no country filter and pins 318 in its tests. Its counts of councils would change on the next sync.
* **318 is the meaning of the file here too.** `PLACE_COUNT` is its number of keys, `coverage.ts` stops the build if 318 and 43 do not make the registry's 361, and `publish_v81.mjs` refuses any other set of councils.
* **The records differ in kind.** The base is the 2021 Census there and an estimate carried back from 2022 in Scotland. The Scottish censuses are 11 years apart, so `annualChangePp` would be wrong. Northern Ireland has no White British. About twenty enrichment fields come from England and Wales tables.
* **A failed Scotland would leave a hole** in a file that has none now.

Why the second figure is apart: a reader that does not know about it cannot show it by mistake.

The exact shapes are in `src/lib/uk-projection-types.ts`.

### 2.2 `ethnic-projections.json`: what is added

Every key and meaning stays. Added:

| Field | Value |
|---|---|
| `areas.<code>.withheldBecause.reasons` | array of `{ year, group, test, multiple, limit }`, beside `firstYear` and `groups` |
| `withholding.limits` | the table from `scripts/model/lib/horizon-design.mjs`, with its source note |
| `yearBasis` | `2031` tested, `2041` carried-on, `2051` and `2061` illustration |

`withheldYears` still means "years with no published figure" and gains 7 council-years. A withheld year's shares stay in the file, as now. `modelVersion` becomes `8.2`.

**What stays the same for England.** For all 296 English councils these fields are equal, value for value, to the file live today: `areaName`, `baseline`, `current`, `annualChangePp`, `projections`, `projections_detail`, `ranges`, `headlineStat`, `thresholds`. The publish script refuses otherwise. `withheldYears` and `withheldBecause` differ in four English councils only: Enfield, Ashfield, Sunderland and North Warwickshire. Any other field that differs, because an enrichment step reads a refreshed live file, is listed in the publish report by field and number of councils, and read by a person.

**What moves for Wales.** All 22 councils' projected shares (section 4.4).

The file's bytes do change. "Byte-identical" applies to the built site before the switch (2.6), and to every file not named in 2.1 or 4.1.

### 2.3 `projections-second.json`

One record for each area that has a second figure: the 318, Scottish councils in A and B, Northern Ireland. Each has `areaName`, `projections`, `withheldYears` and, where a year is stopped, `withheldBecause`. No ranges, no headline, no threshold year. `status` is `awaiting`, `published` or `dropped`.

### 2.4 `uk-projections.json`

* **Scottish councils:** six groups (`white_british`, `white_other`, `asian`, `black`, `mixed`, `other`), as `group-schemes.mjs` maps them.
* **Northern Ireland:** five groups, one area, no `ranges` key. No record for any of the 11 districts.
* **Totals:** England and Wales (`K04000001`), England, Wales, Scotland, Great Britain (`K03000001`), United Kingdom (`K02000001`). Great Britain and the UK are in five groups; England and Wales, England, Wales and Scotland in six. Northern Ireland's own figures are its area record; its entry in `totals` holds population only, with `noneBecause` pointing there. White British is never given for the UK.
* **Floor:** where a Scottish council had under 1,000 people in a group at the 2022 Census, that group has no figure, is named in `noFigure` and goes into `all_other`. Where only one group is under 1,000, `all_other` would be that group alone, so the next smallest group joins the line. The joined group is still held to the limits in section 3. (The manager session can settle this; the owner need not.)
* **`census` and `base2021` are different things.** Pages show `census` as the count. `base2021` is labelled "the mix the projection starts from, estimated for mid-2021" and is used only as the start of a projection line.
* **`weights`** are the control totals the model was held to. They let CI work the totals out again. They are not shown on any page: a council's projected population is not a figure this release publishes.

### 2.5 Totals

1. A total is worked out from the run's people, not from rounded shares, and rounded once.
2. Each area goes into the published total with its published figure. Where that is stopped and a second figure may be shown, the second stands in, its code goes in `filledFromSecond`, and the page gives the number.
3. The second total uses the second figure everywhere.
4. `complete` is true only when every area has a figure. Only then may the total be called Scotland, Great Britain, the United Kingdom or England and Wales. Otherwise it is "the areas shown", with `areasShown` of `areasInTotal` and `populationShownPct`.
5. No Scottish figures means `published: null` and `second: null` for Scotland, Great Britain and the UK, with the sentence in `noneBecause`. A UK figure by group is never made from the other nations alone, under any name.
6. `population` is ONS, *National population projections: 2024-based*, principal projection, published 28 April 2026, every year from mid-2024 to mid-2061. It differs from the mid-2025 estimate, so no chart joins the two with one line.
7. With the Wales control on, every nation's `weights` add up to ONS's figure for it at 2031, 2041, 2051 and 2061. The publish script checks this to within one person for each nation and year.
8. A page never adds up shares. It reads a total.

### 2.6 Labels, words and the switch

| Year | `yearBasis` | Label | Ranges |
|---|---|---|---|
| 2031 | tested | Tested step | England and Wales outside London: 80 per cent. London: no level. Scotland in A: no level. Northern Ireland: none |
| 2041 | carried-on | Carried on | England and Wales, and Scotland in A: no level anywhere |
| 2051, 2061 | illustration | Illustration | none |

The two figures are headed "If each group keeps growing at the same rate" and "If each group keeps adding the same number of people". From 2041, wherever both appear:

> No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.

Where only the second is shown, use the text in `UK_HORIZON_DESIGN.md`, section 1, including "The one that is shown is not a best estimate." Northern Ireland adds that the second rule was not tested there. The gap between the two is never called a range, never shaded, and no halfway figure is given.

**The switch.** `uk-projections.json` and `projections-second.json` are first committed with `status: "awaiting"` and empty `areas` and `totals`. While `uk-projections.json` says `awaiting`, every reader does what it does today and the built site is the same. The publish run sets it to `published`. So code can merge before Scotland's result is known.

### 2.7 Version and date

* **First UK release: version 8.2.** The growth rule and its settings do not change; the Welsh control, the limits and the areas do. In case D or E it is still 8.2.
* **If the second rule is adopted later: version 9.0,** a release of its own. `rules` swaps to `published: "same-number"`, `second: "same-rate"`. Ranges are rebuilt and scored first. No code should have to change, which is why roles and rules have separate names: no reader may assume which rule is published.
* **Date:** `UK_RELEASE_DATE` in a new `src/lib/uk-release.ts`, one edit, with the token `{{uk-publish-date}}` for findings. `V81_PUBLISH_DATE` and its token stay, because they date past corrections.

### 2.8 Example records

**Every value below is a placeholder, invented to show the shape. None is a model result, a census count or an ONS figure. The first two codes do not exist.** The shares were chosen to add up to 100 and nothing else.

An English council, in `ethnic-projections.json`. Only the fields this release touches or relies on are shown. Its published figure stops at 2051.

<!-- example: english-council -->
```json
{
  "E07999999": {
    "areaName": "PLACEHOLDER English council",
    "current": {
      "year": 2021,
      "total_population": 100000,
      "groups": { "white_british": 80, "white_other": 6, "asian": 6, "black": 3, "mixed": 3, "other": 2 },
      "groups_absolute": { "white_british": 80000, "white_other": 6000, "asian": 6000, "black": 3000, "mixed": 3000, "other": 2000 }
    },
    "projections": {
      "2031": { "white_british": 75, "white_other": 7, "asian": 7, "black": 3, "mixed": 5, "other": 3 },
      "2041": { "white_british": 69, "white_other": 8, "asian": 8, "black": 3, "mixed": 7, "other": 5 },
      "2051": { "white_british": 58, "white_other": 9, "asian": 9, "black": 3, "mixed": 15, "other": 6 },
      "2061": { "white_british": 47, "white_other": 10, "asian": 10, "black": 3, "mixed": 23, "other": 7 }
    },
    "withheldYears": [2051, 2061],
    "withheldBecause": {
      "firstYear": 2051,
      "groups": ["mixed"],
      "reasons": [{ "year": 2051, "group": "mixed", "test": "counted-growth", "multiple": 3, "limit": 2.48 }]
    }
  }
}
```

The same council in `projections-second.json`:

<!-- example: second -->
```json
{
  "E07999999": {
    "areaName": "PLACEHOLDER English council",
    "projections": {
      "2031": { "white_british": 76, "white_other": 7, "asian": 7, "black": 3, "mixed": 4, "other": 3 },
      "2041": { "white_british": 72, "white_other": 8, "asian": 8, "black": 3, "mixed": 5, "other": 4 },
      "2051": { "white_british": 68, "white_other": 9, "asian": 9, "black": 3, "mixed": 6, "other": 5 },
      "2061": { "white_british": 64, "white_other": 10, "asian": 10, "black": 3, "mixed": 7, "other": 6 }
    },
    "withheldYears": []
  }
}
```

A Scottish council in `uk-projections.json`, `areas`, case A. In B there is no `ranges`. In D and E there is no record.

<!-- example: scottish-council -->
```json
{
  "S12999999": {
    "areaName": "PLACEHOLDER Scottish council",
    "nation": "S92000003",
    "level": "council",
    "scheme": "six",
    "census": {
      "year": 2022, "basis": "census", "source": "PLACEHOLDER: NRS, Scotland's Census 2022, table",
      "total_population": 50000,
      "groups": { "white_british": 90, "white_other": 4, "asian": 4, "all_other": 2 },
      "groups_absolute": { "white_british": 45000, "white_other": 2000, "asian": 2000, "all_other": 1000 }
    },
    "base2021": {
      "year": 2021, "basis": "model-base", "source": "PLACEHOLDER: the model's mid-2021 base",
      "total_population": 50000,
      "groups": { "white_british": 91, "white_other": 4, "asian": 3, "all_other": 2 },
      "groups_absolute": { "white_british": 45500, "white_other": 2000, "asian": 1500, "all_other": 1000 }
    },
    "noFigure": ["black", "mixed", "other"],
    "noFigureBecause": "PLACEHOLDER: fewer than 1,000 people at the 2022 Census",
    "published": {
      "projections": {
        "2031": { "white_british": 88, "white_other": 5, "asian": 5, "all_other": 2 },
        "2041": { "white_british": 85, "white_other": 6, "asian": 6, "all_other": 3 },
        "2051": { "white_british": 82, "white_other": 7, "asian": 7, "all_other": 4 },
        "2061": { "white_british": 79, "white_other": 8, "asian": 8, "all_other": 5 }
      },
      "withheldYears": []
    },
    "ranges": {
      "stratum": "scotland", "level": null,
      "years": {
        "2031": { "white_british": { "low": 86, "high": 90 } },
        "2041": { "white_british": { "low": 81, "high": 89 } }
      }
    },
    "notes": [{ "groups": ["asian"], "text": "PLACEHOLDER: the sentence on the largest miss, from the result note" }]
  }
}
```

Real records give a range for every group with a figure. A range is not given for `all_other`: no group of that make-up was tested.

Northern Ireland in `uk-projections.json`, `areas`. Its second figure is in `projections-second.json` under the same code.

<!-- example: northern-ireland -->
```json
{
  "N92000002": {
    "areaName": "Northern Ireland",
    "nation": "N92000002",
    "level": "nation",
    "scheme": "five",
    "census": {
      "year": 2021, "basis": "census", "source": "PLACEHOLDER: NISRA, Census 2021, table",
      "total_population": 100000,
      "groups": { "white": 95, "asian": 2, "black": 1, "mixed": 1, "other": 1 },
      "groups_absolute": { "white": 95000, "asian": 2000, "black": 1000, "mixed": 1000, "other": 1000 }
    },
    "base2021": {
      "year": 2021, "basis": "census", "source": "PLACEHOLDER: the same table",
      "total_population": 100000,
      "groups": { "white": 95, "asian": 2, "black": 1, "mixed": 1, "other": 1 },
      "groups_absolute": { "white": 95000, "asian": 2000, "black": 1000, "mixed": 1000, "other": 1000 }
    },
    "noFigure": [],
    "published": {
      "projections": {
        "2031": { "white": 92, "asian": 3, "black": 2, "mixed": 2, "other": 1 },
        "2041": { "white": 88, "asian": 4, "black": 2, "mixed": 4, "other": 2 },
        "2051": { "white": 83, "asian": 5, "black": 3, "mixed": 7, "other": 2 },
        "2061": { "white": 77, "asian": 6, "black": 4, "mixed": 10, "other": 3 }
      },
      "withheldYears": [2041, 2051, 2061],
      "withheldBecause": {
        "firstYear": 2041,
        "groups": ["mixed"],
        "reasons": [{ "year": 2041, "group": "mixed", "test": "counted-growth", "multiple": 4, "limit": 2.48 }]
      }
    },
    "notes": [{ "groups": ["black", "other"], "text": "PLACEHOLDER: the sentence on what the back-test missed" }]
  }
}
```

The United Kingdom in `uk-projections.json`, `totals`, cases A and B. In C, `second` is null and `published` stops at 2031. In D and E both are null and `noneBecause` is present.

<!-- example: united-kingdom -->
```json
{
  "K02000001": {
    "name": "United Kingdom",
    "scheme": "five",
    "population": { "source": "PLACEHOLDER: ONS, 2024-based, principal projection", "years": { "2024": 1000000, "2031": 1100000, "2061": 1200000 } },
    "published": {
      "years": {
        "2031": { "groups": { "white": 80, "asian": 10, "black": 4, "mixed": 4, "other": 2 }, "complete": true, "areasShown": 351, "areasInTotal": 351, "populationShownPct": 100, "filledFromSecond": [] },
        "2041": { "groups": { "white": 76, "asian": 12, "black": 5, "mixed": 5, "other": 2 }, "complete": true, "areasShown": 351, "areasInTotal": 351, "populationShownPct": 100, "filledFromSecond": ["E07999999", "N92000002"] }
      }
    },
    "second": {
      "years": {
        "2031": { "groups": { "white": 81, "asian": 10, "black": 4, "mixed": 3, "other": 2 }, "complete": true, "areasShown": 351, "areasInTotal": 351, "populationShownPct": 100, "filledFromSecond": [] }
      }
    }
  }
}
```

351 is 318 councils, 32 Scottish councils and Northern Ireland as one area. Real records hold all four years and every ONS year.

## 3. What is stopped, and the one place that decides

**The rule.** Each forecast of each area is held to two tests by `forecastFails()` in `scripts/model/lib/horizon-design.mjs`: today's rule (25 per cent and three times its 2021 share), and growth over twenty years above the highest counted in any council of England and Wales. A forecast stops as a whole, for every group and every later year. The limits start at 2041. A group with under 1,000 people in 2021 is held to the first test only. White and White British are not tested.

| Working figures, with the Welsh control **off** | Published figure stops | Second figure stops |
|---|---|---|
| Enfield | 2041 | never |
| Ashfield | 2051 | never |
| Sunderland, North Warwickshire, Rhondda Cynon Taf, Caerphilly | 2061 | never |
| The 14 councils withheld today, apart from the years above | as today | never |
| Northern Ireland | 2041 | never |

So the second figure stands alone in 1, 5 and 19 councils at 2041, 2051 and 2061. **These lists are worked out again on the release run and never copied from here.** Some margins are thin, and two of the councils are Welsh. A test may pin the list only after the run.

**One function for pages.** A new `src/lib/projection-horizon.ts` answers from the files' own `withheldYears`, so that no page works the rule out for itself:

```ts
export type Shown = "both" | "published only" | "second only" | "withheld";
export function yearsShown(code: string, files?: ProjectionFiles): Record<ProjectionYear, Shown>;
export function figureFor(code: string, role: Role, year: ProjectionYear, files?: ProjectionFiles): Shares | null;
export function totalFor(code: string, role: Role, year: ProjectionYear, files?: ProjectionFiles): TotalYear | null;
export function secondFigureStatus(files?: ProjectionFiles): "awaiting" | "published" | "dropped";
```

`files` defaults to the live files, and tests pass a fixture. `ProjectionFiles` is `{ published, second, uk }`. `figureFor` gives null for a stopped year. **A surface with room for one figure shows the published one or nothing. It never falls through to the second.** Only totals fill in, and they say so. The rule itself runs in the publish step and in one test that re-derives every `withheldYears` in CI from the shares and people in the files.

`projection-plausibility.ts` keeps its exports and signatures. When the switch is on they read the file's `withheldYears`; when it is off they work as today.

**Three readers are not guarded today** and must be, or the release will show a stopped figure:

| Reader | What it does now |
|---|---|
| `src/pages/compare.astro` (about line 74) | Shows the 2051 share with no check. **This is live now:** it gives 2051 figures for Barnet, Enfield, Hackney and Haringey, which every other page withholds |
| `src/lib/site.ts`, `wbiPct2041` | Read with no check by `national.astro`, the region pages and `places/index.astro`. Safe today; will show Enfield's 2041 after the release |
| `src/lib/place-downloads.ts`, 2041 range rows | Not checked against withheld years. The same |

## 4. The publish path

### 4.1 Scripts

| Script | New? | Does |
|---|---|---|
| `scripts/model/lib/uk-steps.mjs` | new | The steps as data, in the pattern of `v81-steps.mjs`. Output folder `data/model/uk/`, git-ignored |
| `scripts/model/run_uk.mjs` (`npm run model:uk`) | new | Runs them, with input hashes, commit and a clean-tree check in the run record |
| `scripts/model/run_nation.mjs` | changed | May make Scotland's second forecast once the result note exists. It refuses this today |
| `scripts/model/build_uk_projections.mjs` | new | Joins the nations, applies floor, limits and total rules, writes the three files into the run folder |
| `scripts/model/annotate_withheld_years.mjs` | changed | Takes its record path as an argument, writes `reasons`, and can strip them again to prove no figure moved |
| `scripts/model/publish_uk.mjs` | new | Checks only, unless given `--publish`. Writes `src/data/live` and `docs/model/uk-publish-record.json` |
| `scripts/model/publish_v81.mjs` and `v81-publish-record.json` | untouched | History |

Steps, in order:

1. Control totals with `--wales-control npp-level`, set in `uk-steps.mjs` and not on a command line.
2. The v8.1 steps for England and Wales, with only that change and the version.
3. The England and Wales back-test again. It reads no control totals, so the same scores are expected; a difference stops the run.
4. The second forecast for England and Wales: `run_hp_single_year.mjs --movement gain --births shared`, raw format.
5. Both forecasts for Northern Ireland.
6. In A and B, both forecasts for Scotland; in C, the published one; in D and E, none.
7. ONS totals (`build_uk_national_totals.mjs`).
8. `build_uk_projections.mjs`, then the report: every figure that moves from the live site, by council and field.

In C and E, step 4 and the second forecasts are still not published: the file says `dropped`.

### 4.2 What the publish script refuses

* An unfinished or dirty run, an input or output whose sha256 is not the one recorded, a run from a commit that is not on the branch.
* A scored result record missing or changed for either nation, or a case (A to E) that does not follow from it. "On hold" is refused.
* Any council set other than 318; in A to C, other than the 32 Scottish councils in the area registry; any Northern Irish district.
* An English field in 2.2 that differs from the live file.
* Shares outside 0 to 100 or adding up to more than 0.03 from 100; a group under the floor with its own figure; `all_other` holding one group.
* A nation's weights more than one person from ONS.
* Withheld years, reasons or totals that a second calculation in the script does not reproduce.
* A Scottish range with a level, a Scottish range outside case A, a Northern Irish range, any range after 2041 or in a year whose published figure is stopped.
* A total called complete with an area missing; a UK or Great Britain total in six groups; a UK, Great Britain or Scotland total by group in D or E.
* A second figure anywhere when it is dropped.
* Local paths, dashes, simulation bands, leftover fixture markers.
* **`--publish` without an independent check record** (section 6.3) whose sha256 values are those of the three files.

### 4.3 The record

`docs/model/uk-publish-record.json`: version, case, commit, steps, input hashes, output hashes, the two result records with their hashes, the check record with its hash, annotations. The annual change step runs as now, for the 318 only. No annual change is written for Scotland (11 years apart) or Northern Ireland.

### 4.4 Wales

* **Switched on in step 1.** Needs the owner's yes at publish, already set out in `UK_BACKTEST_CRITERIA.md`.
* **What moves on Welsh pages:** projected shares, ranges (they sit around the figure), withheld years, `headlineStat` and `thresholds`, on 22 place pages, their CSVs, the Wales region page, its map, the national totals and the ledger.
* **By how much,** from the test run in `UK_NATIONAL_TOTALS.md`, which is not for publication: White British by up to 0.76 points at 2061 (Cardiff), any other group by up to 0.58 (Newport, Mixed). Council totals behind the shares fall by 10.9 per cent (Ceredigion) to 14.8 per cent (Merthyr Tydfil) at 2061. The release entry gives these from the release run.
* **Methodology:** the paragraph at `#wales-total` in `MethodologyV81.astro` and the matching text in `scripts/model/lib/hp-methodology.mjs` stop saying that Wales is not rescaled. They say that Wales is held to ONS's projection by age and sex, and that at mid-2061 this multiplies women aged 72 by 2.63 and women aged 83 by 0.56, with no limit on the factor (both figures read again from the release run).

## 5. The page inventory

"First" means needed for the first UK release. "Later" means it can follow. Where no case is named, the row applies to all.

### Pages that change

| Page or component | Change | When |
|---|---|---|
| `places/[slug].astro`, `ProjectionChart.astro`, `EthnicityTimeline.astro` | Second line and column, three year labels, the words in 2.6, second-only years. In C and E: labels only, and blank years with the reason | First |
| `place-downloads.ts`, `/data/places/<slug>.csv` | A row for each figure. `projected_ethnic_group_share` keeps its name and meaning; the second is `projected_ethnic_group_share_same_number`. No row for a stopped one, or for its range | First |
| `long-horizon-caution.ts` | Kept for Mixed and Other after 2041, reworded so that it does not repeat the label | First |
| `search-listing.ts` (descriptions) | Any year or share it quotes comes through `figureFor` | First |
| `UkCouncilPage.astro`, the 32 Scottish council pages | A to C: projection chart, table, ranges in A, floor line, the note on the largest miss. D, E: no projection, the failure in one sentence with a link, census counts. The text saying the model covers England and Wales only goes | First |
| The same component, 11 Northern Irish district pages | One sentence: no projection for districts, link to Northern Ireland's | First |
| Census by ethnic group, 2011 and 2022, on the 32 Scottish pages | Being built on `claude/scotland-census-ethnic-group`. Needed most in D and E | First |
| `index.astro`, `national-share.ts` | National share for all 318 councils from `totals.K04000001`, with the number filled from the second figure; label by year. In C and E it covers the councils shown, as now | First |
| `national.astro` | Same total, both figures, links to the new pages; guard on 2041 | First |
| `compare.astro` | 2051 through `figureFor`, blank with a reason where stopped. **The fix for today's four councils should go live on its own, before this release** | First |
| `places/index.astro`, `places/regions/[region].astro` | Guard on 2041; text on what is covered | First |
| `area-finder.json.ts`, `crossing.ts` | Through `figureFor`. Counts of councils under 50 per cent White British use 317, 313 and 299 as working denominators, worked out again | First |
| Maps: `map/indicators.ts`, `map/timeline.ts`, `map/group-projection.ts` | Published figure only, blank where stopped, with the reason in the table. In 2041 that is Enfield. `projection-surfaces.ts` keeps its values: timeline, place, county and region on, cards off | First |
| `MethodologyV81.astro`, `methodology.astro` | Both back-tests with every score, pass or fail; the growth study; the two figures and the limits; Wales; the floor; Scotland's 2022 to mid-2021 step | First; the parts not about Scotland's result can be written now |
| Findings that quote projections | The ledger holds 185 current claims: 86 areas 56, Blackburn 39, Arab 25, NEWETHPOP 24, Birmingham 23, Roma 2, and 16 on pages. 135 of its 217 entries mention 2041 or later. All are derived again and any that move are corrected in a dated note | First |
| `about.astro`, `glossary.astro`, `sources.astro`, `llms.txt.ts`, `SiteHeader.astro` | Where they say the projections cover England and Wales; terms for the two figures; ONS 2024-based projection as a source | First |
| `/data/`, `sources.csv.ts` | New CSVs, the two measure names, the new source | First |
| `releases.astro` and the feed | One new entry (section 6.5) | First |
| `/housing/` | Applies projected mixes from its own older file. Not touched by this release; whether to run it again is a separate question | Later |
| `/your-area/`, `/pressure/`, `/schools/`, `/regional/`, constituency pages | Show no projected ethnic share, or none that this release moves. No change; a test that they carry no second figure | none |

### Pages that are added

| Page | Holds | When |
|---|---|---|
| `/places/united-kingdom/population-projection/` | ONS population to mid-2061. A, B: five groups, both figures. C: five groups, 2031. D, E: why there is none | First |
| `/places/great-britain/population-projection/` | The same. In C it can go on after 2031 as "the areas shown" | First |
| `/places/scotland/population-projection/` | ONS population. A to C: six groups, both back-test scores. D, E: the failure and the census counts | First |
| `/places/northern-ireland/population-projection/` | ONS population, five groups. Not C, E: both figures at 2031, second only after. C, E: 2031 only. The words "tested on one area over one decade", and that the test missed about half of the Black and Other groups | First |
| `/data/projections/<slug>.csv` | One for each of the four. Every row has rule, year label, source | First |
| England, Wales pages of the same kind | The totals are in the file from the start | Later |
| Scottish councils on `/maps/`, `/compare/` and the council lists | Needs a rule for comparing 2022 with 2021 counts | Later |
| Share cards with any projected figure | Off, and stays off | none |

No page, list or table is ordered by an ethnic group's figure. Councils are A to Z, nations in ONS code order.

### Sitemap, search and counts

* **Dates.** All 318 place pages move to the release date, as their text and table do change. The 32 Scottish pages move. Council pyramids, population change pages, council lists, constituencies and life expectancy must not. `coverage.ts` must not import the new files, because pages that import it would be re-dated through `static-page-sources.ts`. County pages take their date from the counties folder, `council-lists` and `GroupMaps.astro`, so those are not edited unless a county page's own content changes. The 43 pyramids are held by the fingerprint in `uk-council-pages.json` once PR 282 lands.
* **Search.** The four new pages, with words for "projection", "forecast" and "2061"; `search-index-coverage.mjs` holds it.
* **Counts.** `PLACE_COUNT` stays 318 and `UK_ONLY_COUNCIL_COUNT` 43. Copy such as "318 councils with a projection" becomes a function in the new readers, not a new constant in `coverage.ts`.
* **`CLAUDE.md`:** one section on the UK release, page totals, and the v8.1 section marked as the rule for the published figure.
* **`dataset-coverage.json`:** a line for each new file. `uk-projections` is a new kind, councils and nations together; `canReport()` must refuse a Northern Irish district and, in D and E, a Scottish council.

## 6. Tests and gates

### 6.1 Pinned in the test suite

| Test | Holds |
|---|---|
| `tests/uk-projections.test.ts` | Shapes; the case follows from the result records; council sets; 318 untouched; every total worked out again from shares and weights to within 0.02 points (where a floor hides a group, that the total lies between nought and all of the line being that group) |
| `tests/projection-horizon.test.ts` | Every `withheldYears` and reason worked out again; `figureFor` null where stopped; the lists in section 3, once the run is made |
| `tests/projection-plausibility.test.ts`, `projection-withheld.test.ts` | Extended; the old rule still holds when the switch is off |
| `tests/uk-fixtures.test.ts` | Each fixture is valid, adds up and carries its marker; no fixture value reaches `src/data/live` |
| `tests/uk-projection-pages-layout.spec.ts`, `tests/scottish-projection-layout.spec.ts` | No script, axe in both schemes, 390 px, for the live case |
| `tests/projection-claims.test.ts`, `map.test.ts`, `coverage.test.ts`, `uk-councils.test.ts`, `sitemap-lastmod.test.ts` | Extended by the session that owns the code |

### 6.2 On the built site

`published-projection-levels.mjs` gains these, and fails on any:

1. A level on a Scottish page or CSV, on a range or in words.
2. A range on Northern Ireland, or on any 2051 or 2061 figure.
3. The two figures described as a range, highest and lowest, likely, cautious or best estimate. The approved sentences that deny it are allowed as written.
4. White British in a sentence, table or CSV about the UK or Northern Ireland.
5. A total carrying a nation's name where `complete` is false.
6. Any second figure when the file says `dropped`, or a stopped figure anywhere.
7. A year from 2041 with no label on a page that shows its figure.
8. The unfilled token `{{uk-publish-date}}`, or the fixture marker.

The rest of the checks in `deploy.yml` run as they are. Once, before publish, the sitemaps of the live and release builds are compared, and each changed date is explained in the pull request.

### 6.3 The independent check

Another session, with its own code, imports nothing from `scripts/model` or `src/lib`. From the raw run output, the census files and ONS's zips it works out again every share, floor, stop, reason, total and count of filled areas, for every area, year and figure. It compares 296 English councils with the live file. It reads a sample of built pages and CSVs of every kind against the files. It writes `docs/model/uk-publish-check.json` with the sha256 of the three files, what it compared and every difference. Any difference holds the release until explained. It does not repeat Scotland's scored run; that has its own rebuild.

### 6.4 Before the owner is asked to publish

Full test suite, `astro check`, `BUILD_OG=1` build and Playwright green on the release commit; the check record; the report of what moves; Welsh changes read page by page; a Lighthouse run on one place page and the UK page. Then the owner's yes, for the release and for Wales by name.

### 6.5 Sister sites and the release entry

* **`docs/projection-withheld-years.md`:** `withheldYears` means what it did and gains 7 council-years. The file still holds 318 areas. `reasons`, `yearBasis` and `limits` are new and can be ignored. Do not read `projections-second.json` without its labels. Welsh shares have moved.
* **Asylum Stats** syncs after the release, in its own pull request. Until then it shows version 8.1, and says so.
* **The release entry** says in plain words: what is new, what each result was, what moved on Welsh pages and by how much, which published figures are no longer shown and why, and that the national share now covers every council, with old and new figures.

## 7. The build split

Branch `claude/uk-release`, cut from this branch once PRs 282 and 284 and the Scottish census branch have been merged into it, since they edit files named below. Each session branches from it and merges back through the manager.

**None of this may be merged into `claude/uk-model-scotland-run` before the scored run.** The run's lock covers everything under `scripts/`.

| Session | Builds | Model | Before the result? |
|---|---|---|---|
| **1. Data contract** | Readers, the deciding function, fixtures, the switch, guards in shared code | Opus, medium | Yes. **First; 3, 4 and 5 wait for it** |
| **2. Run and publish** | Run, assembly, publish, annotation, built-site gate | Opus, medium | Yes, all but the real run. Beside 1 |
| **3. England and Wales place pages** | Two figures and labels on 318 pages, CSVs, `/data/` | Opus, medium | Yes, on fixtures |
| **4. National surfaces and maps** | Home, national, compare, regions, places list, maps | Sonnet | Yes, on fixtures |
| **5. Nations and Scottish councils** | Four new pages, 32 Scottish pages, search, sitemap, coverage | Opus, medium | Yes, all five cases on fixtures |
| **6. Words and ledger** | Methodology, findings, ledger, release entry, sister note, `CLAUDE.md` | Opus, medium | Methodology only. The rest needs the run |

Order: 1 and 2 together; then 3, 4, 5 and the methodology part of 6 together; then Scotland's result, the real run (session 2), the figures part of 6, the independent check (a seventh session that built nothing), and the owner.

**If a session needs a line in a file it does not own, it asks the owner of that file through the manager.** It does not edit it.

### Session 1: data contract

* **Owns:** `src/lib/uk-projection-types.ts`, new `src/lib/uk-projections.ts`, `src/lib/projection-horizon.ts`, `src/lib/uk-release.ts`; `src/lib/projection-plausibility.ts`, `projection-ranges.ts`, `ethnic-projections.ts`, `site.ts`, `markdown-publish-date.ts`; `astro.config.mjs`; both new files in `src/data/live/` as `awaiting`; `src/data/lookups/dataset-coverage.json`, `src/lib/areas/dataset-coverage.ts`; `tests/fixtures/uk-projections/`, and tests of these.
* **Fixtures:** one complete set of the three files for each case A to E, made by a small script from flat invented shares. Each carries `"fixture": "INVENTED VALUES, NOT A PROJECTION"` at the top. The England and Wales part reuses the live 318 records with invented second figures. A build with the environment variable `UKD_UK_FIXTURE=<case>` swaps them in through an alias in `astro.config.mjs`, and a build hook there writes the marker into every page. CI and deploy never set it.
* **`wbiPct2041` in `site.ts`** goes through `figureFor`, so it can be empty. Session 1 makes the smallest edit its three readers need to pass the type check, before session 4 starts on them. Paths for the four new pages are added here.
* **Done when:** with the switch off, the built site is the same file for file as before; each fixture builds; every function in section 3 is tested on every case.

### Session 2: run and publish

* **Owns:** `scripts/model/` (all of it), `package.json` scripts, `scripts/check/published-projection-levels.mjs`, `docs/model/uk-publish-record.json`, and tests of these.
* **Inputs:** the types, the model notes, `horizon-design.mjs`, held inputs through `link_inputs.mjs`.
* **Done when:** a dry run on England, Wales and Northern Ireland gives valid files for case D with the 296 English councils equal; every refusal in 4.2 has a test that sets it off; on an invented nation, never on Scotland, all five cases assemble. Then, after the result and the go-ahead, the real run and its report.
* **Must not** make any Scottish forecast before `SCOTLAND_BACKTEST_RESULT.md` is committed and independently rebuilt.

### Session 3: England and Wales place pages

* **Owns:** `src/pages/places/[slug].astro`, `ProjectionChart.astro`, `EthnicityTimeline.astro`, new `src/components/TwoFigures.astro` (labels, words, table; session 5 uses it), `long-horizon-caution.ts`, `search-listing.ts`, `place-downloads.ts`, `src/pages/data/index.astro`, `src/pages/data/sources.csv.ts`, and tests of these.
* **Gives session 5 first:** `TwoFigures.astro`, with props `{ published, second, ranges, scheme, notes, yearsShown }` typed from the contract, on the first day.
* **Done when:** a council that shows both, one second only at 2061, Enfield, a London borough and a Welsh council are right in each case, with no script and at 390 px; CSVs read back equal to the files; page weight within the present gate.

### Session 4: national surfaces and maps

* **Owns:** `src/pages/index.astro`, `national.astro`, `compare.astro`, `src/pages/places/index.astro`, `places/regions/[region].astro`, `area-finder.json.ts`, `src/lib/national-share.ts`, `crossing.ts`, `src/lib/map/`, and tests of these.
* **Done when:** no surface shows a stopped year in any case; national shares equal `totals`; map values re-read from the files; map weight gates pass; county pages are the same as before except where a council is blank.

### Session 5: nations and Scottish councils

* **Owns:** `UkCouncilPage.astro`, `src/lib/uk-councils.ts`, new `src/components/NationProjectionPage.astro`, the four `population-projection.astro` routes, new `src/pages/data/projections/[slug].csv.ts`, `src/pages/sitemap.xml.ts`, `static-page-sources.ts`, `src/pages/search-index.json.ts`, `site-search.ts`, `llms.txt.ts`, `coverage.ts`, `SiteHeader.astro`, `population-pyramids/index.astro`, `uk-council-pages.json`, and tests of these.
* **Done when:** all five cases render for the UK, Great Britain, Scotland, Northern Ireland and a Scottish council; D and E read as a finished page and not as a gap; the sitemap comparison shows no unexpected date.

### Session 6: words and ledger

* **Owns:** `src/components/methodology/`, `src/pages/methodology.astro`, `about.astro`, `glossary.astro`, `sources.astro`, `src/content/findings/`, `src/lib/projection-claims.ts`, `src/data/lookups/projection-claims.json`, `model-evidence.ts`, the release entry, `docs/projection-withheld-years.md`, `CLAUDE.md`, `docs/REFRESH.md`, and tests of these.
* **Done when:** before the result, methodology reads right for each case; after the run, every ledger claim is derived again with none skipped, findings that moved carry a dated correction, and the entry's figures come from the publish report.

## 8. Questions for the owner

1. **If Scotland fails and the second rule is also outside its limits there, is the second figure dropped everywhere?** The design says two things: its table says England, Wales and Northern Ireland carry on "either" way, while its answer 6 says drop it everywhere if it fails in Scotland. **Recommended: drop it everywhere. Settle it before the run.**
2. **Should the national share weight councils by projected population, not 2021 population?** The approved design gives 50.85 per cent White British at 2061 on the home page, which uses 2021 populations. The UK totals must use projected populations, which gives 51.44 for the same councils. Two figures for one thing would be on the site. **Recommended: projected population everywhere.** Both are working figures from before the Welsh change.
3. **If the second rule is recommended as the next model, does the first UK release still go out on the present rule?** **Recommended: yes, as version 8.2.** Adoption follows as 9.0 with rebuilt ranges.
4. **If Scotland fails, does the release still go ahead,** with the failure published, for England, Wales, Northern Ireland and ONS totals? **Recommended: yes.**

Asked at publish and not now: the yes to the release itself, and to the Welsh change by name.

## 9. What was not checked

* Nothing was built or run for this note. No model was run and no Scottish figure was worked out. The examples were checked to parse, to fit the types and to add up.
* The figures quoted come from the notes named beside them. The 7 council-years, the denominators and the national shares are from runs with the Welsh control off.
* Whether the horizon module can be imported by both the site and the scripts as it stands was not tried. If the type check objects, session 1 adds a declaration file and does not copy the limits.
* How readers take two figures. The design suggests showing it to a few people first.
