# Does the model's growth run away? What the test of other growth rules found

**Status: research, not approved.** Written on 31 December 2026. The plan, `GROWTH_STUDY_PLAN.md`, was committed before any variant was coded or scored, and its rules are applied here as written. Nothing under `src/` has changed. **Every projected figure and every error below is a working figure, not for publication.**

## The answer

**No variant passes the plan's test, so the recommendation is to adopt none.** The published model (v8.1) stays as it is.

That is not a clean bill of health for v8.1. The variant called **GM** (cohorts grow by the same number of people, and Mixed births are shared across mothers of several groups) has a clearly lower average miss, 0.701 points against 0.821. It misses less on four groups of six and brings the total of Mixed children from 30 per cent too high to 3 per cent. It fails because it is worse on two groups, Asian and Other, each by about 7 per cent of a small miss. The plan said that worse in any group is a fail, and that was not relaxed after seeing the result.

**A judgement, not a result:** GM is worth taking further as a candidate, through a new plan. The shared births rule is the safest part of it. See "What could come next".

## The variants

| Name | Cohorts | Mixed births |
|---|---|---|
| RO | ratios, as published | per Mixed woman, as published |
| GO | gains in people | per Mixed woman |
| RM | ratios | shared: per Asian, Black, Mixed or Other woman |
| GM | gains | shared |
| XM | gains, but White Other keeps ratios | shared |
| HM | ratios, with growth halved each decade | shared |

## The back-test

Fitted on Census 2001 and 2011, projected one step to 2021, scored on Census 2021, 318 councils, capped by age and sex to the actual 2021 population. Average miss in share points, then the verdict against RO. "Better" and "worse" need a 95 per cent interval clear of nought and a change of at least 5 per cent.

**All 318 councils**

| Variant | White British | White Other | Asian | Black | Mixed | Other | Six groups |
|---|---|---|---|---|---|---|---|
| RO | 1.41 | 1.06 | 0.71 | 0.59 | 0.59 | 0.57 | 0.821 |
| GO | 1.28 better | 0.80 better | 0.75 **worse** | 0.45 better | 0.33 better | 0.61 **worse** | 0.704 better |
| RM | 1.49 **worse** | 1.05 same | 0.72 same | 0.60 same | 0.42 better | 0.56 same | 0.807 same |
| GM | 1.30 better | 0.80 better | 0.76 **worse** | 0.46 better | 0.28 better | 0.61 **worse** | 0.701 better |
| XM | 1.36 same | 1.08 same | 0.82 **worse** | 0.48 better | 0.30 better | 0.60 **worse** | 0.774 better |
| HM | 2.16 **worse** | 1.34 **worse** | 0.64 better | 0.60 same | 0.36 better | 0.65 **worse** | 0.958 **worse** |

For reference only, PR 217's `hauer` gives 0.740 and `ccd` 0.758 on six groups.

**Average lean in points, all 318** (above nought means projected too high)

| Variant | White British | White Other | Asian | Black | Mixed | Other |
|---|---|---|---|---|---|---|
| RO | +0.24 | -0.93 | +0.39 | +0.21 | +0.57 | -0.49 |
| GO | +0.14 | -0.45 | +0.49 | +0.14 | +0.23 | -0.55 |
| RM | +0.40 | -0.92 | +0.42 | +0.23 | +0.35 | -0.49 |
| GM | +0.21 | -0.45 | +0.50 | +0.15 | +0.13 | -0.55 |
| XM | +0.54 | -0.94 | +0.58 | +0.18 | +0.16 | -0.53 |
| HM | +1.65 | -1.29 | +0.01 | +0.05 | +0.19 | -0.61 |

**GM's change in average miss against RO, with 95 per cent interval**

| Group | All 318 | Outside London (285) |
|---|---|---|
| White British | -0.102 (-0.164 to -0.039) | -0.043 (-0.096 to 0.013) |
| White Other | -0.266 (-0.354 to -0.182) | -0.179 (-0.229 to -0.131) |
| Asian | +0.052 (0.007 to 0.096) | +0.075 (0.035 to 0.116) |
| Black | -0.130 (-0.191 to -0.078) | -0.018 (-0.037 to 0.001) |
| Mixed | -0.311 (-0.360 to -0.264) | -0.226 (-0.263 to -0.190) |
| Other | +0.041 (0.020 to 0.060) | +0.035 (0.026 to 0.044) |
| Six groups | -0.119 (-0.151 to -0.089) | -0.059 (-0.079 to -0.040) |

