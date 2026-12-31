# Northern Ireland as one area: the proposed test

**Status: approved.** Tom approved this test on 31 December 2026, as proposed and before any back-test of Northern Ireland had been run. No limit here follows a model result for Northern Ireland, because there is none, and none may be moved after one is seen. The approval opens the lock on the scored run. It is not an instruction to make the run, which can be made once only.

## What is proposed

One projection for Northern Ireland as a whole, in five groups: White, Asian, Black, Mixed and Other. White is one group, because Northern Ireland publishes no White British. It would be used as Northern Ireland's part of a UK total. **There would be no projection for any of the 11 districts.** `UK_BACKTEST_CRITERIA.md` needs 2001 by ethnic group, age and sex for today's councils (rule 5). NISRA publishes that table on the 26 older districts, which do not fit inside the 11. Rule 5 stays as written, so the districts are "not tested".

## The test

Ratios are fitted on 2001 to 2011 for Northern Ireland as one area. They are carried one step to 2021 and scored on the 2021 Census. The settings are the published ones: shrinkage 25, ceiling 1.65, floor 0.05. The scored run is capped by age and sex to the 2021 population, as in England and Wales, which is a best case. The run with no cap is printed beside it and is not scored. There is one scored run, kept whether it passes or fails.

**Test 1, size of the miss.** In every group the miss, in points of the population and in either direction, is no larger than:

| Group | Largest miss allowed |
|---|---|
| White | 1.35 |
| Asian | 0.88 |
| Black | 0.62 |
| Mixed | 1.04 |
| Other | 0.82 |

**Test 2, better than assuming nothing changes.** In every group the miss is smaller than the miss from repeating the 2011 share.

Northern Ireland passes only if all five groups pass both tests. A lean and a miss are the same figure for one area, so there is no separate test of lean.

**Not a test: the range.** The run also prints whether each 2021 share falls inside the range the England and Wales rule would give (`UK_BACKTEST_CRITERIA.md`, test 4). That rule was made to hold about 80 times in 100, so one area outside it proves nothing.

## Where the limits come from

Source: `src/data/live/out-of-sample-validation.json`, edition v8.1, sha256 `f7d2f2b400c75d0e04d97de29f157c1133b3034656fe925908a0e36c1dac1538`, field `areas[].error.<group>`. White is White British plus White Other.

The limits for 11 councils in the criteria note are for an average, and an average of 11 misses varies much less than one miss. A single area needs limits made from single areas.

1. Take the councils outside London with 100,000 or more people and a White share of 95 per cent or more at the 2011 Census. There are 100 of them, 12 of them in Wales. Northern Ireland had 1,810,863 people and a White share, with Irish Traveller, of 98.28 per cent (NISRA, 2011 Census, table KS201NILGD).
2. Put each group's misses in order. The limit is the 99th of the 100, so 99 in 100 of these councils stay within it.

Councils of like make-up matter more than councils of like size. The size of a miss in points follows the size of the minority population, so limits that let in large and diverse cities would be easy to clear. No council outside London is as large as Northern Ireland. The largest, Birmingham, had 1,073,045 people in 2011.

What other choices would have given, for comparison. None is proposed.

| Councils outside London | Number | White | Asian | Black | Mixed | Other |
|---|---|---|---|---|---|---|
| **100,000 or more people, White 95% or more (proposed)** | 100 | 1.35 | 0.88 | 0.62 | 1.04 | 0.82 |
| The same, at 95 in 100 | 100 | 1.07 | 0.66 | 0.47 | 0.65 | 0.55 |
| 100,000 or more people, White 97% or more | 60 | 1.35 | 0.50 | 0.69 | 1.14 | 0.82 |
| 200,000 or more people, any make-up | 71 | 6.54 | 3.57 | 3.96 | 5.76 | 1.38 |
| All | 285 | 5.49 | 2.57 | 3.96 | 2.72 | 2.22 |

**What had been seen.** The census totals for 2011 and 2021 are public, and the writer had seen them. They show how far a guess of no change would miss: White 1.59 points, Asian 0.55, Black 0.38, Mixed 0.42 and Other 0.23 (NISRA, KS201NILGD and Census 2021 table C21005NI). So in every group but White, doing nothing would clear test 1. Test 2 does most of the work.

## How often a good area would fail

| Set | Pass test 1 | Pass test 2 | Pass both |
|---|---|---|---|
| The 100 councils, published back-test | 96% | 58% | 57% |
| The 100 councils, each run alone as one area | 84% | 60% | 52% |
| 33 London boroughs, each run alone as one area | 0% | 9% | 0% |

**Northern Ireland could fail about 2 times in 5, or more, with a model that works as well there as in England and Wales.** Most of those failures come from test 2 in one group. In the councils run alone it is most often Other (20 of the 100) or Black (17); in the published back-test, Asian (23) or Mixed (19). That is the price of asking every group to pass, which is the rule for the councils too.

The middle row is the fairer guide. In the published back-test a council's thin cells are pulled towards a ratio pooled over all 318 councils. Northern Ireland has no such pool, so its ratios are its own, and a group with 5 people or fewer in a 2001 cell gets a ratio of 1.0, meaning no change. The run prints how many cells that was.

The same one-area run on the English regions and Wales, capped:

