# Back-test criteria for Scotland and Northern Ireland

**Status: limits approved.** Tom approved the limits for tests 1 to 4 on 31 December 2026, as written and before any nation had been scored. The approval followed a report that, with test 4 included, sets of England and Wales councils fail about 1 time in 4 (32 councils) or 2 in 5 (11 councils); see `UK_BACKTEST_SCORER.md`. It does not cover the floor, Northern Ireland and rule 5, how Wales is controlled, or where Scotland's groups go. Those were settled afterwards by the manager session, not by Tom: see "Decided on 31 December 2026". Written on 30 December 2026, before any back-test of Scotland or Northern Ireland had been run. No result for either nation was seen when the limits were set, and they should not be moved after one is.

The rule being served: figures for a nation are published only if the model, run on that nation's own past, does no worse than it did in England and Wales.

## Decided on 31 December 2026

Each of these was **decided by the manager session on the owner's delegation, 31 December 2026**. None is Tom's own approval, and none follows a result: no Scottish or Northern Irish back-test had been run.

1. **The floor is 1,000 people, not 500.** Basis: outside London, England and Wales has almost no council with fewer than 500 Asian, Mixed or White Other residents, so nothing shows how the model behaves there. In the 500 to 999 band the middle council still misses by 16 to 49 per cent of the group. And 1,000 is the floor the back-test script already uses for average percentage errors, so there is one floor and not two. See "Small groups".
2. **Rule 5 stays as written, and Northern Ireland gets no district projections.** Basis: the 2001 table by ethnic group, age and sex is on 26 older districts that do not fit inside today's 11, so the districts cannot be tested. The scorer reports them as "not tested". Northern Ireland would enter the UK as one national projection, in White as a whole. That has its own proposal, `NI_NATIONAL_PROPOSAL.md`, which Tom approved on 31 December 2026, before any run. The one scored run was made later that day and passed: `NI_BACKTEST_RESULT.md`.
3. **The UK release holds the 22 Welsh councils to ONS's 2024-based national projection.** Basis: without it the four nations cannot add up to ONS's UK figure, and nothing corrects the site's own straight-line extension after mid-2047 in Wales. `--wales-control npp-level` stays off by default until that release is cut, so today's output is the same. See "Wales in the UK release".
4. **Scotland's groups.** African, and Caribbean or Black, both go to Black. Arab and Other go to Other. Basis: England and Wales counts African and Caribbean in Black and Arab in Other, so any other choice would add unlike groups in a UK figure. Draft PR 280 already places them so.
5. **Scotland is scored on the corrected 2021 mix only.** Not a decision of the manager session: answered by Tom in the engine review session, 31 December 2026 ("Corrected only"), before any Scottish result, and being confirmed with him. The plain mix is printed beside it, not scored. No limit changes. Reasons and odds: `SCOTLAND_PRE_RUN_CHECKLIST.md`.

## The evidence the limits come from

Source: `src/data/live/out-of-sample-validation.json`, edition v8.1, sha256 `f7d2f2b400c75d0e04d97de29f157c1133b3034656fe925908a0e36c1dac1538`. Ratios fitted on 2001 to 2011, one step to 2021, scored on Census 2021. Error is predicted minus actual, in percentage points of a council's population.

**The benchmark is the 285 councils outside London, never the whole 318.** London's average miss is about three to eight times larger in every group, and a bar that includes it is easier to clear.

| Group | Average miss | Field | Average lean | Field |
|---|---|---|---|---|
| White British | 1.106 | `outsideLondon.white_british.mae` | 0.587 | `outsideLondon.white_british.bias` |
| White Other | 0.886 | `outsideLondon.white_other.mae` | -0.781 | `outsideLondon.white_other.bias` |
| Asian | 0.522 | `outsideLondon.asian.mae` | 0.235 | `outsideLondon.asian.bias` |
| Black | 0.337 | `outsideLondon.black.mae` | -0.079 | `outsideLondon.black.bias` |
| Mixed | 0.46 | `outsideLondon.mixed.mae` | 0.442 | `outsideLondon.mixed.bias` |
| Other | 0.435 | `outsideLondon.other.mae` | -0.404 | `outsideLondon.other.bias` |

