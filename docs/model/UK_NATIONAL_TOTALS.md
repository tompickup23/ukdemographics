# UK national control totals

Written 30 December 2026. For the UK model, which is not live. Nothing reads this file yet and the live v8.1 model is unchanged.

`scripts/model/build_uk_national_totals.mjs` writes `data/model/uk_national_totals.json` (gitignored): the projected number of usual residents of England, Wales, Scotland and Northern Ireland at mid-year, by sex, single year of age (0 to 89, and 90 meaning 90 and over) and year, mid-2024 to mid-2061. Every figure is ONS's own, as published. The only arithmetic is the sum of the seventeen rows from age 90 upwards.

```
node scripts/model/link_inputs.mjs --id ons_npp_2024_england_zip --id ons_npp_2024_wales_zip \
    --id ons_npp_2024_scotland_zip --id ons_npp_2024_northern_ireland_zip \
    --id ons_npp_2024_uk_zip --id ons_npp_2024_gb_zip
node scripts/model/build_uk_national_totals.mjs
npx vitest run tests/uk-national-totals.test.mjs
```

## Sources

Office for National Statistics, National population projections: 2024-based, published 28 April 2026, principal projection, sheet Population of each area's machine-readable workbook. The hashes, sizes and links are in `data/model/INPUTS.json` and `data/raw/manifests/ons_npp_*.json`.

| Area | ONS dataset page (last part of the address) | File | Use |
|---|---|---|---|
| England | z3zippedpopulationprojectionsdatafilesengland | en1.zip | total |
| Wales | z4zippedpopulationprojectionsdatafileswales | wa2.zip | total |
| Scotland | z5zippedpopulationprojectionsdatafilesscotland | sc1.zip | total |
| Northern Ireland | z6zippedpopulationprojectionsdatafilesnorthernireland | ni1.zip | total |
| United Kingdom | z1zippedpopulationprojectionsdatafilesuk | uk1.zip | check only |
| Great Britain | zippedpopulationprojectionsdatafilesgreatbritain | gb1.zip | check only |

The addresses follow no single pattern, so never work one out from another. They were found with ONS's own site search. ONS limits how fast pages can be asked for, so fetch one dataset at a time. The fetch script pins these five to the 2024-based edition, so they stay the counterparts of the England file held for v8.1. All six must move to a new edition together.

## Checks

The build stops, and writes nothing, on any failure.

| Check | Result on 30 December 2026 |
|---|---|
| Each file matches the sha256 in `INPUTS.json` | 6 of 6 |
| Each workbook's cover names the 2024-based edition, the area expected and the principal projection | 6 of 6 |
| No cell missing, not a number or negative | 41,496 cells in the six files |
| Four nations add up to ONS's United Kingdom file | 6,916 cells, largest gap 0 |
| England, Wales and Scotland add up to ONS's Great Britain file | 6,916 cells, largest gap 0 |
| England equals what `build_control_totals.mjs` reads | every cell |

**The tolerance is nought.** ONS's covers warn that the data "may not sum to totals because of rounding", so an allowance was expected, but the files themselves add up exactly in every cell, at 90 and over as well as at single years of age. They do so to mid-2124 too, the last year ONS gives (18,382 cells for each comparison). A gap of one person would therefore mean a wrong file or a wrong read.

## Against the mid-year estimates

The published estimates are ONS's, release MYE25UK, 1 October 2026 (`src/data/live/age-pyramids-uk.json`). Differences are reported, not failed. Cells are sex by single year of age, 182 for each area and year.

| Area | Year | Projection | Estimate | Projection minus estimate | Per cent | Cells equal |
|---|---|---|---|---|---|---|
| England | mid-2024 | 58,620,101 | 58,607,170 | 12,931 | 0.02 | 0 |
| England | mid-2025 | 58,829,244 | 58,834,812 | -5,568 | -0.01 | 0 |
| Wales | mid-2024 | 3,186,581 | 3,177,949 | 8,632 | 0.27 | 1 |
| Wales | mid-2025 | 3,192,499 | 3,175,181 | 17,318 | 0.55 | 1 |
| Scotland | mid-2024 | 5,546,900 | 5,543,300 | 3,600 | 0.06 | 1 |
| Scotland | mid-2025 | 5,549,297 | 5,545,500 | 3,797 | 0.07 | 0 |
| Northern Ireland | mid-2024 | 1,927,855 | 1,927,855 | 0 | 0.00 | 182 |
| Northern Ireland | mid-2025 | 1,931,301 | 1,928,446 | 2,855 | 0.15 | 2 |
| United Kingdom | mid-2024 | 69,281,437 | 69,256,274 | 25,163 | 0.04 | 0 |
| United Kingdom | mid-2025 | 69,502,341 | 69,483,939 | 18,402 | 0.03 | 1 |
| Great Britain | mid-2024 | 67,353,582 | 67,328,419 | 25,163 | 0.04 | 0 |
| Great Britain | mid-2025 | 67,571,040 | 67,555,493 | 15,547 | 0.02 | 0 |

What this shows:

* The projection starts from estimates for mid-2024 that ONS has since revised. ONS's note in the estimates workbook gives the revision as a decrease of 25,200 for the United Kingdom at mid-2024, and the gap here is 25,163. Estimates for Northern Ireland were not revised, and all 182 of its cells are equal, which also shows that both files are read with the same sexes and ages.
* Mid-2025 is already a projected year, so it differs from the estimate everywhere.
* Small totals hide larger gaps by age. For England at mid-2025 the projection has 126,766 more people aged 0 to 17 than the estimates and 118,990 fewer aged 35 to 64, against 5,568 fewer in all. The build's output holds this for every area. A model that moves from the mid-2025 estimate to the projection's level at mid-2026 takes that gap as a step in one year.

