# The first UK release: the contract for the build sessions

**Status: draft for the owner. Nothing here is published and no page changes with it.** Rewritten on 31 December 2026 for Scotland's result, which is now known. Checked against the code on this branch, which holds `claude/uk-model-scotland-run` at `e9bae53`, and so `main` with PRs 281, 283 and 284. The first draft (`f6e643d`) covered five possible results; the one that happened is below and the other four are gone (section 1.3).

Every session in section 7 builds against this note and `src/lib/uk-projection-types.ts`, not against another session. A change to either goes through the manager session.

It rests on `SCOTLAND_BACKTEST_RESULT.md` and `NI_BACKTEST_RESULT.md` (results), `UK_HORIZON_DESIGN.md` (two figures, approved by Tom) and `UK_BACKTEST_CRITERIA.md` (Wales control, floor, ranges). Where this note and one of those differ, that one holds.

Words used throughout:

* **Published figure:** the site's own. Each group keeps growing at the same rate.
* **Second figure:** the one beside it. Each group keeps adding the same number of people. Called GM in the model notes.
* **To be written by session N:** the thing does not exist yet. Everything else named here exists on this branch, or section 7 says which branch holds it.
* **The Mixed and Other decision:** how Scotland's Mixed and Other groups are treated in a forecast. It is Tom's and is still open (section 8, question 3).

## 1. What is published

### 1.1 The results it rests on

| | Result | What follows |
|---|---|---|
| Scotland, published rule | Tests 1 to 3 passed, test 4 failed on Mixed (17 of 32 councils inside, where 22 were needed) | Tom ruled that this counts as "passes" in the horizon design. Council figures, no ranges |
| Scotland, second rule | Within every limit of tests 1 to 3, in every group | The second figure stays, in every nation |
| The next model version | The rule fixed before the run did not hold | The published rule stays the model. The first UK release is 8.2 |
| Northern Ireland, published rule | Passed as one area. Black fell outside its range | Five groups, one area, no range, no districts |

Source: `SCOTLAND_BACKTEST_RESULT.md` and `NI_BACKTEST_RESULT.md`. Both runs are made and are never made again.

### 1.2 Each nation

| | England and Wales | Scotland | Northern Ireland | Great Britain and the UK |
|---|---|---|---|---|
| Areas | 318 councils, and totals for England, Wales, and England and Wales | 32 councils and a Scottish total | One area | Two totals |
| Groups | Six | Six. **Mixed and Other wait for the decision** | Five, White as a whole | Five, White as a whole. **Mixed and Other wait for the decision** |
| Published figure | Yes, less the years stopped (section 3) | The same rule | 2031. Later years are stopped on the working figures | Yes. A stopped part goes in with its second figure, and the page says how many did |
| Second figure | All four years | All four years, unless stopped | All four years. Its rule was not tested there, and the page says so | Uses the second figure of every part |
| Range | Councils only, 2031 and 2041 | **None** | **None** | **None** |
| Level | 80 per cent, 2031, outside London only | **None, ever** | **None** | **None** |
| Small groups | No floor | Under 1,000 people at the 2022 Census: no figure | The floor applies and no group is under it | The total is made from the run's people, so nobody is left out |
| Total population | ONS, to mid-2061 | The same | The same | The same |

The years are the same everywhere:

| Year | `yearBasis` | Label on the page |
|---|---|---|
| 2031 | `tested` | Tested step |
| 2041 | `carried-on` | Carried on |
| 2051, 2061 | `illustration` | Illustration |

Scotland may get ranges later, from a proposal of its own to rebuild them on its 32 councils. They would still carry no level. No session builds for that now.

### 1.3 The results that did not happen

One record, so that nobody plans for them again. The first draft had five cases. The one that happened was **case B**.

| Case | What it was | What was planned |
|---|---|---|
| A | Scotland passes all four tests | As now, with Scottish ranges |
| C | Scotland passes, the second rule does not | The second figure dropped in every nation. Northern Ireland and the UK by group stop at 2031 |
| D | Scotland fails, the second rule does not | No Scottish, Great Britain or UK figure by group |
| E | Both fail | As D, and the second figure dropped in every nation (section 8, question 1) |
| On hold | The independent rebuild does not match | No release. The rebuild matched |

## 2. The published data files

### 2.1 Scotland and Northern Ireland do not join `ethnic-projections.json`

| File in `src/data/live/` | Holds |
|---|---|
| `ethnic-projections.json` | The 318 councils of England and Wales, published figure, as now |
| `projections-second.json` (new, session 1) | The second figure for every area: the 318, the 32 and Northern Ireland |
| `uk-projections.json` (new, session 1) | The result for each nation, the 32 Scottish councils, Northern Ireland, every total, ONS populations |

Why not one file:

* **Sister sites would go wrong silently.** Asylum Stats reads every key of `areas` with no country filter and pins 318 in its tests.
* **318 is the meaning of the file here too.** `PLACE_COUNT` is its number of keys, `coverage.ts` stops the build if 318 and 43 do not make the registry's 361, and `publish_v81.mjs` refuses any other set of councils.
* **The records differ in kind.** Scotland's base is an estimate carried back from 2022, its censuses are 11 years apart, and Northern Ireland has no White British. About twenty enrichment fields come from England and Wales tables.

The second figure is apart so that a reader that does not know about it cannot show it by mistake.

### 2.2 `ethnic-projections.json`: what is added

Every key and meaning stays. Added:

| Field | Value |
|---|---|
| `areas.<code>.withheldBecause.reasons` | Array of `{ year, group, test, multiple, limit }`, beside `firstYear` and `groups` |
| `withholding.limits` | The table from `scripts/model/lib/horizon-design.mjs`, with its source note |
| `yearBasis` | As in section 1.2 |

`withheldYears` still means "years with no published figure" and gains 7 council-years on the working figures. A withheld year's shares stay in the file, as now. `modelVersion` becomes `8.2`.

**Two points on `reasons`,** which `forecastFails()` does not settle by itself:

* It returns no `test` field. The builder writes `quarter` where the limit is null and `counted-growth` where it is not.
* It returns the multiple unrounded, and compares it at four decimals. Keep four in the file. Ashfield's working figure is 2.481 against a limit of 2.48, which at two decimals would read as no breach. No page prints a multiple.

**What stays the same for England.** For all 296 English councils these are equal, value for value, to the live file: `areaName`, `baseline`, `current`, `annualChangePp`, `projections`, `projections_detail`, `ranges`, `headlineStat`, `thresholds`. The publish script refuses otherwise. `withheldYears` and `withheldBecause` differ in four English councils only on the working figures (Enfield, Ashfield, Sunderland, North Warwickshire); `reasons` is new on every council with a stopped year. Any other field that differs, because an enrichment step reads a refreshed live file, is listed in the publish report by field and number of councils, and read by a person.

**What moves for Wales.** All 22 councils' projected shares (section 4.4).

### 2.3 `projections-second.json`

351 records: 318 councils, 32 Scottish councils, Northern Ireland. Each has `areaName`, `projections`, `withheldYears` and, where a year is stopped, `withheldBecause`. No ranges, no headline, no threshold year. The two statuses used are `awaiting` and `published`.

### 2.4 `uk-projections.json`