For contrast, White British: 1.405 in all 318 (`summary.white_british.mae`), 3.989 in London (`london.white_british.mae`) and 0.593 in the 22 Welsh councils (`byType["Welsh authority"].white_british.mae`).

White as a whole has no field of its own. Its error in a council is `areas[].error.white_british` plus `areas[].error.white_other`, because the shares add. Outside London its average miss is 0.828 and its average lean is -0.194. It is needed because the UK is only ever given in White as a whole (`scripts/model/lib/group-schemes.mjs`), and because a nation whose census does not separate White British can only be scored on it.

## The tests

A nation is tested in its own broad groups, against the matching row. It passes only if every group passes tests 1 to 3.

**Test 1, size of the miss.** The nation's average absolute error is no larger than the limit.

**Test 2, lean.** The nation's average error, ignoring its sign, is no larger than the limit. A lean matters more than scatter, because it does not cancel when councils are added up and it is repeated at each step to 2061.

| Group | Test 1, 32 councils | Test 1, 11 councils | Test 2, 32 councils | Test 2, 11 councils |
|---|---|---|---|---|
| White | 1.26 | 1.66 | 0.71 | 1.14 |
| White British | 1.55 | 1.93 | 1.14 | 1.56 |
| White Other | 1.19 | 1.45 | 1.12 | 1.39 |
| Asian | 0.78 | 1.00 | 0.55 | 0.79 |
| Black | 0.60 | 0.87 | 0.33 | 0.61 |
| Mixed | 0.72 | 1.00 | 0.70 | 0.99 |
| Other | 0.61 | 0.78 | 0.59 | 0.76 |

How each limit is made: draw 20,000 random sets of 32 (or 11) councils from the 285, work out the measure for each set, and take the value that 99 in 100 sets stay within. So the limit is the England and Wales error, with an allowance for how much a small set of councils varies by luck. It reads `areas[].error.<group>` for every area whose `areas[].type` is not `London borough`. `tests/group-schemes.test.mjs` recomputes the whole table.

**Test 3, better than assuming nothing changes.** The nation's average miss is smaller than the miss from simply repeating the previous census share. This is the test that matters for a small group: in a council where a group is 1 per cent of people, any guess near 1 per cent has a small error in points, so tests 1 and 2 alone prove little. Outside London the model's miss was this fraction of the no-change miss: White 0.25, White British 0.22, White Other 0.53, Asian 0.39, Black 0.54, Mixed 0.67, Other 0.65. In London it failed for White Other (1.06), Black (2.40) and Mixed (1.95), and was level for Asian (1.00). The 2011 shares are `areas[code].baseline.groups_absolute` over `areas[code].baseline.total_population` in `src/data/live/ethnic-projections.json`, and for the 11 councils formed since 2011, `areas[code]` in `src/data/live/census-2011-successors.json`.

**Test 4, the ranges hold.** Build each council's range with the England and Wales rule and numbers, unchanged: half-width = `rangesMeta.calibration.rest.<group>.q` times (the group's change over the fitting decade plus `rangesMeta.calibration.rest.<group>.backTestOffset`), both in `src/data/live/ethnic-projections.json`. The census share must fall inside in at least **22 of 32** councils, or **7 of 11**. If the true rate were 80 per cent and councils were independent, a nation would miss that mark by luck 4 times in 100 with 32 councils and 5 times in 100 with 11. This is the same test England and Wales passed by leaving out one region at a time (`rangesMeta.evidence.rest.<group>.leaveOneRegionOut.pct`, 78.9 to 81.8). White as a whole has no `q` in the file and needs one, from the same 285 councils, before the run.

## Do the tests tell good from bad?

Checked on England and Wales, using tests 1 to 3 together:

