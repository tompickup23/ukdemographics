# Before Scotland is scored: what must be fixed in writing

**Status: complete.** Started and completed on 31 December 2026. Every box was ticked before any back-test or forecast of Scotland was run.

Scotland gets one scored run, kept whether it passes or fails (`UK_BACKTEST_CRITERIA.md`, rule 2). So every choice that could move the result is written down first. `node scripts/model/run_v81.mjs --nation scotland --back-test` refuses to run until three things are true: the status line above says `Status: complete.`, no box below is empty, and the table at the end gives a sha256 for all six input files. It then refuses any other file.

**How to tick a box.** Put an `x` in it and write who decided, when, and where the decision is recorded. A decision made by the manager session on the owner's delegation says so. It is not to be written as Tom's own.

**No Scottish forecast should be made before this is complete either.** The runner refuses one until `SCOTLAND_BACKTEST_RESULT.md` exists. A forecast is a result, and seeing one would spoil the horizon design (`UK_HORIZON_DESIGN.md`), which was settled without one.

## Settled already

- [x] **The limits for tests 1 to 4, for 32 councils.** Approved by Tom, 31 December 2026: `UK_BACKTEST_CRITERIA.md`.
- [x] **The floor of 1,000 people at the 2022 census.** Manager session on the owner's delegation, 31 December 2026: the same note.
- [x] **Broad groups.** African, and Caribbean or Black, go to Black. Arab goes to Other. Manager session on the owner's delegation, 31 December 2026: the same note.
- [x] **Published settings only.** Shrinkage 25, ceiling 1.65, floor 0.05. No damp on White Other and no School Census step. The runner takes no other: `scripts/model/run_nation.mjs`, `scripts/model/lib/nation-config.mjs`.
- [x] **The hybrid growth rule is scored beside the published rule, as a comparison.** Decided by Tom, 31 December 2026. The rule is GM as fixed in `GROWTH_STUDY_PLAN.md` (PR 285): cohorts that grew add the same number of people, and Mixed births come from a rate shared across Asian, Black, Mixed and Other women. It is a comparison and not a test. Scotland's one scored run is made on the published rules, and its pass or fail on the approved tests 1 to 4 is the result whatever GM shows. GM is run once, from the same commit and the same input files, reported with the same scores beside the result, and kept whatever it shows. No other variant is run. Why: the 2011 to 2021 decade in England and Wales has been used several times, and Scotland is data neither rule has seen (`GROWTH_STUDY_RESULT.md`).

## Settled by the manager session

Each of these was decided by the manager session on the owner's delegation, 31 December 2026. None is Tom's own decision, and none follows a result: nothing Scottish has been run.

- [x] **The merged group list across 2001, 2011 and 2022.** **Decided by the manager session on the owner's delegation, 31 December 2026.** The 12 groups for the back-test and the 14 for the forecast, as `SCOTLAND_INPUTS.md` proposed. Each group and the printed categories it takes are under "The merged groups" below. Why: they are the finest groups all the censuses used have, no merge crosses a broad group, and all six broad groups survive. The 2001 table is S235, which has 14 groups. No group is merged, split or moved after the run.
- [x] **Other Asian stays in Asian.** **Decided by the manager session on the owner's delegation, 31 December 2026.** Why: moving it to Other would make both broad groups unlike England and Wales's, so the approved limits would no longer fit them. The 2001 category was only "Other South Asian", so other Asian people may have been counted in Other that year. The result has to say that part of the 2001 to 2011 change in Other Asian and in Other may be a change of category and not of people.
- [x] **The eleven year interval.** **Decided by the manager session on the owner's delegation, 31 December 2026.** Option (a), corrected, in `UK_CENSUS_INTERVAL.md`. Why: it keeps the ten year step and the years the rest of the UK uses, and on that note's synthetic cases it did best, or level with the best. With these points:
  - 2001 and 2011 are moved to mid-year as one pair, and 2021 comes from the line between 2011 and 2022.
  - Scotland is scored on the corrected 2021 mix only: see "Which 2021 mix is scored".
  - The result says that the 2021 mix is an estimate carried back from 2022, not a count.
  - The limits stay as they are.