* **Scottish councils:** `white_british`, `white_other`, `asian`, `black`, `mixed`, `other`. The mapping is the `broad` and `uk` field on each group in the run's own `groups.json`. It is not in `group-schemes.mjs`: that file's `SCHEMES` holds England and Wales only, and Scotland and Northern Ireland are still "awaiting source" there, so `sumUk()` throws. Session 2 supplies both through `withScheme()`: `scotland-census.mjs` already does it for Scotland, and `ni-base.mjs` holds the list for Northern Ireland.
* **No `ranges` key, on any record.** Scotland and Northern Ireland have none. The publish script and the type both refuse it.
* **Northern Ireland:** `white`, `asian`, `black`, `mixed`, `other`. One area. No record for any of the 11 districts.
* **`nations`:** Scotland is `central-only` with `pass-without-ranges`. Northern Ireland is `central-only` with `pass`. England and Wales are `shown`; their record is `src/data/live/out-of-sample-validation.json`, and their result is `benchmark`, because the limits were made from their councils (a value session 1 adds to the type).
* **Floor:** where a Scottish council had under 1,000 people in a group at the 2022 Census, that group has no figure, is named in `noFigure` and goes into `all_other`. Before the Mixed and Other decision that is White Other in 3 councils of 32, Asian in 8, Mixed in 15, Black in 22 and Other in 22 (`scotland-base-record.json`, `councilsUnderTheFloorByBroadGroup2022`).
* **One group alone under the floor:** `all_other` would then be that group under another name, so the next smallest group joins the line. `applyFloor()` in `figure-floor.mjs` does not do this. Session 2 writes it in `build_uk_projections.mjs`.
* **A folded group is still held to the limits** in section 3, on its own people from the run. If it goes over, the forecast stops, although its share is not in the file.
* **`census` and `base2021` are different things.** Pages show `census` as the count. `base2021` is labelled "the mix the projection starts from, estimated for mid-2021" and is used only as the start of a projection line.
* **`notes`:** Scotland's records and totals carry the note on Mixed and Other in section 2.6. Northern Ireland's carry the one on Black and Other.
* **`weights`** are the control totals the model was held to. They let CI work the totals out again. No page shows them.

**If the decision is that Mixed and Other get no figure in Scotland,** the format already holds it: both go in `noFigure` on all 32 councils and on the Scottish total, and `all_other` is their line. The UK and Great Britain then have White, Asian, Black and `all_other`, because a UK group is given only where every nation has it. No key is added either way. So files and pages read their groups from the record and never from a fixed list.

* **`furtherTotals`** (added 1 January 2027, section 13.5): `{ "yearBasis": { "2071": "fifty-years" }, "codes": ["K04000001", "E92000001", "W92000004"] }`. It names the one year past the last projected year and the only totals that have it. The year is **not** in the top `yearBasis`, so a reader that takes its years from there never meets it. Both figures of each named total hold the year under `years`, and its `population.years` runs to it. The key is absent where there is no further year. Readers: `totalYears(code)` gives a total's own years and `yearLabel()` the label "Illustration, fifty years on". The publish check refuses the year anywhere else in the three files.
* **Mixed and Other in Scotland:** a page does not work out the label. `notTestedInScotland(code, group)` and `groupYearLabel(code, group, year)` in `src/lib/uk-projections.ts` give it for the Scottish councils, Scotland, Great Britain and the UK, and for `all_other` where it holds either group.

### 2.5 Totals

1. **Totals:** England and Wales (`K04000001`), England (`E92000001`), Wales (`W92000004`), Scotland (`S92000003`), Great Britain (`K03000001`), the United Kingdom (`K02000001`). The first four are in six groups, the last two in five. White British is never given for the UK or Great Britain. Northern Ireland's own figures are its area record; its entry in `totals` holds population only, with `noneBecause` pointing there.
2. A total is worked out from the run's people, not from rounded shares, and rounded once. Scotland's part goes in from the run's own groups, before the floor.
3. Each area goes into the published total with its published figure. Where that is stopped, the second figure stands in and its code goes in `filledFromSecond`. On the working figures Northern Ireland is filled from 2041, so the published UK total from 2041 always holds one second figure or more, and the page says so.
4. The second total uses the second figure everywhere.
5. **`complete` is true only when every area has a figure.** Only then may the total be called Scotland, Great Britain, the United Kingdom or England and Wales. Otherwise it is "the areas shown", with `areasShown` of `areasInTotal` and `populationShownPct`. This can still happen: nobody knows yet whether a Scottish council will be stopped on both figures.
6. **No total has a range, in any nation.** The ranges are for one council at a time. Adding their ends would overstate the spread, and no test has measured the miss of a total. That is true of England and Wales by itself, and doubly so for Great Britain and the UK, where Scotland and Northern Ireland have none. `TotalYear` has no field for one and none is added. The page says: "No range is given for this total. The ranges on council pages are for one council at a time, and there is none for Scotland or Northern Ireland."
7. `population` is ONS, *National population projections: 2024-based*, principal projection, published 28 April 2026, every year from mid-2024 to mid-2061. It differs from the mid-2025 estimate, so no chart joins the two with one line.
8. With the Welsh control on, and `--national-control from-2026` for the other two nations (the default), every nation's `weights` add up to ONS's figure for it at 2031, 2041, 2051 and 2061. The publish script checks this to within one person for each nation and year. The other setting, `after-2047`, would not add up in 2031 or 2041, and is refused.
9. A page never adds up shares. It reads a total.
10. **`neitherFigure`** is a list of council codes on a total's year, in the year of `furtherTotals` only. Each has neither figure left in that year, and by section 13.5 goes into **both** totals with its second figure. In the published total the same codes are also in `filledFromSecond`; in the second total they are in `neitherFigure` alone, because that total uses the second figure everywhere. `complete` stays true. In every other year an area with neither figure makes the total "the areas shown" (rule 5). A page that gives the year names these councils.

### 2.6 Words and the switch

The two figures are headed "If each group keeps growing at the same rate" and "If each group keeps adding the same number of people". From 2041, wherever both appear:

> No test reaches this year. These are two ways of carrying the last decade forward. They are not a highest and a lowest, and the outcome can fall outside both.

Where only the second is shown, use the text in `UK_HORIZON_DESIGN.md`, section 1, including "The one that is shown is not a best estimate." The gap between the two is never called a range, never shaded, and no halfway figure is given.

**Beside every Scottish figure for Mixed or Other, if any is given,** and on the UK and Great Britain pages if they give those groups: that the test projected too few people in both, 46.3 per cent too few for Mixed and 59.1 per cent too few for Other (`SCOTLAND_BACKTEST_RESULT.md`, scored on the corrected mix), and that a change in how people answered or were coded may be part of it. "Tested step" describes the year. It does not say that a group did well.

**On every Scottish page with a projection:** that the England and Wales ranges did not hold for Mixed in Scotland, so no range is shown, and that the 2021 mix it starts from is an estimate and not a count.

**On Northern Ireland's page:** "tested on one area over one decade", that the test missed about half of the Black and Other groups, that no range has been tested, and that the second rule was not tested there.

**The switch.** `uk-projections.json` and `projections-second.json` are first committed with `status: "awaiting"` and empty `areas` and `totals`. While `uk-projections.json` says `awaiting`, every reader does what it does today and the built site is the same. The publish run sets both to `published`. So code can merge before the open decisions are made.

### 2.7 Version and date

