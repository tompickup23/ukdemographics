# Scotland's back-test: the result

**Status: result recorded and independently rebuilt: the rebuild matches.** Written on 31 December 2026, straight after the run and before anything else was done with it, from the run's own files and in the words fixed beforehand in `SCOTLAND_RESULT_TEMPLATE.md`. Completed and corrected the same day after the rebuild (see "The check and the record" and "Corrections"). Every figure here is a working figure, not for publication.

**Result: tests 1 to 3 passed, test 4 failed.** The size of the misses, the lean and the comparison with no change were within the limits in every group. The ranges were not: in Mixed, too few councils fell inside (17 of 32, where 22 were needed). This is the one scored run Scotland gets. It was made on 31 December 2026 (started 2026-12-31T16:47:23.989Z) from commit `3c64f745b2c46c301695dc4873aabcd8391ca930` and is not to be made again.

What it allows: the ranges made in England and Wales are not used for Scotland. They may be rebuilt on Scotland's own councils, as London's were on its boroughs. That needs its own proposal, and no Scottish range is shown until it is settled. **No level is given for Scotland's ranges, rebuilt or not.**

The model's central figures stayed within limits made from England and Wales outside London, but its ranges left out too many councils to be trusted here. Nothing is published by this result: that is the owner's decision.

## The scores

Ratios fitted on the 2001 and 2011 censuses, one step to 2021, held to the actual 2021 population by age and sex. That makes it a best case. Misses are in points of a council's population, and beside them in people.

| Group | Version of the 2021 mix | Average miss, points | Limit | Average lean, points | Limit | No change, points | Net miss, people | Net miss, per cent of the group | Councils' misses added up, people | Councils inside the range | Tests |
|---|---|---|---|---|---|---|---|---|---|---|---|
| White British | corrected (scored) | 1.07 | 1.55 | 0.84 | 1.14 | 3.11 | 62,422 too many | 1.3 | 73,700 | 24 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 pass |
| White British | plain (not scored) | 1.21 | 1.55 | 1.02 | 1.14 | 3.29 | 75,607 too many | 1.6 | 84,315 | 23 of 32, needs 22 | 1 within, 2 within, 3 within, 4 within |
| White Other | corrected (scored) | 0.56 | 1.19 | -0.17 | 1.12 | 1.11 | 19,430 too few | 6.4 | 39,895 | 31 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 pass |
| White Other | plain (not scored) | 0.60 | 1.19 | -0.25 | 1.12 | 1.19 | 25,010 too few | 8.1 | 43,026 | 31 of 32, needs 22 | 1 within, 2 within, 3 within, 4 within |
| Mixed | corrected (scored) | 0.39 | 0.72 | -0.39 | 0.70 | 0.57 | 26,627 too few | 46.3 | 26,627 | 17 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 FAIL |
| Mixed | plain (not scored) | 0.41 | 0.72 | -0.41 | 0.70 | 0.59 | 28,027 too few | 47.6 | 28,027 | 14 of 32, needs 22 | 1 within, 2 within, 3 within, 4 not within |
| Asian | corrected (scored) | 0.28 | 0.78 | 0.07 | 0.55 | 0.73 | 6,493 too many | 3.2 | 16,445 | 29 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 pass |
| Asian | plain (not scored) | 0.29 | 0.78 | 0.03 | 0.55 | 0.77 | 3,591 too many | 1.7 | 16,719 | 29 of 32, needs 22 | 1 within, 2 within, 3 within, 4 within |
| Black | corrected (scored) | 0.12 | 0.60 | 0.02 | 0.33 | 0.30 | 4,680 too many | 7.5 | 10,264 | 32 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 pass |
| Black | plain (not scored) | 0.12 | 0.60 | 0.01 | 0.33 | 0.31 | 3,432 too many | 5.4 | 10,421 | 31 of 32, needs 22 | 1 within, 2 within, 3 within, 4 within |
| Other | corrected (scored) | 0.37 | 0.61 | -0.37 | 0.59 | 0.41 | 27,539 too few | 59.1 | 27,539 | 24 of 32, needs 22 | 1 pass, 2 pass, 3 pass, 4 pass |
| Other | plain (not scored) | 0.40 | 0.61 | -0.40 | 0.59 | 0.44 | 29,593 too few | 60.8 | 29,593 | 21 of 32, needs 22 | 1 within, 2 within, 3 within, 4 not within |

The result is taken from the corrected mix only, as settled before the run. The plain mix is shown beside it and does not change the result. On the plain mix: Mixed and Other were not within the limit of test 4 (14 and 21 councils inside, where 22 were needed); every group was within the limits of tests 1 to 3.

A small miss in points can be a large miss in people where a group is small. The largest here is Other: 0.37 points, which is 27,539 people, or 59.1 per cent of the group. Mixed is next: 0.39 points, 26,627 people, 46.3 per cent of the group. Both were projected too low. **Any page that gives a figure for that group says so.**