| Set | Six groups | Five groups, White as a whole |
|---|---|---|
| Random sets of 32 councils outside London that pass | 89.6% | 91.3% |
| Random sets of 11 councils outside London that pass | 77.2% | 78.7% |
| Random sets of 32, or of 11, London boroughs that pass | 0.0% | 0.0% |
| The 22 Welsh councils, against limits made for 22 | pass | pass |

So the tests turn away the place where the model is known to do badly. They also have a cost: a nation where the model works exactly as well as in England and Wales would still fail about 1 time in 10 with 32 councils and about 1 time in 5 with 11, mostly on test 3 for Mixed and Black. The Welsh councils are among the 285, so their pass is a check of the arithmetic, not independent evidence.

## Few councils

- **No stated level for either nation.** London's 33 boroughs carry a range with no "80 per cent" beside it (`rangesMeta.strata.london.level` is null), because a figure read from 33 councils depends on which 33. Scotland has 32 and Northern Ireland 11, so the same rule applies.
- **A pass with 11 councils says less than a pass with 32.** The limits are wider because luck plays a larger part. Even 11 of 11 inside the range would leave the true rate possibly as low as 71.5 per cent (95 per cent Clopper-Pearson interval).
- **The pooled ratio is thin.** Small cells are pulled towards a ratio pooled over all councils scored. That pool is 318 councils in England and Wales and would be 11 in Northern Ireland, where one large council can supply most of it. Where the pooled starting cell holds 5 people or fewer the code uses 1.0, meaning no change (line 475). The run must print how many cells took that default, for each group.

## Small groups

The typical miss as a share of the group itself, outside London: `areas[].error.<group>` over `areas[].actual.<group>`, by the number of people in the group (`areas[].actual.<group>` times `areas[code].current.total_population` in `ethnic-projections.json`). Middle council of each band, with the number of councils.

| Group | Under 500 people | 500 to 999 | 1,000 to 4,999 | 5,000 or more |
|---|---|---|---|---|
| White Other | 47% (1) | none | 18% (95) | 15% (189) |
| Asian | 52% (4) | 16% (17) | 11% (130) | 7% (134) |
| Black | 23% (56) | 25% (62) | 18% (111) | 15% (56) |
| Mixed | 4% (1) | 18% (18) | 14% (202) | 24% (64) |
| Other | 48% (60) | 49% (69) | 44% (125) | 32% (31) |