| Area | White | Asian | Black | Mixed | Other | Result |
|---|---|---|---|---|---|---|
| North East | -0.25 | 0.43 | -0.14 | 0.23 | -0.28 | pass |
| North West | -0.74 | 0.77 | -0.06 | 0.41 | -0.39 | pass |
| Yorkshire and The Humber | -2.06 | 1.28 | 0.23 | 0.62 | -0.07 | fail |
| East Midlands | -1.52 | 0.76 | 0.06 | 1.05 | -0.33 | fail |
| West Midlands | -1.34 | 0.77 | 0.16 | 0.90 | -0.50 | fail |
| East of England | -0.86 | 0.66 | 0.28 | 0.56 | -0.65 | pass |
| London | -5.08 | 1.93 | 2.73 | 1.55 | -1.14 | fail |
| South East | -0.93 | 0.72 | 0.13 | 0.68 | -0.60 | pass |
| South West | -0.48 | 0.20 | 0.31 | 0.42 | -0.44 | fail |
| Wales | -0.85 | 0.66 | 0.06 | 0.14 | -0.01 | fail |

Predicted minus actual, in points. **White comes out too low in all ten.** Expect the same lean in Northern Ireland. A pass would not show that it is absent.

## What one area can and cannot show

**It can show** that the method is badly wrong for Northern Ireland. A miss far beyond what like councils had would stop the figures.

**It cannot show** that the method is right:

* It is one result. No rate of error can be worked out from it. Five groups are not five results, because the shares add up to 100.
* It covers one decade, 2011 to 2021. It says nothing about the decades to 2061.
* It says nothing about any district. Misses in the districts can cancel in the total.
* It is capped to the known 2021 population, which no forecast has.
* The 2001 and 2011 figures by single year of age are fitted from bands, not counted. The test cannot tell a fault in the fitting from a fault in the model.
* Other is the weakest group. In 2021 it holds Roma and Arab, which had no category of their own in 2001 or 2011.

## The floor of 1,000 people

For Northern Ireland as a whole the floor changes nothing. Every group is above it.

| Group | People, 2021 Census |
|---|---|
| White, with Irish Traveller | 1,840,185 |
| Asian | 30,663 |
| Black | 11,031 |
| Mixed | 14,382 |
| Other, with Roma and Arab | 6,914 |

Source: NISRA, Census 2021, table C21005NI. The smallest of the ten groups the model runs in is Pakistani, with 1,599. The floor would matter in the districts, but they have no projection. It gives no assurance about the smaller groups here. Outside London, the middle England and Wales council with 5,000 or more people in the Other group still missed by 32 per cent of the group.

## Inputs

From draft PR 281 (`claude/uk-model-ni-base`), made by `scripts/model/build_ni_base.mjs` and recorded in its `docs/model/ni-base-record.json`. They sit in `data/model/nations/northern-ireland/`. The 11 districts are added up to one area for 2011 and 2021; the 2001 file is already Northern Ireland as a whole.

| File | From | sha256 |
|---|---|---|
| `backtest/groups.json` | ten groups that can be formed in all three censuses | `9e794e67799e17309805223aa9349585622279edc9b9726c9903c314c00c755a` |
| `backtest/census_2001.json` | S303, 2001 Census, with the mid-2001 estimate for single years | `7ec55114734761b4712ced8906ffb493a6db07b1bb7f2be0ef32bde3453f95d2` |
| `backtest/census_2011.json` | CT0156NI, 2011 Census, with QS103NILGD for single years | `52e45e5f6029f46e57ec44fa9add6e02b4587c90cf767dcf9164637b76ca58ac` |
| `backtest/census_2021.json` | DT-0035, Census 2021, with C21002LGD for single years | `30ce84ab7563c150c9e7f283879d89baf067594268b685419e58ac81c1fad055` |

**The 2021 base is 9 people short of NISRA's own figure for Northern Ireland.** The 11 districts add up to 1,903,166, and table C21002NI gives 1,903,175, because NISRA perturbs the two tables separately. The sum of the districts is kept. Using NISRA's row instead would move no group's share by as much as 0.00001 of a percentage point. The 2011 districts add up exactly. This paragraph was added after the approval, and before any run. It changes no limit, test or input file.

The runner refuses any other file. If PR 281 changes one before the run, this table has to be changed first, and the reason written here.

## What each result allows

| Result | Northern Ireland |
|---|---|
| Every group passes both tests | One figure for each group for Northern Ireland, and its part in a UK total for the five groups. No district figures |
| Any group fails either test | No figures for Northern Ireland. No UK figure by ethnic group. Either would need another proposal |

If it passes, the figures are described as tested on one area over one decade. A range from the England and Wales rule is shown for 2031 and 2041 only if all five 2021 shares fell inside theirs in the scored run, and never with a stated level. If not, no range is shown and the page says that none has been tested.

## Corrections, 31 December 2026

Made after the scored run. **The result is unchanged, and no limit, test or input file has changed.** An independent check found that the sentence under "How often a good area would fail" named Asian and Mixed as the usual failures without saying that this is the published back-test. It is corrected in place. The run file records the sha256 of this note as it stood at the run (commit `c3acd42`). The other corrections are in `NI_BACKTEST_RESULT.md`.

## Running it

```
node scripts/model/run_v81.mjs --nation northern-ireland --check
node scripts/model/run_v81.mjs --nation northern-ireland --back-test
```

The first reads the files and writes nothing. The second makes the one scored run. It refuses any input file but the four above, and it refuses to replace a scored run that is there already.

`tests/one-area-score.test.mjs` works out the limits, the comparison table and the published back-test's pass rates again from the live file, and holds the code to this note. `tests/nation-run.test.mjs` works out the one-area rows. That test needs the held census files, so CI skips it.