* **Outside London** GM is better on White Other and Mixed, worse on Asian (0.52 to 0.60) and Other (0.44 to 0.47), and no different on White British and Black. HM is also worse on Black there.
* **London (33 councils):** GM is better on White British (3.99 to 3.38), White Other (2.60 to 1.58), Black (2.76 to 1.66) and Mixed (1.72 to 0.68), and no different on Asian and Other. Six groups fall from 2.514 to 1.876. HM is worse on Other in London.
* **Uncapped** runs agree in direction: six groups RO 0.830, GO 0.734, RM 0.810, GM 0.729, XM 0.783, HM 0.943. GM is again worse on Asian and Other.

**In people** (per cent of the group; councils with 1,000 or more of it in 2011)

| Group | Typical miss RO | Typical miss GM | Total RO | Total GM |
|---|---|---|---|---|
| White British | 1 | 1 | -0.21 | -0.08 |
| White Other | 15 | 12 | -13.54 | -5.90 |
| Asian | 10 | 11 | +5.77 | +6.46 |
| Black | 17 | 16 | +10.37 | +6.74 |
| Mixed | 20 | 8 | +25.52 | +8.08 |
| Other | 30 | 31 | -26.02 | -28.93 |

**Mixed children aged 0 to 9** (councils with 500 or more in 2011)

| | RO | GO | RM | GM | XM | HM |
|---|---|---|---|---|---|---|
| Median lean, per cent | +28 | +12 | 0 | 0 | +1 | -7 |
| Typical miss, per cent | 28 | 14 | 9 | 8 | 8 | 12 |
| Total, per cent | +29.93 | +15.15 | +2.30 | +2.61 | +3.80 | -3.85 |

This is the clearest finding of the study. The published births rule put Mixed children 30 per cent too high in total after one decade.

**Leave one region out:** on six groups GM is picked in all ten regions, and scores 0.701 on the regions held out against 0.821 for RO. By group: White British GO in 10, White Other GM in 9 and GO in 1, Asian HM in 10, Black GO in 10, Mixed GM in 10, Other RM in 10.

## The plan's five parts

| Part | GO | RM | GM | XM | HM |
|---|---|---|---|---|---|
| 1. Worse in no group | **fails**: Asian, Other | **fails**: White British | **fails**: Asian, Other | **fails**: Asian, Other | **fails**: White British, White Other, Other; Black outside London |
| 2. Better in two groups besides White British | passes (3) | **fails** (1) | passes (3) | passes (2) | passes (2) |
| 3. Mixed children no worse | passes | passes | passes | passes | passes |
| 4. Same cohort rule picked in six regions of ten | passes (10) | **fails** (0) | passes (10) | **fails** (0) | **fails** (0) |
| 5. Totals test does not contradict | see below | see below | see below | see below | see below |

Part 5 decides nothing, because every variant has already failed another part.

## The two-decade totals test

Each group's 2021 count, predicted from 2001 and 2011 by repeating the ratio or repeating the gain. Separate code, `scripts/model/growth_totals_check.mjs`, read the census files directly.

| Group | England and Wales, ratio | England and Wales, gain | Council median outside London, ratio | Council median outside London, gain |
|---|---|---|---|---|
| White Other | +9.5% | -4.2% | -1.1% | -13.5% |
| Asian | +28.7% | +7.5% | +41.8% | +5.6% |
| Black | +26.7% | +7.5% | +47.6% | -2.0% |
| Mixed | +32.0% | +4.1% | +20.6% | -6.8% |
| Other | +15.2% | -27.7% | +39.4% | -30.8% |

* The gain is far closer for Asian, Black and Mixed. It is not for Other nationally. White Other is split: the gain is closer nationally, the ratio by council.
* These agree with the manager session's first look. Counts differ by tens to a few hundred people, because this code takes 2021 from table RM032 and not from the model's base; the medians agree to rounding.
* **The engine disagrees on Asian.** On totals the gain wins easily. In the engine it loses slightly, because the published ceiling and shrinkage already hold the ratio back in the first step. The totals test therefore overstates what a gain rule buys in one step. It does not say what happens in the second.