* **First UK release: version 8.2.** The growth rule and its settings do not change; the Welsh control, the limits and the areas do.
* **If the second rule is ever adopted, that is version 9.0,** a release of its own, with ranges rebuilt first. `rules` would swap. No reader may assume which rule is published, which is why roles and rules have separate names.
* **Date:** `UK_RELEASE_DATE` in `src/lib/uk-release.ts` (new, session 1), one edit, with the token `{{uk-publish-date}}` for findings. `V81_PUBLISH_DATE` and its token stay, because they date past corrections.

### 2.8 What session 1 changes in the types file

`src/lib/uk-projection-types.ts` was written for all five cases. It is code, so this note does not edit it. Session 1, as its first commit:

| Now | Becomes |
|---|---|
| `AreaRanges`, and `ranges?` on `UkAreaRecord` | Removed |
| `status: "dropped"` and `droppedBecause` on the second file | Removed |
| `NationStatus` with `"none"`; result `"fail"` | Both removed. `"benchmark"` is added to the results, for England and Wales |
| `published` and `second` on `TotalRecord` may be null | Kept, for Northern Ireland's entry in `totals` only |
| `noneBecause`: "shown when published is null" | Kept |
| `multiple: number` in `StopReason` | Kept, four decimals. The builder refuses a multiple that is not a finite number (a group that starts from nought), because JSON cannot hold it |

### 2.9 Example records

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

A Scottish council in `uk-projections.json`, `areas`. It has no `ranges`. Its second figure is in `projections-second.json` under the same code.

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
    "notes": [{ "groups": ["asian"], "text": "PLACEHOLDER: the sentence on the largest miss, from the result note" }]
  }
}
```

Northern Ireland in `uk-projections.json`, `areas`. Its second figure is in the other file too.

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

The United Kingdom in `uk-projections.json`, `totals`.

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

**The rule.** Each forecast of each area is held to two tests by `forecastFails()` in `scripts/model/lib/horizon-design.mjs`: today's rule (25 per cent and three times its 2021 share), and growth over twenty years above the highest counted in any council of England and Wales. A forecast stops as a whole, for every group and every later year. The limits start at 2041. A group with under 1,000 people in 2021 is held to the first test only; in Scotland that is counted on `base2021`, not on the 2022 Census. White and White British are not tested.

| Working figures, with the Welsh control **off** | Published figure stops | Second figure stops |
|---|---|---|
| Enfield | 2041 | never |
| Ashfield | 2051 | never |
| Sunderland, North Warwickshire, Rhondda Cynon Taf, Caerphilly | 2061 | never |
| The 14 councils withheld today, apart from the years above | as today | never |
| Northern Ireland | 2041 | never |
| Scottish councils | **not known: no forecast has been made** | **not known** |

So in England and Wales the second figure stands alone in 1, 5 and 19 councils at 2041, 2051 and 2061. **These lists are worked out again on the release run and never copied from here.** Some margins are thin, and two of the councils are Welsh. A test may pin the list only after the run.

`UK_HORIZON_DESIGN.md` warned before the run that a group that tripled between its last two censuses may well go over the Mixed limit. Scotland's did. So a session building Scottish pages plans for many councils on the second figure alone, and for some with neither.

**One function for pages.** `src/lib/projection-horizon.ts` (new, session 1) answers from the files' own `withheldYears`, so that no page works the rule out for itself:

```ts
export type Shown = "both" | "published only" | "second only" | "withheld";
export function yearsShown(code: string, files?: ProjectionFiles): Record<ProjectionYear, Shown>;
export function figureFor(code: string, role: Role, year: ProjectionYear, files?: ProjectionFiles): Shares | null;
export function totalFor(code: string, role: Role, year: ProjectionYear, files?: ProjectionFiles): TotalYear | null;
```

`files` defaults to the live files, and tests pass a fixture. `ProjectionFiles` is `{ published, second, uk }`. `figureFor` gives null for a stopped year. **A surface with room for one figure shows the published one or nothing. It never falls through to the second.** Only totals fill in, and they say so.

**`projection-plausibility.ts` keeps its exports and signatures.** `plausibleThrough`, `isTruncated`, `publishableYears` and `publishableValue` read the area's own `withheldYears` when the switch is on, and work as today when it is off or the area carries no flag. `yearHasDiverged` and `withheldYearsFor` go on working the 25 per cent rule out from shares: `annotate_withheld_years.mjs` and `compare_growth_forecasts.mjs` call `withheldYearsFor`, and a function that read the flag could not be used to write it. For this release the flag is written from `forecastFails()`.

**Readers that are not guarded today,** or that the first draft missed:

| Reader | What it does now | Session |
|---|---|---|
| `src/pages/compare.astro`, line 74 | Shows the 2051 share with no check, live, for Barnet, Enfield, Hackney and Haringey. **PR 289 (draft) fixes it on its own, ahead of this release** | 4 checks it |
| `wbiPct2041` in `src/lib/site.ts`, line 185 | Read with no check by `national.astro`, `places/regions/[region].astro` and `places/index.astro`. Safe today; will show Enfield's 2041 after the release | 1 |
| `src/lib/place-downloads.ts`, the 2031 and 2041 rows | Not checked against withheld years. The same | 3 |
| `src/pages/pressure.astro`, line 130 | Shows each council's White British change from 2021 to 2041 from `fiscal-resilience.json`, a file of 7 September 2026 that no step of this release rewrites. Enfield's would stay on the page after its 2041 figure is stopped, and Welsh ones would no longer agree | 4 |
| `src/lib/pcon-demographics.ts` | Guarded, through `publishableValue`. But it feeds a projected White British share for 2051 on 632 constituency pages, which the first draft said did not exist | 4 |

## 4. The publish path

### 4.1 Scripts

| Script | State | Does |
|---|---|---|
| `scripts/model/lib/uk-steps.mjs` | To be written by session 2 | The steps as data, in the pattern of `v81-steps.mjs`. Output folder `data/model/uk/`, which git ignores |
| `scripts/model/run_uk.mjs` (`npm run model:uk`) | To be written by session 2 | Runs them, with input hashes, commit and a clean-tree check in the run record |
| `scripts/model/run_nation.mjs` | Exists; changed by session 2 | See "The Scottish lock" below |
| `scripts/model/build_uk_projections.mjs` | To be written by session 2 | Joins the nations, applies floor, limits and total rules, writes the three files into the run folder |
| `scripts/model/annotate_withheld_years.mjs` | Exists; changed by session 2 | Its record path is fixed to the v8.1 record today: takes it as an argument. Writes `reasons`, and can strip them again to prove no figure moved |
| `scripts/model/publish_uk.mjs` | To be written by session 2 | Checks only, unless given `--publish`. Writes `src/data/live` and `docs/model/uk-publish-record.json` |
| `scripts/model/publish_v81.mjs`, `docs/model/v81-publish-record.json` | Untouched | History |

**The Scottish lock.** `run_nation.mjs` refuses a forecast of Scotland only until `SCOTLAND_BACKTEST_RESULT.md` exists. **It exists now, so the code would make one.** Nothing but the rule stops it: **no Scottish forecast may be run until Tom has decided how Mixed and Other are treated.** Session 2's first commit puts a lock in its place, in the pattern of `requireApproved()` in `one-area-score.mjs`: a Scottish forecast is refused unless `docs/model/SCOTLAND_FORECAST_PROPOSAL.md` (being written by another session, not on this branch) is there and its status line says it is approved. The commit's tests use an invented nation. Two things wait for the decision: allowing `--movement gain --births shared` for Scotland, which the runner refuses today, and the treatment itself. The runner also labels a Scottish forecast "the nation has no approved back-test", which is out of date.

Steps, in order:

1. Control totals, `build_control_totals.mjs --wales-control npp-level`, set in `uk-steps.mjs` and not on a command line.
2. The v8.1 steps for England and Wales, with only that change and the version.
3. The England and Wales back-test again. It reads no control totals, so the same scores are expected; a difference stops the run. `UK_BACKTEST_CRITERIA.md` asks for it to be published with the release.
4. The second forecast for England and Wales: `run_hp_single_year.mjs --movement gain --births shared --format raw --output <file in the run folder>`.
5. ONS totals, `build_uk_national_totals.mjs`. This comes before the nations, whose forecasts read its output.
6. Both forecasts for Northern Ireland.
7. Both forecasts for Scotland, **as decided**.
8. `build_uk_projections.mjs`, then the report: every figure that moves from the live site, by council and field.

**The runs already made are inputs and not steps.** The two scored records in `docs/model/` are read by hash. No step makes a back-test of either nation.

### 4.2 What the publish script refuses

* An unfinished or dirty run, an input or output whose sha256 is not the one recorded, a run from a commit that is not on the branch.
* A scored record whose sha256 is not the committed one: Scotland `scotland-back-test-2026-12-31.json`, `8f6baf566c0dd76b39cc938ac1327fa934447fa53ef354a88e33c9c80701664b`; Northern Ireland `ni-back-test-2026-12-31.json`, `3fd88d2bc09717f3f69df46fd8ccd8fc56b6044bf33a4bcde498f03fc11fb40f`.
* A Scottish forecast made without the approved proposal, or by another treatment than the one it settles.
* Any council set other than 318; other than the 32 Scottish councils in the area registry; any Northern Irish district.
* An English field in 2.2 that differs from the live file.
* Shares outside 0 to 100 or adding up to more than 0.03 from 100; a group under the floor with its own figure; `all_other` holding one group.
* A nation's weights more than one person from ONS.
* Withheld years, reasons or totals that a second calculation in the script does not reproduce.
* **A range or a level on any Scottish or Northern Irish record, or on any total;** any range after 2041. A range in a year whose published figure is stopped is **not** refused in `ethnic-projections.json` (section 12, decision 1): the reader gives none and the built-site gate holds the pages to that.
* A total called complete with an area missing; a UK or Great Britain total in six groups, or with a group one nation has no figure for.
* A Scottish figure for Mixed or Other with no note.
* Local paths, dashes, simulation bands, leftover fixture markers.
* **`--publish` without an independent check record** (section 6.3) whose sha256 values are those of the three files.

### 4.3 The record

`docs/model/uk-publish-record.json`: version, commit, steps, input hashes, output hashes, the two result records with their hashes, the proposal with its hash, the check record with its hash, annotations. It also lists the councils whose published 2051 figure moved or stopped, which session 5 uses to date constituency pages. The annual change step runs as now, for the 318 only. No annual change is written for Scotland (11 years apart) or Northern Ireland.

### 4.4 Wales

* **Switched on in step 1.** Needs the owner's yes at publish, already set out in `UK_BACKTEST_CRITERIA.md`.
* **What moves:** projected shares, ranges (they sit around the figure), withheld years, `headlineStat` and `thresholds`, on 22 place pages, their CSVs, the Wales region page, its map, the national totals, the ledger, and the 2051 estimate on the 32 Welsh constituency pages.
* **By how much,** from the test run in `UK_NATIONAL_TOTALS.md`, which is not for publication: White British by up to 0.76 points at 2061 (Cardiff), any other group by up to 0.58 (Newport, Mixed). Council totals behind the shares fall by 10.9 per cent (Ceredigion) to 14.8 per cent (Merthyr Tydfil) at 2061. The release entry gives these from the release run.
* **Methodology:** the paragraph at `#wales-total` in `MethodologyV81.astro` and the matching text in `scripts/model/lib/hp-methodology.mjs` stop saying that Wales is not rescaled. They say that Wales is held to ONS's projection by age and sex, and that at mid-2061 this multiplies women aged 72 by 2.63 and women aged 83 by 0.56, with no limit on the factor (both figures read again from the release run).

