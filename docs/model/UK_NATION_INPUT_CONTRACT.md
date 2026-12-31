# What the Scotland and Northern Ireland input builds must write

Written 31 December 2026. This is the agreement between the scripts that read each nation's published tables and the runner that projects them (`node scripts/model/run_v81.mjs --nation <id>`). England and Wales does not use it: a run that names no nation is the v8.1 run, unchanged.

The ids are those of `scripts/model/lib/nation-config.mjs`: `scotland` and `northern-ireland`.

## Who writes what

Everything sits in `data/model/nations/<id>/`, which git ignores.

| File | Written by | Holds |
|---|---|---|
| `forecast/groups.json` | input build | the ethnic groups the forecast runs in |
| `forecast/census_2011.json` | input build | 2011 Census, today's councils |
| `forecast/census_2021.json` (Northern Ireland) or `forecast/census_2022.json` (Scotland) | input build | latest census, today's councils |
| `backtest/groups.json` | input build | the groups common to all three censuses |
| `backtest/census_2001.json` | input build | 2001 Census, today's councils, or the whole nation (see below) |
| `backtest/census_2011.json` | input build | 2011 Census in the back-test's groups |
| `backtest/census_2021.json` or `backtest/census_2022.json` | input build | latest census in the back-test's groups |
| `backtest/estimates_2001.json` (Scotland only) | input build | mid-2001 estimates by council, sex and single year of age |
| `council_projections.json` | input build | the publisher's own council projections, 2022 to 2047 |
| `control_totals.json` | the runner | council totals by sex and age, 2025 to 2061 |
| `run/` | the runner | outputs, back-test score and run records |

The two folders exist because a back-test may need fewer groups than the forecast (England and Wales fits its back-test on 16 and its forecast on 19). Groups may be merged before a run and never after one (`UK_BACKTEST_CRITERIA.md`).

The runner takes the mid-year estimates it needs from `src/data/live/age-pyramids-uk.json`, which is committed. **Do not supply them**, except mid-2001 for Scotland: that file starts at mid-2011, and Scotland's 2001 and 2011 censuses are moved to mid-year together. It takes the national totals from `data/model/uk_national_totals.json`.

## Rules for every file

1. **Codes** are the 43 council codes in `src/data/live/age-pyramids-uk.json` (`S12...` and `N09...`). Where a census table uses an older code for the same council, write today's code and list the change in `recoded`: `{ "<old>": "<new>" }`. Every council must be there. A council that cannot be filled is an error, not a gap to leave quietly.
2. **Units** are persons. Not shares, not thousands. Decimals are allowed where a band has been split. Do not round them. The runner does not round cells for these nations.
3. **Ages** are 0 to 89 and then 90, meaning 90 and over. Sexes are `"M"` and `"F"`.
4. **Missing is not nought.** Write 0 only where the table prints nought. Where a figure is withheld, stop.
5. `sources` is a list of `{ "id", "file", "sha256", "publisher", "title", "table", "edition" }`, one for each file read, with `id` as in `data/model/INPUTS.json`.

## `groups.json`

```json
{
  "nation": "northern-ireland",
  "source": { "publisher": "...", "title": "...", "table": "DT-0035", "edition": "Census 2021" },
  "groups": [
    { "code": "WHI", "label": "White", "broad": "white", "uk": "white",
      "from": { "2011": ["White"], "2021": ["White"] } },
    { "code": "IRT", "label": "Irish Traveller", "broad": "irish_traveller", "uk": "white",
      "from": { "2011": ["Irish Traveller"], "2021": ["Irish Traveller"] } }
  ]
}
```

(The two groups shown are an example of the shape, not a decision on the list.)

* `code` is short and unique. `from` gives, for each census year in that folder, the printed categories added together to make the group, word for word. Each printed category goes in exactly one group.
* `broad` is the group the nation's own pages and the back-test use. Where it matches one of the criteria note's groups, use the note's name exactly: `white`, `white_british`, `white_other`, `asian`, `black`, `mixed`, `other`. A back-test is scored only on these, so in `backtest/groups.json` every `broad` must be one of them, and a nation with one White group uses `white`.
* `uk` is one of `white`, `mixed`, `asian`, `black`, `other`. White British is never a UK group.
* **Irish Traveller, Gypsy/Traveller, Roma and Showperson count towards UK `white`**, because England and Wales counts "Gypsy or Irish Traveller" and Roma there. If a census year forces one of them into another group (Northern Ireland had no Roma category in 2011), say so in `ukNote` on that group. Without the note the file is refused.

## `census_<year>.json`

The same shape as the England and Wales base.

```json
{
  "nation": "northern-ireland",
  "year": 2021,
  "censusDay": "2021-03-21",
  "coverage": "councils",
  "ethnicGroups": ["WHI", "IRT"],
  "ages": [0, 1, 2],
  "areas": {
    "N09000001": { "WHI": { "M": { "0": 700.5, "1": 712.25, "90": 80, "total": 50000 }, "F": {} } }
  },
  "ageMethod": "in words: which ages are counts and which are split from bands, and how",
  "recoded": {},
  "sources": []
}
```