**Births over three censuses (2001, 2011, 2021).** Mixed children aged 0 to 9 for each Mixed woman aged 15 to 44: 1.514, 1.387, 1.252, falling each time. For each Asian, Black, Mixed or Other woman: 0.182, 0.190, 0.183, close to level. The steady rate is the better one to hold constant.

## The forecasts, for review only

RO reproduces the live file's shares in all 318 councils with no gap, so every difference below comes from the rule.

**National share, per cent** (2021: White British 74.42, White Other 7.29, Asian 9.25, Black 4.04, Mixed 2.88, Other 2.11)

| Group | Year | RO | GO | RM | GM | XM | HM |
|---|---|---|---|---|---|---|---|
| White British | 2031 | 69.31 | 69.13 | 69.43 | 69.22 | 69.50 | 70.57 |
| White British | 2041 | 63.61 | 64.20 | 63.94 | 64.48 | 64.83 | 67.29 |
| White British | 2051 | 57.47 | 59.64 | 58.16 | 60.22 | 60.48 | 64.54 |
| White British | 2061 | 50.99 | 55.30 | 52.17 | 56.30 | 56.38 | 62.13 |
| White Other | 2031 | 8.25 | 8.66 | 8.26 | 8.67 | 8.19 | 7.85 |
| White Other | 2041 | 9.15 | 9.87 | 9.19 | 9.91 | 9.19 | 8.06 |
| White Other | 2051 | 9.86 | 10.88 | 9.95 | 10.95 | 10.22 | 7.99 |
| White Other | 2061 | 10.39 | 11.73 | 10.58 | 11.86 | 11.31 | 7.70 |
| Asian | 2031 | 10.61 | 10.68 | 10.63 | 10.70 | 10.79 | 10.43 |
| Asian | 2041 | 11.81 | 11.84 | 11.88 | 11.90 | 12.06 | 11.42 |
| Asian | 2051 | 12.76 | 12.77 | 12.95 | 12.92 | 13.10 | 12.29 |
| Asian | 2061 | 13.43 | 13.56 | 13.79 | 13.82 | 14.01 | 13.12 |
| Black | 2031 | 4.73 | 4.61 | 4.74 | 4.62 | 4.66 | 4.62 |
| Black | 2041 | 5.49 | 5.14 | 5.53 | 5.17 | 5.25 | 5.17 |
| Black | 2051 | 6.25 | 5.60 | 6.35 | 5.66 | 5.76 | 5.65 |
| Black | 2061 | 7.01 | 5.99 | 7.21 | 6.12 | 6.21 | 6.14 |
| Mixed | 2031 | 3.81 | 3.79 | 3.64 | 3.65 | 3.69 | 3.63 |
| Mixed | 2041 | 5.01 | 4.83 | 4.49 | 4.41 | 4.49 | 4.46 |
| Mixed | 2051 | 6.58 | 6.10 | 5.44 | 5.19 | 5.30 | 5.37 |
| Mixed | 2061 | 8.49 | 7.55 | 6.38 | 5.93 | 6.05 | 6.28 |
| Other | 2031 | 3.29 | 3.14 | 3.30 | 3.14 | 3.17 | 2.90 |
| Other | 2041 | 4.94 | 4.11 | 4.97 | 4.13 | 4.19 | 3.59 |
| Other | 2051 | 7.07 | 5.01 | 7.15 | 5.06 | 5.14 | 4.15 |
| Other | 2061 | 9.69 | 5.88 | 9.88 | 5.96 | 6.04 | 4.64 |

**How far a council's share moves from the live figure.** Each council's biggest move in any group: the median council, the largest, and the number of councils moving by a point or more.

| Variant | 2031 | 2041 | 2051 | 2061 |
|---|---|---|---|---|
| GO | 0.70, 6.68, 87 | 1.06, 11.45, 176 | 1.46, 15.91, 218 | 3.34, 21.24, 298 |
| RM | 0.15, 0.50, 0 | 0.50, 1.56, 30 | 1.10, 3.67, 188 | 2.12, 6.65, 283 |
| GM | 0.63, 6.71, 65 | 0.93, 11.54, 154 | 2.03, 16.08, 256 | 4.62, 21.51, 310 |
| XM | 0.42, 8.20, 40 | 0.75, 14.08, 127 | 1.94, 19.35, 248 | 4.39, 25.34, 309 |
| HM | 1.13, 3.55, 182 | 3.47, 9.27, 316 | 6.98, 15.58, 317 | 11.56, 23.03, 317 |