## 5. The page inventory

"First" means needed for the first UK release. "Later" means it can follow. **M** marks a row whose words or groups wait for the Mixed and Other decision; it can still be built on fixtures.

### Pages that change

| Page or component | Change | When |
|---|---|---|
| `places/[slug].astro`, `ProjectionChart.astro`, `EthnicityTimeline.astro` | Second line and column, three year labels, the words in 2.6, second-only years with the reason | First |
| `place-downloads.ts`, `/data/places/<slug>.csv` | A row for each figure. `projected_ethnic_group_share` keeps its name and meaning; the second is `projected_ethnic_group_share_same_number`. No row for a stopped one, or for its range. The locator says `range=none;level=none` for Scotland | First |
| `long-horizon-caution.ts` | Kept for Mixed and Other after 2041, reworded so that it does not repeat the label | First |
| `search-listing.ts` | **Left alone.** It already asks `plausibleThrough`. An edit would re-date 632 constituency pages and every region page | none |
| `UkCouncilPage.astro`, the 32 Scottish council pages | Projection chart and table with both figures, floor line, why there is no range, the notes. The text saying the model covers England and Wales only goes. A council stopped on both figures shows its census count and the reason | First, M |
| The same component, 11 Northern Irish district pages | One sentence: no projection for districts, link to Northern Ireland's | First |
| Census by ethnic group on the 43 pages | Built on PRs 282 and 288, not on this branch | First |
| `index.astro`, `national-share.ts` | National share for all 318 councils from `totals.K04000001`, with the number filled from the second figure; label by year. **The weighting waits for question 2** | First |
| `national.astro` | Same total, both figures, links to the new pages; guard on 2041 | First |
| `compare.astro` | Blank with a reason where 2051 is stopped, through `figureFor` | First |
| `places/index.astro`, `places/regions/[region].astro` | Guard on 2041; text on what is covered | First |
| `area-finder.json.ts`, `crossing.ts`, `getAreasBelowWhiteBritishMajority()` | No code change expected: guarded through `projection-plausibility.ts`. Counts of councils under 50 per cent White British use 317, 313 and 299 as working denominators, worked out again | First |
| `constituencies/[slug].astro`, `pcon-demographics.ts` | The 2051 White British estimate changes on the 32 Welsh seats and on the two that take in Ashfield (Ashfield, Sherwood Forest), whose 2051 is stopped on the working figures. No second figure. **Ashfield is 94.6 per cent of the Ashfield seat** by postcodes, so the average as it stands would rest on the other 5.4 per cent. Show no estimate where the councils left hold under half the seat. Today no other seat is caught by that rule | First |
| `pressure.astro` | Enfield's change to 2041 is blank with the reason, and the page says its scores rest on an earlier model run. Making the scores again is a separate question | First |
| Maps: `map/indicators.ts`, `map/timeline.ts`, `map/group-projection.ts` | Published figure only, blank where stopped, with the reason in the table. In 2041 that is Enfield. `projection-surfaces.ts` keeps its values: timeline, place, county and region on, cards off | First |
| `MethodologyV81.astro`, `methodology.astro` | Both back-tests with every score, the failure on test 4 included; the growth study and why the second rule was not adopted; the two figures and the limits; Wales; the floor; Scotland's 2022 to mid-2021 step; what was decided on Mixed and Other | First, M for the last |
| Findings that quote projections | The ledger holds 185 current claims: 86 areas 56, Blackburn 39, Arab 25, NEWETHPOP 24, Birmingham 23, Roma 2, and 16 on pages. 135 of its 217 entries mention 2041 or later. All are derived again and any that move are corrected in a dated note | First |
| `about.astro`, `glossary.astro`, `sources.astro`, `llms.txt.ts`, `SiteHeader.astro` | Where they say the projections cover England and Wales; terms for the two figures; ONS 2024-based projection as a source | First |
| `/data/`, `sources.csv.ts` | New CSVs, the two measure names, the new source | First |
| `releases.astro` and the feed | One new entry (section 6.5) | First, M |
| `/housing/` | Applies projected mixes from its own older file. Not touched by this release; whether to run it again is a separate question | Later |
| `/your-area/`, `/schools/`, `/regional/` | Show no projected ethnic share. No change; a test that they carry no second figure | none |