* Figures are for **census day**. Do not move them to mid-year. For Scotland the runner does that, on both censuses together, with `moveCensusPair()` (`UK_CENSUS_INTERVAL.md`).
* `ethnicGroups` equals the codes in that folder's `groups.json`, in the same order, and `ages` is every age from 0 to 90 (cut short above).
* `total` is the sum of the 91 ages, to within 0.01.
* Single years are needed for each group. Where the table has bands, split them with the all-person single year figures for the same council and sex, and end on the group's own band total. Say so in `ageMethod`. Where the publisher perturbs each table separately, so that the groups do not add to its own all-person table, scale the group bands to the all-person total first, and give the largest gap in `ageMethod`. Northern Ireland's 2021 tables need this (7 persons at most).

**2001 on councils.** The 2001 tables are printed on the councils of their day (Scotland's S201 on Council Area 2003), so the file must also give:

```json
"geography": "Council Area 2003",
"printedAreas": [{ "code": "S12000005", "name": "Clackmannanshire", "council": "S12000005" }]
```

* `printedAreas` has one row for each council, with the code and name exactly as the table prints them and today's code beside them. Leave `code` out if the table prints none.
* The check refuses the file if a printed code is not one of today's, if a printed name is not the name of the council it is put under, if a council is missing or there twice, or if `recoded` is filled in. "Eilean Siar" and "Edinburgh, City of" are accepted as printed forms of the same names.
* A refusal is meant to stop the work. Find out from the publisher's code history whether the area changed or only its code, write down what was found, and change the check on purpose. Do not change the code in the build.
* **Matching names do not prove matching boundaries.** If the table prints names and no codes, a council whose boundary has moved since 2003 passes this check. Look for that when the file arrives.

**2001 on the whole nation.** If a 2001 table cannot be put on today's councils, write `"coverage": "nation"` and one area under the nation's code (`N92000002`, `S92000003`). Also give `councilTotals`, `{ "<council>": { "<group>": persons } }`, for all ages in 2001 if a table exists on today's councils, because test 4 needs each council's own change from 2001 to 2011. The runner then gives every council the nation's ratios. Two warnings go with it:

* The criteria say the run needs 2001 by ethnic group, age and sex "for today's councils", and "No past tables, no test, no figures" (rule 5). A back-test on national ratios does not meet that as written. The scorer prints this and does not report a pass. The rule stays as written (decided by the manager session on the owner's delegation, 31 December 2026).
* It tests a different model from the forecast, which uses each council's own ratios.

## `council_projections.json`

```json
{
  "nation": "northern-ireland",
  "publisher": "...", "title": "...", "edition": "2022-based", "variant": "principal",
  "years": [2022, 2023], "ages": [0, 1, 2],
  "areas": { "N09000001": { "name": "...", "M": { "2022": [900, 910] }, "F": {} } },
  "sources": []
}
```

Every year from 2022 to 2047, and 91 figures in each row. As published: no rescaling, no extension after 2047, no rounding of your own. The runner reads 2025 onwards.

## `backtest/estimates_2001.json`, Scotland only

```json
{ "nation": "scotland", "year": 2001, "areas": { "S12000005": { "M": [900, 910], "F": [880, 890] } }, "sources": [] }
```

The publisher's mid-2001 estimate as now revised, on today's councils, 91 figures in each row. The back-test needs it; the forecast does not.

## What the runner does with them

**Northern Ireland is run as one area.** Its files stay on the 11 districts, and the runner adds them up. It makes no district figures. **A group under 1,000 people in an area at the latest census gets no figure there** and goes into `all_other` (`UK_BACKTEST_CRITERIA.md`).


`control_totals.json` follows England's rule in `scripts/model/build_control_totals.mjs`:

1. Mid-2025 is the published estimate.
2. From 2026 each council moves by the publisher's own growth since 2025, by sex and single year of age.
3. After 2047 that growth is carried on in a straight line from its change between 2043 and 2047. This is the site's own assumption. No publisher projects councils after 2047.
4. In every year from 2026 the councils are scaled, by sex and single year of age, to ONS's 2024-based projection for the nation. So each nation adds up to ONS's figure at every step, and the UK can too.

`--national-control after-2047` keeps the publisher's council figures up to 2047 and uses the national total only after that. It exists so that the two can be compared, and it puts a step into the series at mid-2048.

The projection step is the England and Wales engine with the published ratio settings, and two differences. Cells are not rounded to whole people, because a group of twenty spread over 182 cells would vanish at the first step. A group with no children keeps a birth ratio of 0, where the England and Wales forecast uses 0.03.

## Checking your files

```
node scripts/model/run_v81.mjs --nation northern-ireland --check
```

This reads every file above, applies every rule on this page, and prints what is missing or wrong. It writes nothing. Run it before you hand over. `--inputs <folder>` reads another folder laid out in the same way, such as `../ukd-ni-base/data/model/nations`.

Without `--check` the same command runs the forecast. `--back-test` makes the one scored run. It refuses while `UK_BACKTEST_CRITERIA.md` is still marked as proposed (for Northern Ireland, until `NI_NATIONAL_PROPOSAL.md` is marked as approved), and it refuses to replace a scored run that is there already.