The largest moves under GM are in big and student cities, where the ratios take White British very low. At 2061 White British goes from 12.47 to 33.98 per cent in Lambeth, 16.85 to 37.06 in Wandsworth and 32.66 to 49.46 in Newcastle upon Tyne, and Other goes from 38.87 to 19.27 in Hackney.

**Councils under 50 per cent White British**

| Year | RO | GO | RM | GM | XM | HM |
|---|---|---|---|---|---|---|
| 2031 | 45 | 45 | 45 | 45 | 44 | 43 |
| 2041 | 64 | 64 | 64 | 64 | 64 | 51 |
| 2051 | 91 | 78 | 90 | 78 | 79 | 64 |
| 2061 | 117 | 101 | 112 | 98 | 97 | 71 |
| Councils whose first decade under 50 changes | 0 | 31 | 6 | 34 | 34 | 66 |

These counts include council-years the site withholds, so RO's 91 at 2051 is not the site's published count of 87.

**Council-years withheld** (councils in brackets)

| Rule | RO | GO | RM | GM | XM | HM |
|---|---|---|---|---|---|---|
| Today's rule | 18 (14) | 0 | 19 (15) | 0 | 0 | 0 |
| Proposed horizon rule, limits frozen at v8.1 | 18 (14) | 34 (12) | 37 (23) | 22 (8) | 8 (4) | 0 |

Under GM nothing trips today's rule. The proposed rule trips on narrow margins: White Other at 2041 is 2.04 to 2.13 times its 2021 share, against a limit of 2.03, in seven councils, and Asian at 2061 is 2.89 against 2.82 in Blackpool. The limits were drawn from v8.1's own output, so they would need to be set again for another model.

**The published ranges would not carry over.**

* Under GM, new central figures fall outside the published 2031 range in 19 cases outside London (one council and one group each), 13 of them Asian, and outside the 2041 range in 10, seven of them Asian. In London it is four at 2031 and four at 2041.
* Today's widths outside London hold 80 per cent of RO's back-test errors by construction (229 of 285). They would hold only 196 of 285 for Asian under GM (69 per cent) and 218 for Other (76 per cent). **The 80 per cent statement would be untrue for those groups until the ranges were rebuilt.**
* Rebuilt from GM's own errors, the widths outside London would be, against today's: White British 0.97, White Other 0.79, Asian 1.21, Black 0.91, Mixed 0.51, Other 1.11.

**Northern Ireland, review forecast.** Share at 2061 in per cent, then its multiple of 2021.

| Group (2021 share) | RO | GO | RM | GM | HM |
|---|---|---|---|---|---|
| White (96.69) | 76.94, 0.80 | 86.69, 0.90 | 81.59, 0.84 | 88.06, 0.91 | 92.51, 0.96 |
| Asian (1.61) | 3.67, 2.28 | 4.07, 2.53 | 3.85, 2.39 | 4.12, 2.55 | 2.30, 1.42 |
| Black (0.58) | 4.22, 7.29 | 2.67, 4.60 | 4.56, 7.88 | 2.71, 4.68 | 1.60, 2.75 |
| Mixed (0.76) | 12.48, 16.51 | 4.95, 6.55 | 7.09, 9.39 | 3.46, 4.58 | 2.65, 3.51 |
| Other (0.36) | 2.70, 7.42 | 1.63, 4.47 | 2.89, 7.96 | 1.65, 4.54 | 0.95, 2.61 |

XM is the same as GM here, because Northern Ireland has one White group. The proposed horizon rule still withholds Northern Ireland from 2041 under every variant except HM. A small group that grew fast in one decade runs far under gains too, only less far. Northern Ireland's scored back-test was not run again.

**Scotland:** nothing was run, and no projected Scottish figure was read. The runner refuses a variant for Scotland.

## How to weigh this

* **The published settings had a home advantage.** The shrinkage of 25 and the ceiling of 1.65 were chosen on this same decade.
* **The decade had been seen.** The first look and PR 217 had both used 2021, so gains were expected to do well for several groups. This is not a blind win for GM.
* **One step cannot test a horizon.** No result here shows that GM, or RO, is right for 2041 or later. The case that ratios run away rests on the totals test, the births rates and the size of the later figures, and not on a scored forecast.
* **HM shows the other risk.** It gives the calmest long run and the worst first decade. A calm forecast is not a more accurate one.
* **Other is missed by every rule**, by 30 per cent or more in the typical council. None of these variants repairs it.