- [x] **Which 2021 mix is scored.** The corrected one only. The plain one is still worked out and printed beside it, marked "not scored", and a fail on it alone does not change the result. **Answered by Tom, 31 December 2026**, in the engine review session, in the words "Corrected only", before any Scottish result was seen, as recorded in that session's `REVIEW.md` (kept outside the repo). The manager session is confirming it with him, and the go-ahead box stays open until he has. The limits do not change. It replaces an earlier line here, by the manager session, that asked for a pass on both. Why: Scotland's census dates make its test harder than the one the limits were made from, almost all because of the plain version. The odds are under "What scoring on one version costs and saves".
- [x] **The tolerance for gaps left by disclosure control.** **Decided by the manager session on the owner's delegation, 31 December 2026.** 19 people for 2022, and none for 2001 or 2011. Why: `scotland-base-record.json` (`fitChecks`) shows that the largest gap between the groups and everyone, in any council, sex and age band, is 19 people in 2022 (Midlothian, males aged 45 to 49; 1,280 bands compared, 136 equal). It shows no gap at all in 2011 (1,280 bands) or 2001 (1,472 bands). NRS states no limit, so 19 is what was found and not a rule of theirs. A rebuilt file that goes over its tolerance stops the build (`SCALING_LIMIT` in `scripts/model/build_scotland_base.mjs`). The tolerance is never raised.
- [x] **Boundary changes.** **Decided by the manager session on the owner's delegation, 31 December 2026.** The small changes of 2018 and 2019 to Fife, Perth and Kinross, Glasgow City and North Lanarkshire are accepted as they are. Why: Public Health Scotland calls them minor, no table held shows how many people moved, and the 2001 council totals point to no large move (`SCOTLAND_INPUTS.md`). The result says so.
- [x] **Mixed tripled between the 2011 and 2022 censuses, and this is known before the run.** **Decided by the manager session on the owner's delegation, 31 December 2026.** The printed tables give 19,815 people in 2011 (DC2101SC) and 60,899 in 2022 (UV201a), both the 32 councils' totals added up, and 12,764 in 2001 (S235). Why it is written here: a ratio cannot tell growth from a change in how people answered, and the run has to be read with that in mind whichever way it goes. The result says so.
- [x] **What the pass is compared with.** **Decided by the manager session on the owner's delegation, 31 December 2026.** The same model with nothing fitted is printed beside the result: every cohort ratio 1.0, with births and the cap to the 2021 population kept. It is a comparison and not a test, and the approved tests do not change. Why: the independent check of Northern Ireland found that such a model passed the same two tests, so a pass means little without it.
- [x] **The code for the comparisons.** Commit `7844f5d`, 31 December 2026. `--comparisons` makes exactly two outputs, GM and the unfitted model, each in its own file (`run/comparison-gm.json` and `run/comparison-unfitted.json`, with a text copy). They are made after the scored files have been written, only read them, and check at the end that they have not changed. No other variant can be run. The same scores are printed for each, with the miss in people, and with "within" or "not within" the limit in place of pass or fail. `tests/scotland-run.test.mjs` shows, on invented counts, that the scored record is the same byte for byte with and without them, apart from the time it was started.
- [x] **The independent rebuild.** **Decided by the manager session on the owner's delegation, 31 December 2026.** A separate session does it, from the five input files and the committed mid-year estimates, with its own code that imports nothing from the runner or its libraries. A match is every scored share equal at two decimal places and the same pass or fail on every test. Why: that is what was done for Northern Ireland, and it checks the arithmetic without a second scored run. A mismatch puts the result on hold until the cause is found, and never allows a second scored run.
- [x] **The words for each result.** **Decided by the manager session on the owner's delegation, 31 December 2026.** They are in `SCOTLAND_RESULT_TEMPLATE.md`, for a pass, a pass of tests 1 to 3 with a fail on test 4, and a fail, with only the figures to be filled in.
- [x] **What the comparison means for the next model version.** **Decided by the manager session on the owner's delegation, 31 December 2026.** The rule is in the next section.

## The rule for the next model version

Fixed before the run. GM is recommended as the next model version for the whole UK if, on Scotland's 32 councils, in the run capped by age and sex:

1. its average miss over the six broad groups is lower than the published rule's;
2. it is worse in at most one group, by the definition of "worse" in `GROWTH_STUDY_PLAN.md`: the 95 per cent interval of the change in average miss, from a paired bootstrap over councils (2,000 draws, seed 1), lies wholly above nought, and the miss rises by at least 5 per cent; and
3. its total of Mixed children aged 0 to 9 is closer to the census.

Otherwise the published rule stays. Either way the result is reported in full.