The same run with no hold to the 2021 population: pass 1 to 3, fail 4, the same as the scored run, and no group changed its answer on any test. By group: White British 1.01 points, 25 of 32 inside; White Other 0.54 points, 31 of 32 inside; Mixed 0.39 points, 17 of 32 inside; Asian 0.29 points, 27 of 32 inside; Black 0.14 points, 32 of 32 inside; Other 0.37 points, 24 of 32 inside.

Cells set to no change because few people were there in 2001: White British 0 of 324; White Other 0 of 324; Mixed 0 of 162; Asian 49 of 810; Black 0 of 162; Other 12 of 162.

## The two comparisons

These are comparisons and not tests. They do not change the result above, whatever they show. GM does decide one other thing, fixed before the run in `UK_HORIZON_DESIGN.md`: whether a second figure is shown beside the published one in any nation.

| Model | Average miss over six groups | Groups with a smaller miss than the published rule | Groups with a larger miss | Within every limit |
|---|---|---|---|---|
| Published rule (the scored run) | 0.466 | | | no: Mixed on test 4 |
| GM: gains in people for cohorts that grew, Mixed births shared across Asian, Black, Mixed and Other women | 0.451 | White British, White Other, Other | Mixed, Asian, Black | no: Mixed on test 4 (11 of 32) |
| Nothing fitted: every ratio one, births and the cap kept | 0.879 | none | White British, White Other, Mixed, Asian, Black, Other | no: White British on test 1; White British on test 2; White British on test 4; Mixed on test 4; Asian on test 4 |

**Nothing fitted.** A model that learns nothing from the past would not have been within every limit: it fell outside in White British (tests 1, 2 and 4, with a miss of 2.62 points against a limit of 1.55), Mixed (test 4) and Asian (test 4). Its average miss over six groups was 0.879 points against 0.466 for the published rule, and its miss was larger in every group. So in Scotland, unlike Northern Ireland, the fitted model did better than no model on average, and clearly so for White British, White Other, Asian and Black. For Mixed and Other the gain is slight: 0.393 against 0.418 points, and 0.370 against 0.389. On tests 1 to 3 alone the unfitted model is turned away only by White British, so the pass on those tests is weak evidence for the other groups.

**The second figure.** GM was within every limit of tests 1 to 3 in every group on the corrected mix. So the second figure stays, as the design says.

**The next model version.** By the rule fixed before the run: average miss over six groups lower (0.451 against 0.466); worse in Black and Mixed by the plan's definition, which is more than the one group allowed (the finding for Black is not firm: the independent rebuild found it holds in 20 of 40 other random seeds and goes away if errors are not rounded, so it should not be leaned on; the outcome does not depend on it, because the next point fails by itself); Mixed children aged 0 to 9 not closer, at 9,354 and 10,304 against 15,742 in the corrected 2021 mix. The published rule stays. The decision is the owner's.

## What to know before relying on it

* **The 2021 mix is an estimate, not a count.** Scotland's census was in 2022. The mix scored against was carried back to mid-2021 in two ways; the corrected one uses the 2011 census as well, the plain one does not. The model was scored on the corrected mix only. That was chosen before the run, because the plain mix holds a longer stretch of change than the ratios were fitted on (about 10.98 years against 9.74). The corrected mix holds more too, though less: about 10.26 years.
* **Mixed.** The number of people recorded as Mixed went from 19,815 in 2011 to 60,899 in 2022 (printed council totals added up; NRS, 2011 Census, table DC2101SC, and Scotland's Census 2022, table UV201a). This was known from the counts before the run. A ratio cannot tell growth from a change in how people answered. Mixed is the group that failed test 4, and both the published rule and GM projected about half the Mixed people in the 2021 mix.
* **Other, and the 2022 form.** The 2022 question's write-in for Other reads "Other, please write in (for example, SIKH, JEWISH)" (NRS, Scotland's Census 2022, ethnic group variable page, held copy). The independent rebuild read the 2011 question on the same page as giving no examples. The printed count for Other, leaving Arab aside, went from 4,959 in 2011 to 27,311 in 2022. As with Mixed, part of that may be people answering differently and not growth.
* **Mixed and Other are not usable as they stand.** The model gives 54 per cent of the Mixed people in the 2021 mix and 41 per cent of Other, too low in all 32 councils. The independent rebuild found that the number of Mixed people doubled within the same cohorts at working ages (at 50 to 64, 2.16 times its 2011 size, where White Other is 1.08, Asian 1.02 and Black 0.96), which births cannot explain. Migration is unlikely to explain it either, since the other three groups changed little at those ages, but migrants cannot be separated out in the tables held. A change in how people answered or were coded is the likeliest cause, and that is an inference. A ratio fitted on 2011 to 2022 would carry that jump forward as if it were growth. **This is the main risk in any Scottish forecast**, and passing tests 1 to 3 does not touch it. Other's pass on test 4 means little: its range reaches nought in 30 of 32 councils.
* **Other Asian and Other.** In 2001 the form's category was "Other South Asian". Part of the 2001 to 2011 change in Other Asian and in Other may be a change of category and not of people.
* **Boundaries.** Fife, Perth and Kinross, Glasgow City and North Lanarkshire had small boundary changes in 2018 and 2019. They were left as they are. How many people moved is not known.
* **Ages are fitted.** NRS publishes these groups in age bands. Every figure for a group at a single year of age is modelled.
* **Disclosure control.** NRS changed cells in the 2022 tables to protect people, so they do not add up exactly.
* **A smaller pool.** Thin groups are steadied by a ratio pooled over every council in the run. That was 32 councils here and 318 in the published test for England and Wales. In a rehearsal on 300 random sets of 32 English and Welsh councils, 224 passed all four tests with a pool of their own and 251 with the pool of 318. So the test is a little harder here than the one the limits were made from.
* **One decade.** The test makes one step. It says nothing about the second, third or fourth.