**The floor: 1,000 people** (decided by the manager session on the owner's delegation, 31 December 2026). A group with fewer than 1,000 people in a council at the latest census gets no projected figure there; it is added to an "all other groups" line, so the council still adds to 100. The reason is lack of evidence, not a cliff in the error: England and Wales has only 4 councils outside London with fewer than 500 Asian residents and 1 each for Mixed and White Other, so nothing shows how the model behaves there. The first draft of this note proposed 500.

How it works in code (`scripts/model/lib/figure-floor.mjs`):

- It applies to Scotland and Northern Ireland only. England and Wales, run without `--nation`, does not call it.
- The count is persons at the latest census (2022 in Scotland), in the group as scored. Exactly 1,000 gets a figure. A nation's own total is held to the floor on the nation's own count.
- **The tests still score every council** (rule 4). The limits above were made from every council, small groups included, so leaving small groups out of the average would compare unlike things. Beside each group the scorer prints how many councils would have a figure and how the model did in those alone. That line is not a test.

That line matters, because leaving small groups out raises the average miss. In England and Wales outside London:

| Group | Councils with 1,000 or more | Average miss there | Average miss in all 285 |
|---|---|---|---|
| White British | 285 | 1.106 | 1.106 |
| White Other | 284 | 0.883 | 0.886 |
| Asian | 264 | 0.551 | 0.522 |
| Black | 167 | 0.503 | 0.337 |
| Mixed | 266 | 0.481 | 0.460 |
| Other | 156 | 0.608 | 0.435 |

**One point is left open.** Where only one group in a council is under the floor, the "all other groups" line is that group's figure under another name. By the 2021 Census that would be so in 29 of the 285 councils. It has to be settled before a Scottish page is made: either the next smallest group joins the line, or the line is not shown.

**Groups may be merged before the run, never after it.** If a census table's groups are too small to score, the merged list goes into `group-schemes.mjs` first.

## Rules that stop the test being bent

1. **Published settings only.** Shrinkage 25 (`settings.SHRINK_K`), ceiling 1.65 (`settings.CCR_CEILING`), floor 0.05 (`settings.CCR_FLOOR`). They were chosen on England and Wales. If they do badly elsewhere that is the finding, and a new setting needs a new proposal.
2. **One scored run for each nation, kept whether it passes or fails**, with the sha256 of every input.
3. **The same control.** Capped by age and sex to the actual census population (`capMode` is `age-sex`), as in England and Wales. That is a best case, so the uncapped run is reported beside it.
4. **Every council scored.** All 32 or all 11. A council with no usable counts is listed as a gap, not filled in.
5. **No past tables, no test, no figures.** For today's councils the run needs ethnic group by age and sex at the first two censuses, 2001 and 2011. At the last census it needs only the total for each ethnic group, to score against, and all people by age and sex, for the cap. If any of these is not published, the nation is not tested and not published.
6. **No allowance for Scotland's longer step.** Its last two censuses are 11 years apart (2011 and 2022), not 10, while a ratio fitted on 2001 to 2011 covers 10. How the two are lined up (`docs/model/UK_CENSUS_INTERVAL.md`) is settled before the run. If the 2022 census is carried back to 2021, the figure scored against is an estimate built partly from 2011, not a count, and the result must say so. It is scored on the corrected version of that figure, and the plain one is printed beside it. The limits stay as they are either way.
7. **The limits are frozen at the file named above.** A later England and Wales run does not move them.

## What each result allows

| Result | Scotland | Northern Ireland |
|---|---|---|
| Tests 1 to 4 pass in every group | Council and national figures, ranges for 2031 and 2041 with no level | The same |
| Tests 1 to 3 pass, test 4 fails | Ranges may be rebuilt on Scotland's own 32 councils, as London's were on 33 | No council figures; 11 councils are too few to build a range on |
| Any group fails test 1, 2 or 3 | No council figures | No council figures |

One failing group stops the nation because the shares add to 100: a miss in one group is a miss in the others. A national figure with no council figures beneath it, and any UK figure that rests on a nation that failed, would need its own proposal.

## Wales in the UK release

The next model release is the UK release. In it the 22 Welsh councils are held to ONS's 2024-based principal projection for Wales, by sex and single year of age. It must not go out unless all of these are done:

1. The run is made with `--wales-control npp-level`, set in the run's own steps (`scripts/model/lib/v81-steps.mjs` or its successor) and not typed by hand.
2. The back-test is run again with that release and published with it.
3. A release entry says that Welsh shares move by up to 0.76 points at 2061 and that Welsh council totals fall by 10.9 to 14.8 per cent at 2061. Both have to be worked out again from the release run.
4. The run's methodology text and the methodology page stop saying that Wales has no national rescale.
5. It is published only on the owner's yes.

The two figures in point 3 were worked out again on this branch on 31 December 2026: control totals built with the option off and on, the forward model run on each with every other setting as in v8.1, and the two compared.

| Year | Welsh council totals cut by | Largest move in any group's share |
|---|---|---|
| 2031 | 0.9% (Ceredigion) to 1.7% (Newport) | 0.10 points (Cardiff, White British) |
| 2041 | 4.2% (Ceredigion) to 5.3% (Newport) | 0.28 points (Cardiff, White British) |
| 2051 | 7.8% (Powys) to 9.0% (Cardiff) | 0.31 points (Cardiff, White British) |
| 2061 | 10.9% (Ceredigion) to 14.8% (Merthyr Tydfil) | 0.76 points (Cardiff, White British) |

With the option off, every projected share equalled the live file. With it on, no English council changed.

## Decisions for Tom

Tom approved the limits for tests 1 to 4. Point 4 is settled at 1,000, by the manager session and not by Tom.

1. The benchmark: 285 councils outside London, not all 318.
2. The 99 in 100 limits. At 95 in 100 the limits are tighter, and a nation as good as England and Wales would fail tests 1 and 2 by luck between 2 and 3 times in 10.
3. Test 3 as a hard test, given that it alone would turn away Northern Ireland by luck about 1 time in 6.
4. The floor: 500 people or 1,000. (Settled: 1,000.)
5. No stated level for either nation, even on a full pass.
6. One failing group stops the nation.
7. The Other group. Added up over the 285 councils, England and Wales itself came out 30.3 per cent too low for Other and 23.4 per cent too high for Mixed (`areas[].error.<group>` and `areas[].actual.<group>`, each times `areas[code].current.total_population`). "No worse than England and Wales" is a weak promise for those two.

## What is hard-coded in `validate_out_of_sample.mjs`

Line numbers are for the file at commit cb87455 (sha256 `b901b14e902068720ef1979de8e90166b5d8bc7b8061aedeca4c90b5b2185869`). Nothing in it was changed.

| Lines | What is fixed | What has to change |
|---|---|---|
| 140 to 144 | The list of accepted flags | A flag naming the nation |
| 152, 153, 205, 363, 367 | The two input files, their column positions and their names, ST101 and DC2101EW | A reader for each nation's tables; `--st101` and `--dc2101ew` change the path only |
| 157, 167, 342 | Country codes; the default is E | Accept S and N, and refuse a run that mixes nations |
| 219 to 223 | Ceiling 1.65, floor 0.05, minimum cell 5, shrinkage 25 | Nothing: they stay as published for the test (rule 1) |
| 243 | The six broad groups, scored everywhere below | Groups from the nation's scheme |
| 247 to 271 | The 16 fitting groups and the 2001 and 2011 code maps | Maps from the supplied census lists |
| 278 to 296 | The same code maps to six broad groups | The same |
| 298 to 309 | Age bands of the two tables | Each nation's bands |
| 313 to 320 | How a band is spread over single years of age | A check that the weights suit the nation's bands |
| 347 | Sex code 1 is male | Read from the table |
| 376 to 410 | Changed councils, summed from their 2011 districts, for England and Wales only | Each nation's own list of boundary changes |
| 412, 693 | Area names, from the England and Wales site file | Names from the area registry |
| 416 to 422 | The map from the 2021 base groups to six | The nation's scheme |
| 432 | A council counts as observed only if it has a White British share | Test the nation's own groups; as written, a nation with no White British loses every council, and the only sign is the count of areas scored |
| 466 to 481, 548 to 552, 580, 581 | A ten-year gap: age plus 10 in the fit and in the step | The gap between censuses, 11 years for Scotland from 2011 |
| 475 | Pooled ratio of 1.0 where the cell holds 5 people or fewer | Count and print these |
| 535 to 537, 602 to 606 | Child to woman ratio from ages 0 to 9 and women 15 to 44, divided by 10; 0.512 of births male | Follow the length of the step |
| 597 | Three in ten people aged 90 and over survive the step | Follow the length of the step |
| 653 to 656 | Authority types by E and W codes; anything else is "Other" | Types for Scotland and Northern Ireland, or none |
| 678, 679 | Start figures named for 2001 and 2011 | Names that follow the census years |
| 744 | Floor of 1,000 people for average percentage errors | Keep: it is the same floor as above |
| 799, 839, 843, 855, 935 | White British as the headline and the only group whose bands are tested | A headline group for each nation |
| 869 to 877, 886 to 899, 909 to 911, 923 | Text naming the censuses, years and tables | Text from the nation's settings |

There is also nothing in the script for test 3 (no change) or for the test 4 count; `--band-inputs` already gives the earlier shares both need (lines 668 to 680).

## Not done

- No Scottish or Northern Irish census table was read for this note, so whether the tables in rule 5 exist for today's councils is not confirmed here.
- `q` for White as a whole (test 4) is not computed. It needs the 2001 shares, which are not in a committed file.
- The limits treat councils as if drawn at random from England and Wales. A nation's councils share its own history, so its real chance of failing is not exactly the percentages above.