**It can be worked out from the scorer's outputs.** `scripts/model/lib/next-version-rule.mjs` reads the scored record and the GM file and nothing else, and the answer is written into the GM file. Points 1 and 2 need each council's error in each group, which the record already held. Point 3 needed one addition: each council's row now carries its Mixed children aged 0 to 9, projected and counted.

Two things the rule left unsaid, settled before any run:

- **It is judged on the corrected 2021 mix only**, as Scotland is. The plain version is reported beside it. **Answered by Tom, 31 December 2026**, in the engine review session, in the words "Yes, corrected only", before any Scottish result was seen, as recorded at the end of that session's `REVIEW.md`. A level result is not "lower" or "closer".
- **"The census" in point 3** is the 2021 mix carried back from the 2022 census, because Scotland has no count for 2021.

**What it cannot show.** With 32 councils the interval in point 2 is wider than it was with 318, so a real worsening is easier to miss here. The point sets a low bar, and a pass on it is weak evidence. The rule recommends and does not adopt: the owner decides. It does not turn a fail on tests 1 to 4 into a pass, and it does not say whether Scottish figures could be published under GM, because Scotland's one scored run is on the published rule.

## What scoring on one version costs and saves

From the engine review of 31 December 2026: councils in England and Wales outside London, a made-up 2022 census that carries 2011 to 2021 on at a steady pace, the full engine, and 5,000 random sets of 32 councils.

| Scored as | Pass tests 1 to 3 | Pass all four |
|---|---|---|
| As published | 91.0% | 79.5% |
| Corrected only (**used**) | 87.7% | 73.9% |
| Plain only | 58.4% | 40.9% |
| Both | 58.1% | 39.9% |

So a nation the model fits as well as England and Wales would have failed tests 1 to 3 about 4 times in 10 if both had to pass, and fails about 1 time in 8 on the corrected version, against about 1 in 10 as published.

**Limits of this evidence, as the review states them:** the 2022 census is synthetic, a steady pace is assumed, and random sets are not a real nation. The direction is firm and the percentages are a guide. The choice makes the test easier to pass than the rule it replaces, so the result has to say which version was scored and what the other showed.

## Still open, for the manager session

- [x] **How far ahead Scotland may be shown.** **Adopted by Tom, 31 December 2026**, in the manager session, before any Scottish run: `UK_HORIZON_DESIGN.md`, with all six of its questions answered as it recommends. The first rule, `UK_HORIZON_RULE.md`, was not adopted. The design's numbers and choices are fixed and are not changed after Scotland's result. They include what follows from GM in the comparison:
  - If Scotland passes and GM is within tests 1 to 3, Scotland is shown under the design.
  - If Scotland passes and GM is not, the second figure is dropped in every nation.
  - If Scotland fails, no Scottish figure is shown, whatever GM does.
  - GM's result never decides whether Scotland passes. The design does not say which 2021 mix GM is read on. It is taken here to be the corrected one, as for the scored run. The manager session should confirm that with the go-ahead.
- [x] **The state of the code.** The run is made from the commit that ticks this box and the go-ahead, which differs from `a0d1a4f` only in this checklist and in `tests/pre-run-checklist.test.mjs`. An independent pre-flight check on 31 December 2026 read and rehearsed `a0d1a4f` on a made-up nation and found it fit for the run (its write-up is kept outside the repo and is summarised in the result note). `--nation scotland --check` read 11 files and found no problem. The run is not started until the full test suite has passed in CI on this commit, with nothing uncommitted. Recorded by the manager session, 31 December 2026.
- [x] **The go-ahead.** Given by Tom to the manager session on 31 December 2026, before any Scottish result existed, in one answer to three questions. (1) He confirmed "corrected only": Scotland is scored on the corrected 2021 mix, the rule for the next model version is read on the corrected mix, and so is GM for the horizon design. (2) If Scotland fails and GM is also outside its limits there, the second figure is dropped everywhere, in every nation; this settles the two readings of `UK_HORIZON_DESIGN.md` that the release contract found. (3) The go-ahead for the one scored run. Marking this list complete opens the lock.

**The run**, once every box is ticked, the status line says `Status: complete.` and that change is committed, is one command, made once from that commit:

```
node scripts/model/run_v81.mjs --nation scotland --back-test --comparisons
```

The runner refuses it if anything is uncommitted, if a file is not the one named below, if a file under `scripts/` was never committed, if it is started from another checkout, if `--inputs` or `--out-dir` is given, if a scored run is already in `data/model/nations/scotland/run/`, or if `SCOTLAND_BACKTEST_RESULT.md` exists. If the scored run is written and a comparison then stops, `--comparisons` on its own makes the comparisons, from the same commit and before the result is committed. It refuses if either comparison is there already, so where only one was written, that one's two files are first moved to a second place and kept. It makes the same figures again. The scored files are not touched, and the scored run is never made again.