## What could come next

These are judgements for Tom, not results.

1. **Take GM forward under a new plan**, with the pass mark for small losses decided first. This decade has now been used several times, so another score on it adds little. Better evidence would be data the model has not seen: Scotland's Census 2022, which stays locked until its own run is approved, or School Census counts by ethnic group after 2021.
2. **Or take the shared births rule alone (RM).** It fixes the largest single error found and moves no council by a point at 2031. It fails the plan because White British gets slightly worse (1.41 to 1.49): the excess Mixed children had been hiding a White British figure that leans high. It does nothing about compounding.
3. **Or leave v8.1 as it is** and rely on the withheld years and the caution on long horizons.

No variant mixing rules by group should be drawn from the table above. Choosing the winner for each group from the decade being scored would be fitting to the answer.

## What adopting a variant would need

1. A new model version, with the variant's flags in the `model:v81` run list and its own run record.
2. A new back-test record, through `scripts/model/publish_out_of_sample.mjs`.
3. New 2031 and 2041 ranges from the new errors, with a new check of the 80 per cent level.
4. The withheld years worked out again, and the proposed horizon limits set again if that rule is adopted. The approved back-test limits for the nations would also need a fresh decision.
5. The figures ledger: `src/data/lookups/projection-claims.json` holds 217 figures in copy. Those that quote the projection or the back-test would be derived again. Three findings carry most of the weight (`86-areas-minority-wbi-2051`, `blackburn-minority-wb-2027`, `birmingham-demographic-transformation`), with `arab-population-projections`, `newethpop-validation-2021` and the homepage. The first would need a new headline: the count under 50 per cent at 2051 falls under GM.
6. The methodology page, a release entry that says what moved and why, and a new reference run in `tests/hp-regression.test.mjs`.
7. A sync to the sister sites that read `ethnic-projections.json`, with notice that council figures move.
8. The same rule for Northern Ireland and Scotland. Northern Ireland's one scored run was made on the published rule, so a variant there would have no scored back-test unless a second run were approved.

## What was not verified

* No outside check of the forecasts. The comparison with NEWETHPOP was not rerun for the variants.
* The later halvings in HM, and the second to fourth steps of every variant, cannot be tested on held data.
* The bootstrap treats councils as independent. They are not, so its intervals are too narrow. The Asian result over all 318 (0.007 to 0.096) is the one most open to that.
* The pooling of 100 women and the choice of cells that grew are judgements. They were fixed beforehand and no others were tried.
* The enriched site file was not built for any variant, so the ledger figures were not recalculated, and the exact number that would change is not known.
* Shared births leave out White mothers of Mixed children.

## Checks made

* **Published behaviour unchanged.** `npm run model:v81` was run before the change and again after it with no flags. Every file was compared, run records included. Outside the run records, 12 of 19 are byte-identical and the other seven differ only in build times, output folder paths and the hashes that contain them. The only numbers that differ anywhere are the seconds each step took.
* `tests/hp-regression.test.mjs` reproduces the published v8.0 and v8.1 files in all 318 councils.
* The forward engine and the back-test script are separate programs that share only the small file of variant rules. They give the same 2021 shares for all five variants in all 318 councils, to within 0.0101 points (`tests/growth-agreement.test.mjs`).
* `tests/growth-variants.test.mjs` covers the arithmetic of each rule and the plan's verdict rule on made-up data, and runs without the held files.

## Sources

* ONS and Nomis, Census 2001, table ST101; Census 2011, table DC2101EW; Census 2021, table RM032 and the custom dataset by ethnic group, sex and single year of age, as recorded in `data/model/INPUTS.json`.
* NISRA census and projection files for Northern Ireland, as recorded with the nation runner (`UK_NATION_RUNS.md`).
* UK Demographics, model v8.1, `src/data/live/ethnic-projections.json`.

## To run it again

Needs the held inputs, and Node 24 or later for the last command. Output goes to `data/model/growth-study/`, which git ignores.

```bash
node scripts/model/growth_totals_check.mjs
```

```bash
node scripts/model/score_growth_study.mjs --run
```

```bash
node scripts/model/compare_growth_forecasts.mjs --run --ni-inputs <folder of Northern Ireland bases>
```