### Pages that are added

All four routes and `NationProjectionPage.astro` are to be written by session 5.

| Page | Holds | When |
|---|---|---|
| `/places/united-kingdom/population-projection/` | ONS population to mid-2061; White, Asian, Black, Mixed and Other, both figures, no range | First, M |
| `/places/great-britain/population-projection/` | The same | First, M |
| `/places/scotland/population-projection/` | ONS population; six groups, both figures, no range; the back-test scores, the failure on test 4 included | First, M |
| `/places/northern-ireland/population-projection/` | ONS population; five groups. Both figures at 2031, the second only after, on the working figures. No range | First |
| `/data/projections/<slug>.csv` | One for each of the four. Every row has rule, year label, source | First |
| England and Wales pages of the same kind | The totals are in the file from the start | Later |
| Scottish councils on `/maps/`, `/compare/` and the council lists | Needs a rule for comparing 2022 with 2021 counts | Later |
| Share cards with any projected figure | Off, and stays off | none |

Each of the four must also read as a finished page when its total is "the areas shown" (section 2.5, rule 5).

No page, list or table is ordered by an ethnic group's figure. Councils are A to Z, nations in ONS code order.

### Sitemap, search and counts

* **Dates that move.** All 318 place pages, the region pages, and the 32 Scottish pages. On constituency pages, only the seats whose estimate moved: they all share one date rule today, so session 5 gives those seats the release date from the list in the publish record.
* **Dates that must not.** Council pyramids, population change pages, council lists, life expectancy, the other constituencies. `coverage.ts` must not import the new files, because pages that import it would be re-dated through `static-page-sources.ts`. County pages take their date from the counties folder, `council-lists.ts` and `GroupMaps.astro`, so those are not edited unless a county page's own content changes. On PR 288's branch the 32 Scottish pages, the 11 Northern Irish ones and the 43 pyramids each have a date and a fingerprint in `src/data/lookups/uk-council-pages.json`: update the first two and leave the pyramids.
* **Search.** The four new pages, with words for "projection", "forecast" and "2061"; `scripts/check/search-index-coverage.mjs` holds it, and `site-reach.mjs` that they are linked.
* **Counts.** `PLACE_COUNT` stays 318 and `UK_ONLY_COUNCIL_COUNT` 43. Copy such as "318 councils with a projection" becomes a function in the new readers, not a new constant in `coverage.ts`.
* **`CLAUDE.md`:** one section on the UK release, and the v8.1 section marked as the rule for the published figure.
* **`dataset-coverage.json`:** a line for each new file. Both hold councils and nations together, which `DatasetLevel` has no value for yet: session 1 adds one. `canReport()` must refuse a Northern Irish district.

## 6. Tests and gates

### 6.1 In the test suite

| Test | State | Holds |
|---|---|---|
| `tests/uk-projections.test.ts` | Session 1; pins by session 2 | Shapes; no `ranges` on any record; the two result records by hash; council sets; 318 untouched; every total worked out again from shares and weights to within 0.02 points (where a floor hides a group, that the total lies between nought and all of the line being that group) |
| `tests/projection-horizon.test.ts` | Session 1 | `figureFor` null where stopped; every `withheldYears` and reason worked out again from the files. A folded Scottish group's shares are not in the files, so there the test checks only the groups that are, and the publish script and the independent check hold the rest |
| `tests/projection-plausibility.test.ts`, `projection-withheld.test.ts` | Exist; session 1 extends | The old rule still holds when the switch is off |
| `tests/uk-fixtures.test.ts` | Session 1 | Each fixture is valid, adds up and carries its marker; no fixture value reaches `src/data/live` |
| `tests/uk-projection-pages-layout.spec.ts`, `tests/scottish-projection-layout.spec.ts` | Session 5 | No script, axe in both schemes, 390 px |
| `tests/pre-run-checklist.test.mjs` | Exists; session 2 adds | The Scottish lock. Its present test of the refusal is skipped now that the result note exists |
| `tests/projection-claims.test.ts`, `map.test.ts`, `majority-counts.test.ts`, `pcon-rollup-weight.test.ts`, `coverage.test.ts`, `uk-councils.test.ts`, `sitemap-lastmod.test.ts` | Exist | Extended by the session that owns the code |

### 6.2 On the built site

`scripts/check/published-projection-levels.mjs` checks London levels, 2041 levels, simulation bands and one token today. Session 2 adds these, and it fails on any:

1. **A range or a level on a Scottish or Northern Irish page or CSV, or beside any total.** A sentence that says there is none is allowed, and so is the back-test table on the methodology page and the Scottish page.
2. A range on any 2051 or 2061 figure.
3. The two figures described as a range, highest and lowest, likely, cautious or best estimate. The approved sentences that deny it are allowed as written.
4. White British in a sentence, table or CSV about the UK, Great Britain or Northern Ireland.
5. A total carrying a nation's name where `complete` is false.
6. A stopped figure anywhere.
7. A year from 2041 with no label on a page that shows its figure.
8. A Scottish, UK or Great Britain figure for Mixed or Other on a page without the note.
9. The unfilled token `{{uk-publish-date}}`, or the fixture marker.

The rest of the checks in `deploy.yml` run as they are. Once, before publish, the sitemaps of the live and release builds are compared, and each changed date is explained in the pull request.

### 6.3 The independent check

Another session, with its own code, imports nothing from `scripts/model` or `src/lib`. From the raw run output, the census files and ONS's zips it works out again every share, floor, stop, reason, total and count of filled areas, for every area, year and figure. It compares 296 English councils with the live file. It reads a sample of built pages and CSVs of every kind against the files. It writes `docs/model/uk-publish-check.json` with the sha256 of the three files, what it compared and every difference. Any difference holds the release until explained. It does not repeat either scored run.

### 6.4 Before the owner is asked to publish

Full test suite, `astro check`, `BUILD_OG=1` build and Playwright green on the release commit; the check record; the report of what moves; Welsh changes read page by page; a Lighthouse run on one place page and the UK page. Then the owner's yes, for the release and for Wales by name.

### 6.5 Sister sites and the release entry