**If it stops before writing.** The runner checks its own output before it writes or prints anything: every value is a number, no cell has people to place and nobody modelled to carry them, and every total adds up. If a check fails it says which one and shows no share. No record and no result then exist, so the fault is put right and written down here, and the run is made. That is not a second scored run.

**As soon as it has run, pass or fail, before anything else:**

1. Copy the whole of `data/model/nations/scotland/run/` out of that folder, which git ignores, to a second place, and check that `shasum -a 256` gives the same for every file.
2. Put the scored record in `docs/model/` as a dated file, as was done for Northern Ireland, and write `SCOTLAND_BACKTEST_RESULT.md` from the template with its sha256.
3. Commit both and push at once. Until that is done, nothing outside this disk shows that the one run has been made, and a second checkout would not refuse another.
4. Only then start the independent rebuild, or anything else.

## The merged groups

The printed categories are word for word as in each file. `tests/pre-run-checklist.test.mjs` holds these tables to the code.

**The back-test, 12 groups**

| Group | Broad group | 2001 | 2011 | 2022 |
|---|---|---|---|---|
| White Scottish | White British | White Scottish | White: Scottish | White: White Scottish |
| Other White British | White British | Other white British | White: Other British | White: Other White British |
| White Irish | White Other | White Irish | White: Irish | White: White Irish |
| Other White, with Polish, Gypsy/Traveller, Roma and Showperson | White Other | Other White | White: Other White; White: Polish; White: Gypsy/Traveller | White: Other White; White: White Polish; White: Gypsy/ Traveller; White: Roma; White: Showperson |
| Mixed | Mixed | Any Mixed Background | Mixed or multiple ethnic groups | Mixed or multiple ethnic group |
| Pakistani | Asian | Pakistani | Asian, Asian Scottish or Asian British: Pakistani, Pakistani Scottish or Pakistani British | Asian, Asian Scottish or Asian British: Pakistani, Pakistani Scottish or Pakistani British |
| Indian | Asian | Indian | Asian, Asian Scottish or Asian British: Indian, Indian Scottish or Indian British | Asian, Asian Scottish or Asian British: Indian, Indian Scottish or Indian British |
| Bangladeshi | Asian | Bangladeshi | Asian, Asian Scottish or Asian British: Bangladeshi, Bangladeshi Scottish or Bangladeshi British | Asian, Asian Scottish or Asian British: Bangladeshi, Bangladeshi Scottish or Bangladeshi British |
| Chinese | Asian | Chinese | Asian, Asian Scottish or Asian British: Chinese, Chinese Scottish or Chinese British | Asian, Asian Scottish or Asian British: Chinese, Chinese Scottish or Chinese British |
| Other Asian | Asian | Other South Asian | Asian, Asian Scottish or Asian British: Other Asian | Asian, Asian Scottish or Asian British: Other Asian |
| African, Caribbean and Black | Black | African; Caribbean; Black Scottish or other Black | African: African, African Scottish or African British; African: Other African; Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British; Caribbean or Black: Black, Black Scottish or Black British; Caribbean or Black: Other Caribbean or Black | African: African, African Scottish or African British; African: Other African; Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British; Caribbean or Black: Black, Black Scottish or Black British; Caribbean or Black: Other Caribbean or Black |
| Other, with Arab | Other | Other Ethnic Group | Other ethnic groups: Other ethnic group; Other ethnic groups: Arab, Arab Scottish or Arab British | Other ethnic groups: Other ethnic group; Other ethnic groups: Arab, Arab Scottish or Arab British |

**The forecast, 14 groups**, with White Polish and Arab on their own because 2011 and 2022 both have them