## The check and the record

**The independent rebuild matches.** Made on 31 December 2026 by a separate session with its own code, which imported nothing from the runner and ran no part of it. Every scored share is equal at two decimal places and every test gives the same answer, for the scored run, GM and the unfitted model, in every council and group, on the corrected and plain mixes, capped and uncapped. It also checked the six run files, the committed record, the commit and the input, checklist and criteria hashes; that the checklist was pushed complete at 16:13:52 UTC, CI went green at 16:46:00 and the run started at 16:47:23; and all 132 table and uncapped figures in this note by script. It found no wrong figure. Its limits, stated by itself: it read the runner's libraries to learn rules the notes do not pin, so it checks the arithmetic and the code, not whether the rules were the right ones; it reused a separately written engine from the earlier engine review as a third version; and the clean tree flag in the record is the runner's own word. Its write-up and code are kept outside the repo.

**The pre-flight check.** Before the run an independent session read the fixes made after the engine review and rehearsed the run commit's parent (`a0d1a4f`) on a made-up nation of 22 Welsh and 10 English councils: locked refusals, two runs with the same output, a second scored run refused, and every council row equal to the earlier rehearsal, within 0.0097 points of a separately written engine. It found the code fit for the run and put right one test and one sentence, neither under `scripts/`.

Before the run: every box of `SCOTLAND_PRE_RUN_CHECKLIST.md` was ticked and its status set to complete; the working tree was clean; the full test suite had passed in CI on the commit; `--nation scotland --check` read 11 files and found no problem. The run was made once, by the manager session on the owner's go-ahead, with `node scripts/model/run_v81.mjs --nation scotland --back-test --comparisons`. It wrote six files and printed nothing to standard error. The whole run folder was copied outside the repo at once and both copies hashed; they are the same. The scored record is kept here as `docs/model/scotland-back-test-2026-12-31.json`, with the same sha256 as `back-test.json`.

Sources: National Records of Scotland, 2001 Census, table S235; 2011 Census, tables DC2101SC and DC1117SC; Scotland's Census 2022, tables UV201a and UV102a. Population estimates: mid-2011 and mid-2021 from ONS, *Population estimates, detailed time series 2011 to 2025, United Kingdom* (release MYE25UK), table MYEB1; mid-2001 from Public Health Scotland's republication of NRS council area estimates. The projected figures are the model's. Run files and their sha256:

* `back-test.json`: `8f6baf566c0dd76b39cc938ac1327fa934447fa53ef354a88e33c9c80701664b`
* `back-test.txt`: `ee8799f671bceeb9246f7799d944ad9e1135297183ecc9b22f67245ca0bcb330`
* `comparison-gm.json`: `1c01cd0fe65e0ef6b5b8908da538c31cf9ff2c84915407872c3227dc0265a6a2`
* `comparison-gm.txt`: `0ce0835c8707cef97a6dd5e68c8bb2d776df57d2c78b3caf1c492c8e89e5b29b`
* `comparison-unfitted.json`: `4abb9e4d691bd350e86bf53cffae3d16aa91c79ec4e643a03f8848093e9378ff`
* `comparison-unfitted.txt`: `f0696023f89a19b9cd31fc4c2c1a33bca8d49448088fb409dac3bbe9690f7a8c`

## Corrections, 31 December 2026

Made the same day, after the independent rebuild, which found no wrong figure and seven points of wording. The result is unchanged. (1) The change to the 2022 form for Other is now stated. (2) "Clearly better than no model" is now limited to the groups where it holds. (3) and (4) The words on the two 2021 mixes now say which uses 2011 and that both hold more change than was fitted. (5) "Worse in Black" now carries the rebuild's caution. (6) The pre-flight check is summarised. (7) The sources name ONS and Public Health Scotland for the estimates. Also added: that Mixed and Other are not usable as they stand, and why.

**A point for the owner.** `UK_HORIZON_DESIGN.md` has a row for a nation that passes and one for a nation that fails, and none for passing tests 1 to 3 and failing test 4. The criteria say a nation passes on tests 1 to 3, with test 4 deciding only its ranges, so this is read as "passes". Tom confirmed that reading on 31 December 2026, and it is recorded in the design: Scotland keeps council figures and has no ranges yet.