* **`docs/projection-withheld-years.md`:** `withheldYears` means what it did and gains 7 council-years on the working figures. The file still holds 318 areas. `reasons`, `yearBasis` and `limits` are new and can be ignored. Do not read `projections-second.json` without its labels. Welsh shares have moved.
* **Asylum Stats** syncs after the release, in its own pull request. Until then it shows version 8.1, and says so.
* **The release entry** says in plain words: what is new; what each result was, with Scotland's failure on test 4 and what it means; what was decided on Mixed and Other; what moved on Welsh pages and by how much; which published figures are no longer shown and why; and that the national share now covers every council, with old and new figures.

## 7. The build split

### 7.1 The branch

`claude/uk-release`, cut by the manager session. It needs no merge to `main` first, but it must hold all of these, since they edit the same files:

| What | State on 31 December 2026 | Conflicts with this branch |
|---|---|---|
| This branch (PR 287), with PR 286 and, through it, 280 and 285, and `main` with 281, 283 and 284 | Draft | |
| PR 288 (Scottish census block), stacked on 282 (Northern Ireland's) | Draft | `.gitignore`, `data/model/INPUTS.json`, `tests/sitemap-lastmod.test.ts` |
| PR 289 (the live fix to `/compare/`) | Draft | None |

Keep both sides of each. Each session branches from `claude/uk-release` and merges back through the manager. Nothing under it reaches `main` with the switch on before the owner's yes.

**If a session needs a line in a file it does not own, it asks the owner of that file through the manager.** It does not edit it.

### 7.2 What can start before the Mixed and Other decision

| Session | Builds | Model | Before the decision | Waits for it |
|---|---|---|---|---|
| **1. Data contract** | Types, readers, fixtures, the switch, guards in shared code | Opus | **All of it** | Nothing |
| **2. Run and publish** | Lock, run, assembly, publish, annotation, built-site gate | Opus | The lock first; then the steps, assembly, refusals and gate, a dry run on England, Wales and Northern Ireland, and an invented nation of 32 | Scotland's treatment, both Scottish forecasts, the release run |
| **3. England and Wales place pages** | Two figures and labels on 318 pages, CSVs, `/data/` | Opus | **All of it**, once 1 is merged | Nothing |
| **4. National surfaces and maps** | Home, national, compare, regions, places list, constituencies, pressure, maps | Opus | **All but the home page share,** which waits for question 2 | Nothing |
| **5. Nations and Scottish councils** | Four new pages, 32 Scottish pages, search, sitemap, coverage | Opus | Every page on the fixtures; Northern Ireland's in full | The words on Mixed and Other, and which groups Scotland, Great Britain and the UK show |
| **6. Words and ledger** | Methodology, findings, ledger, release entry, sister note, `CLAUDE.md` | Opus | The methodology: both results, the two figures, the limits, Wales, the floor | The paragraph on Mixed and Other. Ledger, findings and release entry wait for the run |
| **7. Independent check** | Section 6.3 | Opus | Nothing | The release run |

### Session 1: data contract

* **Owns:** `src/lib/uk-projection-types.ts`; new `src/lib/uk-projections.ts`, `src/lib/projection-horizon.ts`, `src/lib/uk-release.ts`; `src/lib/projection-plausibility.ts`, `projection-ranges.ts`, `ethnic-projections.ts`, `site.ts`, `markdown-publish-date.ts`; `astro.config.mjs`; both new files in `src/data/live/` as `awaiting`; `src/data/lookups/dataset-coverage.json`, `src/lib/areas/dataset-coverage.ts`; new `tests/fixtures/uk-projections/`, and tests of these.
* **First commit:** the edits to the types in section 2.8.
* **Three fixtures,** each a complete set of the three files, made by a small script from flat invented shares:
  * `complete`: every area has a figure. Among the Scottish councils, one shows both figures, one the second only from 2041, one has a floor line. Mixed and Other are given, with notes.
  * `incomplete`: the same, with one Scottish council stopped on both figures, so Scotland, Great Britain and the UK are "the areas shown".
  * `folded`: Mixed and Other have no figure in Scotland and are one line there, and in Great Britain and the UK.
* Each carries `"fixture": "INVENTED VALUES, NOT A PROJECTION"` at the top. The England and Wales part reuses the live 318 records with invented second figures. A build with the environment variable `UKD_UK_FIXTURE=<name>` swaps them in through an alias in `astro.config.mjs`, and a build hook there writes the marker into every page. CI and deploy never set it.
* **`wbiPct2041` in `site.ts`** goes through `figureFor`, so it can be empty. Session 1 makes the smallest edit its three unguarded readers need to pass the type check, before session 4 starts on them. Paths for the four new pages are added here.
* **Done when:** with the switch off, the built site is the same file for file as before; each fixture builds; every function in section 3 is tested on every fixture.

### Session 2: run and publish

* **Owns:** `scripts/model/` (all of it), `package.json` scripts, `scripts/check/published-projection-levels.mjs`, `docs/model/uk-publish-record.json`, and tests of these.
* **First commit:** the Scottish lock (section 4.1). It is small and should reach `main` with PR 286 or straight after it.
* **Never:** a back-test of Scotland or Northern Ireland, in any form. Before the proposal is approved, no command with `--nation scotland` at all.
* **Inputs:** the types, the model notes, `horizon-design.mjs`, held inputs through `link_inputs.mjs`. Scotland's built input files are outside git, in the checkout that made the scored run.
* **Also puts right,** since they are comments and labels in its files: `horizon-design.mjs` still says the design is "proposed and not approved", `nation-config.mjs` that neither nation has a back-test, and `run_nation.mjs` the label named in section 4.1.
* **Done, before the decision, when:** a dry run on England, Wales and Northern Ireland assembles with the 296 English councils equal, and `publish_uk.mjs` refuses it because Scotland is missing; an invented nation of 32 stands in for Scotland and assembles both ways, with Mixed and Other given and folded; every refusal in 4.2 has a test that sets it off.
* **Done, after it, when:** the release run is made from a committed, clean tree and its report is written.

### Session 3: England and Wales place pages

* **Owns:** `src/pages/places/[slug].astro`, `ProjectionChart.astro`, `EthnicityTimeline.astro`, new `src/components/TwoFigures.astro` (labels, words, table; session 5 uses it), `long-horizon-caution.ts`, `search-listing.ts` (left alone unless a test fails), `place-downloads.ts`, `src/pages/data/places/[slug].csv.ts`, `src/pages/data/index.astro`, `src/pages/data/sources.csv.ts`, and tests of these.
* **Gives session 5 first:** `TwoFigures.astro`, with props `{ published, second, ranges, scheme, notes, yearsShown }`, on the first day. `ranges` is optional and only this session's pages pass it. The rows come from the keys of the shares, so that a line of folded groups needs no new code.
* **Done when:** a council that shows both, one second only at 2061, Enfield, a London borough and a Welsh council are right, with no script and at 390 px; CSVs read back equal to the files; page weight within the present gate.

### Session 4: national surfaces and maps

* **Owns:** `src/pages/index.astro`, `national.astro`, `compare.astro`, `pressure.astro`, `src/pages/places/index.astro`, `places/regions/[region].astro`, `constituencies/[slug].astro`, `area-finder.json.ts`, `src/lib/national-share.ts`, `crossing.ts`, `pcon-demographics.ts`, `src/lib/map/`, and tests of these.
* **Starts `compare.astro` from PR 289,** which adds `src/lib/compare-projection.ts`; session 4 owns that too.
* **Done when:** no surface shows a stopped year on any fixture; national shares equal `totals`; map values re-read from the files; map weight gates pass; county pages are the same as before except where a council is blank.

### Session 5: nations and Scottish councils

* **Owns:** `UkCouncilPage.astro`, `src/lib/uk-councils.ts`, new `src/components/NationProjectionPage.astro`, the four new `population-projection.astro` routes, new `src/pages/data/projections/[slug].csv.ts`, `src/pages/sitemap.xml.ts`, `src/lib/static-page-sources.ts`, `src/pages/search-index.json.ts`, `src/lib/site-search.ts`, `src/pages/llms.txt.ts`, `src/lib/coverage.ts`, `SiteHeader.astro`, `src/pages/population-pyramids/index.astro`, `src/data/lookups/uk-council-pages.json` (from PR 288), and tests of these.
* **Done when:** the UK, Great Britain, Scotland, Northern Ireland and a Scottish council render on all three fixtures and read as finished pages on `incomplete` and `folded`; the reason for no range is on every Scottish and nation page; the sitemap comparison shows no unexpected date.

### Session 6: words and ledger

* **Owns:** `src/components/methodology/`, `src/pages/methodology.astro`, `about.astro`, `glossary.astro`, `sources.astro`, `src/content/findings/`, `src/lib/projection-claims.ts`, `src/data/lookups/projection-claims.json`, `src/lib/model-evidence.ts`, the release entry, `docs/projection-withheld-years.md`, `CLAUDE.md`, `docs/REFRESH.md`, and tests of these.
* **Copies Scottish and Northern Irish scores from the two scored records,** not from this note. The figures in the result notes are working figures until the owner publishes.
* **Done when:** before the run, methodology reads right with one marked gap for the decision; after it, every ledger claim is derived again with none skipped, findings that moved carry a dated correction, and the entry's figures come from the publish report.

## 8. Questions for the owner

**Answered, and closed.**

1. **If Scotland fails and the second rule is also outside its limits there, is the second figure dropped everywhere?** Answered by Tom on 31 December 2026, before the run: **yes** (`SCOTLAND_PRE_RUN_CHECKLIST.md`, "The go-ahead"). **Moot:** Scotland did not fail and the second rule was within its limits, so the second figure stays.

The first draft's question 4, whether a release goes ahead without Scotland, fell away with the result.

**Questions 2, 3 and 4 below were answered by Tom on 1 January 2027, each yes as recommended. Section 13 records them.** They are kept here as they were asked.

2. **Should the national share weight councils by projected population, not 2021 population?** The home page uses 2021 populations, which gives 50.85 per cent White British at 2061 under the design. The totals must use projected populations, which gives 51.44 for the same councils. Two figures for one thing would be on the site. **Recommended: projected population everywhere.** Both are working figures from before the Welsh change (`UK_HORIZON_DESIGN.md`, section 4). *Waits on it: the home page share in session 4, and the ledger claims on it in session 6.*
3. **How are Scotland's Mixed and Other treated in a forecast?** The model gave 54 per cent of the Mixed people in the 2021 mix and 41 per cent of Other, and a ratio fitted on 2011 to 2022 would carry a likely change in how people answered forward as if it were growth (`SCOTLAND_BACKTEST_RESULT.md`). Another session is writing the options as `docs/model/SCOTLAND_FORECAST_PROPOSAL.md`. **Recommended: decide it from that proposal, before any Scottish forecast is run or seen.** This note recommends no treatment. *Waits on it: every Scottish forecast, so the release run and all that follows; the parts of sessions 5 and 6 marked in 7.2.*
4. **Does release 8.2 go ahead on the present rule?** The rule fixed before the run did not recommend the second one. **Recommended: yes.** *Waits on it: the release run. Everything before that is built with the switch off.*

**What the decision on question 3 has to say, so that the build can follow it:**

1. How the two groups are projected in Scotland, under each of the two rules.
2. Whether each is given a figure, for councils and for Scotland, or goes in one line.
3. If it goes in one line, whether that line is still held to the limits in section 3. A stop on Mixed takes the whole council's forecast with it, so this may decide how many Scottish councils show a published figure.
4. Whether the UK and Great Britain then show Mixed and Other. By the present rule they do only if every nation does.

Asked at publish and not now: the yes to the release itself, and to the Welsh change by name.

## 9. The start list

| Order | Who | Needs merged | Needs decided | Model |
|---|---|---|---|---|
| 1 | The manager cuts `claude/uk-release` (7.1) | Nothing in `main`; PRs 287, 288 and 289 brought together on the branch | Nothing | Manager |
| 2 | **Session 1**, and **session 2** as far as 7.2 allows, side by side. Session 2's lock is its first commit | Step 1 | Nothing | Opus, both |
| 2 | **Session 6**, methodology only, beside them | Step 1 | Nothing | Opus |
| 3 | **Session 3**, `TwoFigures.astro` first | Session 1 | Nothing | Opus |
| 3 | **Session 4**, beside it | Session 1 | Question 2, for the home page share only | Opus |
| 3 | **Session 5**, a day behind session 3 | Session 1, `TwoFigures.astro` | Nothing for the fixtures. Question 3 to finish | Opus |
| 4 | Every file, flag and test this note names, checked against the merged branch | Sessions 1 to 5 | Nothing | Sonnet |
| 5 | **Session 2**, the release run and its report | All of the above | **Questions 3 and 4** | Opus |
| 6 | **Session 6**, ledger, findings and release entry | The run | Question 2 | Opus |
| 6 | **Session 7**, the independent check, by a session that built nothing | The run | Nothing | Opus |
| 7 | Sitemap comparison, Welsh pages read against the report, axe and 390 px sweep | Everything | Nothing | Sonnet |
| 8 | The owner | Section 6.4 complete | The release, and Wales by name | Tom |

## 10. What was wrong in the first draft

Found on 31 December 2026 by checking it against the code, the notes and the branches. All are corrected above.

1. **The Scottish forecast is no longer locked by the code.** The draft relied on a lock that opened when the result note was committed (4.1).
2. **Constituency pages do show a projected share:** White British in 2051, on 632 pages. The draft said they showed none. Welsh seats and two that take in Ashfield will change (sections 3 and 5).
3. **`/pressure/` shows a change to 2041 for each council,** from an older file. The draft said it showed none that the release moves (sections 3 and 5).
4. **`group-schemes.mjs` does not map Scottish or Northern Irish groups.** Its slots are empty (2.4).
5. **`withheldYearsFor()` cannot read the flag it is used to write.** The draft had every export of `projection-plausibility.ts` do so (section 3).
6. **CI cannot work out every stop again.** A folded Scottish group's shares are not in the files (6.1).
7. **An edit to `search-listing.ts` re-dates 632 constituency pages,** which the draft both asked for and forbade. It is now left alone.
8. **ONS totals come before the nations' forecasts,** which read them. The draft had them after (4.1).
9. **`forecastFails()` gives no `test` name, and an unrounded multiple** (2.2).
10. **The floor code does not join a second group to a lone one** (2.4). The draft did not say it was unwritten.
11. **Out of date since the draft:** PRs 281, 283 and 284 have merged, and the bar on merging before the scored run has lapsed (7.1).
12. **The Ashfield constituency would have shown a figure for 5.4 per cent of itself** (section 5).
13. **No session owned** `pcon-demographics.ts`, `constituencies/[slug].astro`, `pressure.astro` or `data/places/[slug].csv.ts`.
14. **Session 4 was given to Sonnet.** It builds pages, so it is now Opus. Sonnet has the two checking steps.

## 11. What was not checked

* Nothing was built or run for this note. No model was run and no Scottish projected figure was worked out. The examples were checked to parse, to add up and to fit the types.
* The figures quoted come from the notes named beside them. The 7 council-years, the denominators and the national shares are from runs with the Welsh control off.
* How many Scottish councils will show the published figure, the second only, or neither.
* `SCOTLAND_FORECAST_PROPOSAL.md` had not been committed when this was written, so nothing here is taken from it.
* Whether the horizon module can be imported by both the site and the scripts as it stands was not tried. If the type check objects, session 1 adds a declaration file and does not copy the limits.
* How readers take two figures. The design suggests showing it to a few people first.

## 12. Decisions taken by the manager session after the first build wave (31 December 2026)

These settle points the first wave of sessions raised. Where one differs from a section above, this one holds.

1. **A range in a stopped year stays in the file.** Section 2.2 keeps `ranges` for the 296 English councils equal to the live file, and section 4.2 refused a range in a stopped year. Both could not hold: Enfield has a 2041 range and its published figure stops at 2041. Section 2.2 wins, so that no live English value moves. `publish_uk.mjs` does not refuse it; `projection-ranges.ts` gives no range for a stopped year; rule 2 of the built-site gate and a test that names Enfield hold the pages and CSVs to that.
2. **The last projected year is a setting.** It is `LAST_YEAR` in `scripts/model/lib/projection-years.mjs` for the run and the keys of `yearBasis` in `uk-projections.json` for the site (`projectedYears()`). No session types the four years out. A year with no approved limit is refused by `forecastFails()`, `run_uk.mjs` and `publish_uk.mjs`. The invented fixtures alone apply the limits as far as their own years run, so that the fixture called `longer` can carry 2071.
3. **Nothing is run past 2061 for publication** until the owner has decided the amendment in `docs/model/UK_HORIZON_AMENDMENT_2071.md` (draft PR 294). He asked on 31 December 2026 that the model reach the decade in which White British people become fewer than half of England and Wales.
4. **Files that had no owner.**
   * `src/data/live/projection-scenarios.json` and the re-run of the same-model alternatives for 8.2: session 2. It is a step of the run.
   * `src/lib/projection-scenarios.ts`, and the one line in `src/content.config.ts` that lets a finding's `updated:` take `{{uk-publish-date}}`: session 6.
   * `src/pages/your-area.astro`: session 4.
5. **For the page sessions.** Build on a fixture with `UKD_UK_FIXTURE=<name> npm run build` (`complete`, `incomplete`, `folded`, `longer`). Ask `projection-horizon.ts` what to show (`yearsShown`, `figureFor`, `totalFor`, `stoppedBecause`); do not work it out again on a page. A static route is built whatever the switch says, so each new page uses `getStaticPaths` that returns nothing while `ukReleaseOn()` is false. Session 4: the region page prints "-%" where 2041 is stopped, and `/national/` leaves that council out of its table; both are to be put right.
6. **The model version.** One `modelVersion` on all three published files. `model-evidence.ts` accepts 8.1 and 8.2.

## 13. The owner's decisions of 1 January 2027

Tom approved all of these on 1 January 2027, each as recommended. Where one differs from a section above, this one holds.

1. **The national share weights councils by projected population**, on the home page and everywhere else (question 2). `HOME_SHARE_WEIGHTING` in `src/lib/national-share.ts` is `"projected"`. One figure for one thing.
2. **Scotland's Mixed and Other (question 3): option D of `SCOTLAND_FORECAST_PROPOSAL.md`.** Its treatment line reads `hold-mixed-other`. In Scotland only, Mixed, and Other apart from Arab, are carried forward with everyone's ratio for the same council, sex and age, in both figures; births still move them; Arab and every other group stay on their rule. To the four points section 8 asks for: (1) as just said, under each of the two rules; (2) each group has a figure of its own, for councils and for Scotland, so six groups are published; (3) nothing is folded into one line, and both groups are still held to the limits in section 3, the release run reporting how many Scottish councils that stops; (4) Great Britain and the United Kingdom show Mixed and Other. The two groups carry the label "Not tested in Scotland", with the proposal's words, because the scored run does not cover this treatment.
3. **Scotland has no ranges**, and the one sentence on past misses the proposal gives is used in their place. No level, ever.
4. **Release 8.2 goes ahead on the present rule** (question 4). The yes to publishing it, and to the Welsh change by name, is still asked at publish.
5. **One more step, 2071 (`UK_HORIZON_AMENDMENT_2071.md`, all six answers).** 2071 is given for three totals only: England and Wales, England, and Wales. Council pages, maps and council CSVs end at 2061, and so do Scotland, Northern Ireland, Great Britain and the United Kingdom. The crossing is stated as a decade on both figures ("between 2061 and 2071" on the published figure beside what the second shows), never as a single year, and always as White British, with the share of all White groups given beside it. After 2061 each council keeps its 2061 share of its nation in the control totals, in place of the straight line; no figure to 2061 may change, and the run proves it. The three councils with neither figure in 2071 go into the totals with their second figure, with the number stated. It is part of 8.2. The rule that every area and total holds the same years is loosened for these three totals and nothing else; the limits for 2071 are the amendment's.
6. **Still the owner's own jobs, and not waited for:** the NRS write-in workbook and tables MV202 and UV203, which need a browser. **Still to be written:** a separate note that looks at Northern Ireland's Mixed group in the same way (its cohorts grew 1.59 times, against 1.08 the decade before); it is wanted before the independent check reads the release.
7. **Scotland's Arab group: the release run stands.** Decided on 1 January 2027, after the run. Arab stays on its own rule in Scotland, as approved in point 2. There is no new run, no hold and no stop for it. Every Scottish surface that gives a projected figure for the Other group, or for the line that holds it, carries one sentence on where the growth comes from: `scottishOtherGrowth()` in `src/lib/nation-projections.ts`, on the council pages, Scotland's page, the methodology page and the `ukd-uk-projections` line of `sources.csv`. It gives no cause for the rise from 2011 to 2022, and it is not a range. Its wording was approved on 1 January 2027; a change to it needs a new yes. So was the line beside it on why the two figures can be close (`SCOTTISH_CLOSE_FIGURES`), which covers Mixed, and Other apart from Arab, and not Arab.

   What the sentence rests on, from the run's workings (every council added up, people):

   | Year | Arab, published | Other apart from Arab, published | Arab, second | Other apart from Arab, second |
   |---|---|---|---|---|
   | 2021 | 21,152 | 25,471 | 21,152 | 25,471 |
   | 2031 | 41,234 | 29,518 | 36,734 | 28,499 |
   | 2041 | 73,036 | 31,270 | 53,070 | 29,712 |
   | 2051 | 122,797 | 30,844 | 70,816 | 29,463 |
   | 2061 | 194,807 | 28,781 | 89,219 | 28,201 |

   So Arab is 98 per cent of the growth in Other from 2021 to 2061 on the published figure, and 83 per cent of it to 2031, which is why the sentence says "by 2061". On the published figure Arab grows 1.95, 1.77, 1.68 and 1.59 times in the four decades. The rate slows, but the number of people added rises each decade, so the sentence says "at a rate that slows". The second figure is much lower by 2061 and not in 2031. A new run needs these three statements checked again.