| Group | Broad group | 2011 | 2022 |
|---|---|---|---|
| White Scottish | White British | White: Scottish | White: White Scottish |
| Other White British | White British | White: Other British | White: Other White British |
| White Irish | White Other | White: Irish | White: White Irish |
| White Polish | White Other | White: Polish | White: White Polish |
| Other White, with Gypsy/Traveller, Roma and Showperson | White Other | White: Other White; White: Gypsy/Traveller | White: Other White; White: Gypsy/ Traveller; White: Roma; White: Showperson |
| Mixed | Mixed | Mixed or multiple ethnic groups | Mixed or multiple ethnic group |
| Pakistani | Asian | Asian, Asian Scottish or Asian British: Pakistani, Pakistani Scottish or Pakistani British | Asian, Asian Scottish or Asian British: Pakistani, Pakistani Scottish or Pakistani British |
| Indian | Asian | Asian, Asian Scottish or Asian British: Indian, Indian Scottish or Indian British | Asian, Asian Scottish or Asian British: Indian, Indian Scottish or Indian British |
| Bangladeshi | Asian | Asian, Asian Scottish or Asian British: Bangladeshi, Bangladeshi Scottish or Bangladeshi British | Asian, Asian Scottish or Asian British: Bangladeshi, Bangladeshi Scottish or Bangladeshi British |
| Chinese | Asian | Asian, Asian Scottish or Asian British: Chinese, Chinese Scottish or Chinese British | Asian, Asian Scottish or Asian British: Chinese, Chinese Scottish or Chinese British |
| Other Asian | Asian | Asian, Asian Scottish or Asian British: Other Asian | Asian, Asian Scottish or Asian British: Other Asian |
| African, Caribbean and Black | Black | African: African, African Scottish or African British; African: Other African; Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British; Caribbean or Black: Black, Black Scottish or Black British; Caribbean or Black: Other Caribbean or Black | African: African, African Scottish or African British; African: Other African; Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British; Caribbean or Black: Black, Black Scottish or Black British; Caribbean or Black: Other Caribbean or Black |
| Arab | Other | Other ethnic groups: Arab, Arab Scottish or Arab British | Other ethnic groups: Arab, Arab Scottish or Arab British |
| Other | Other | Other ethnic groups: Other ethnic group | Other ethnic groups: Other ethnic group |

## What has been seen already

To be kept up to date, so that nobody can say later that a choice was blind when it was not. The census counts for 2001, 2011 and 2022 have been read, in full, by the sessions that built the bases. They show how each group changed, and so how far a guess of no change would miss. They do not show what the model projects. No projected Scottish share, council or national, has been worked out.

On 31 December 2026 the session that filled in this list read the counts in `scotland-base-record.json` and rebuilt the base files. It rehearsed the run on invented counts only (`tests/scotland-run.test.mjs`).

## The input files

Written by `scripts/model/build_scotland_base.mjs` and `scripts/model/build_scotland_estimates_2001.mjs` into `data/model/nations/scotland/`, which git ignores. Built for the last time on 31 December 2026, after the group list and the tolerance were settled. `backtest/groups.json` differs from the earlier build only in its status line, which now says the list was accepted. The three census files and the 2001 estimates came out the same as in the branch of PR 280. If a file changes after that, the change and its reason are written here first.

| File | From | sha256 |
|---|---|---|
| `backtest/groups.json` | the merged group list | `b814ca9435930d6aab2cab016e82f94d079c388fec25e5b50ef3d3a9be4f63dd` |
| `backtest/census_2001.json` | S235, 2001 Census | `c804c99a050ccabfd70240f8289f08f1fb1baec6b4f9a66318c34b7dbc8a8283` |
| `backtest/census_2011.json` | DC2101SC and DC1117SC, 2011 Census | `a6daf9bbb762c35051acb4a56d45c09cb92e5823080d8e73c41a023affaab66b` |
| `backtest/census_2022.json` | UV201a and UV102a, 2022 Census | `5e1de8045c8a22799b9fb389e3a741ee9affc3613fb67847e71ec95053c0bcaa` |
| `backtest/estimates_2001.json` | NRS mid-2001 estimates, as republished by Public Health Scotland | `9fc6639f390e79975b2936fdee118a24dc692f6d2de66a53da48a895aa4f5548` |
| `src/data/live/age-pyramids-uk.json` | ONS mid-year estimates, release MYE25UK, table MYEB1 | `24b37261362f05cdf1d3e1390ba20423bd6c8c2b55c38907f95d974e98130f73` |

The last file holds the mid-2011 and mid-2021 estimates, which set the sizes, the cap and the population scored against. It is committed. The two censuses of 2011 and 2022, and that of 2001, are also held against the estimates of their own year by council and sex, so that two councils or the sexes put the wrong way round are caught (`ESTIMATE_GAPS` in `scripts/model/lib/nation-inputs.mjs`). The largest gap in total is 2.28 per cent for both sexes together and 3.89 for one sex (Argyll and Bute, 2022, males), and by single year of age 6.38 (Shetland Islands, 2022, females). The limits are 4 and 6.5.