## What a Wales rescale would need

`build_control_totals.mjs` scales the English councils to ONS's projection for England, but leaves the Welsh councils on the Welsh Government's 2022-based principal projection, with no national rescale, and extends them in a straight line after mid-2047. The two sources part company. These are the sums of the 22 Welsh councils in the v8.1 control totals, from the script as it stands, run to a scratch file on 30 December 2026.

| Year | 22 Welsh councils, v8.1 control totals | ONS projection for Wales | ONS minus councils | Per cent |
|---|---|---|---|---|
| mid-2026 | 3,189,821 | 3,195,431 | 5,610 | 0.2 |
| mid-2031 | 3,260,687 | 3,214,070 | -46,617 | -1.4 |
| mid-2041 | 3,376,133 | 3,212,928 | -163,205 | -4.8 |
| mid-2051 | 3,482,018 | 3,187,984 | -294,034 | -8.4 |
| mid-2061 | 3,587,777 | 3,126,420 | -461,357 | -12.9 |

By single year of age the gap after mid-2047 is much larger than the totals suggest. Women aged 72 in the 22 councils add up to 19,163 at mid-2047, against 17,823 in ONS's projection, but to 8,747 at mid-2061, against 22,994. Women aged 83 add up to 24,373 at mid-2061, against 13,656. The Welsh Government's figures end at mid-2047. After that the script carries each age's change from mid-2043 to mid-2047 forward in a straight line, so a small or large birth cohort passing through an age in those years is treated as a lasting trend. In England the national rescale puts the total at each age right. In Wales nothing does.

So a UK model that keeps Wales as it is cannot add up to ONS's United Kingdom figure. A rescale would need:

1. A flag, `--wales-control none|npp-level|npp-change`, beside `--england-control` and with `none` as the default, so the v8.1 output does not change by a byte unless it is asked for.
2. `rescaleToNational()` called on the Welsh councils in `walesBlock()`. The helper already takes any set of areas. The block that builds England's targets would be shared by both.
3. The Wales zip as an input of that script, with the same check of its cover, a line in the record of sources, and a `models` tag on `ons_npp_2024_wales_zip` in `INPUTS.json` so `link_inputs.mjs --model` links it.
4. The `yearSources` line that says "no national rescale" to follow the flag.
5. A test for Wales like the England one in `tests/control-totals.test.mjs`. The present Welsh test, that each council moves as the Welsh Government projection does, holds only with the flag off.
6. A limit on the scaling factor, or a different extension after mid-2047. At mid-2061 a rescale by single year of age would multiply women aged 72 by 2.63 and women aged 83 by 0.56, which corrects the extension rather than the level.
7. A decision first (made on 31 December 2026: `npp-level`, from the UK release on; what that release must do is in `UK_BACKTEST_CRITERIA.md`, "Wales in the UK release"). It changes published Welsh figures, so it needs a new run, its back-test and a release note, and a choice between the Welsh Government's projection and ONS's for the level in Wales.

## The Wales option, and what it does

`build_control_totals.mjs --wales-control none|npp-level|npp-change` was added on 31 December 2026. `none` is the default and the published run uses it: with it, both control total files are the same as before apart from the build time. The other two are for measurement only. They read `data/raw/ons_npp_wales/wa2.zip`, which `link_inputs.mjs --id ons_npp_2024_wales_zip` links.

The table is the sum of the 22 Welsh councils. `npp-level` sets it to ONS's 2024-based projection for Wales. `npp-change` moves the mid-2025 estimate by the change in that projection.

| Year | `none` | `npp-level` | `npp-change` |
|---|---|---|---|
| mid-2031 | 3,260,687 | 3,214,070 | 3,197,063 |
| mid-2041 | 3,376,133 | 3,212,928 | 3,198,213 |
| mid-2051 | 3,482,018 | 3,187,984 | 3,174,016 |
| mid-2061 | 3,587,777 | 3,126,420 | 3,113,256 |

The forward model was then run on each file with every other setting as in v8.1. These are the largest moves for `npp-level` against `none`. They are test figures and are not for publication.

| Year | Council total, smallest and largest cut | White British share, largest move | Any other group's share, largest move | White British share of Wales |
|---|---|---|---|---|
| 2031 | 0.9% (Ceredigion) to 1.7% (Newport) | 0.10 points (Cardiff) | 0.03 (Cardiff, White Other) | 87.60 to 87.62 |
| 2041 | 4.2% (Ceredigion) to 5.3% (Newport) | 0.28 points (Cardiff) | 0.12 (Newport, Mixed) | 83.83 to 83.91 |
| 2051 | 7.8% (Powys) to 9.0% (Cardiff) | 0.31 points (Cardiff) | 0.26 (Newport, Mixed) | 79.11 to 79.28 |
| 2061 | 10.9% (Ceredigion) to 14.8% (Merthyr Tydfil) | 0.76 points (Cardiff) | 0.58 (Newport, Mixed) | 73.25 to 73.63 |

So the choice matters a good deal for how many people live in Wales and little for the ethnic shares. No English council changes. All of point 6 above still stands: at mid-2061 the option multiplies women aged 72 by 2.63 and women aged 83 by 0.56, with no limit on the factor.

## Not done

* `scripts/model/run_nation.mjs` reads `uk_national_totals.json` for Scotland and Northern Ireland. England reads its own file as before, and Wales reads none unless asked.
* Only the principal projection is read. The same zips hold ONS's variants.
