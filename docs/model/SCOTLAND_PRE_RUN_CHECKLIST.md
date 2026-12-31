# Before Scotland is scored: what must be fixed in writing

**Status: open.** Started on 31 December 2026. No back-test and no forecast of Scotland has been run.

Scotland gets one scored run, kept whether it passes or fails (`UK_BACKTEST_CRITERIA.md`, rule 2). So every choice that could move the result is written down first. `node scripts/model/run_v81.mjs --nation scotland --back-test` refuses to run until three things are true: the status line above says `Status: complete.`, no box below is empty, and the table at the end gives a sha256 for all five input files. It then refuses any other file.

**How to tick a box.** Put an `x` in it and write who decided, when, and where the decision is recorded. A decision made by the manager session on the owner's delegation says so. It is not to be written as Tom's own.

**No Scottish forecast should be made before this is complete either.** The runner does not stop that. A forecast is a result, and seeing one would spoil the horizon rule.

## Settled already

- [x] **The limits for tests 1 to 4, for 32 councils.** Approved by Tom, 31 December 2026: `UK_BACKTEST_CRITERIA.md`.
- [x] **The floor of 1,000 people at the 2022 census.** Manager session on the owner's delegation, 31 December 2026: the same note.
- [x] **Broad groups.** African, and Caribbean or Black, go to Black. Arab goes to Other. Manager session on the owner's delegation, 31 December 2026: the same note.
- [x] **Published settings only.** Shrinkage 25, ceiling 1.65, floor 0.05. No damp on White Other and no School Census step. The runner takes no other: `scripts/model/run_nation.mjs`, `scripts/model/lib/nation-config.mjs`.
- [x] **The hybrid growth rule is scored beside the published rule, as a comparison.** Decided by Tom, 31 December 2026. The rule is GM as fixed in `GROWTH_STUDY_PLAN.md` (branch of PR 285): cohorts that grew add the same number of people, and Mixed births come from a rate shared across Asian, Black, Mixed and Other women. It is a comparison and not a test. Scotland's one scored run is made on the published rules, and its pass or fail on the approved tests 1 to 4 is the result whatever GM shows. GM is run once, from the same commit and the same input files, reported with the same scores beside the result, and kept whatever it shows. No other variant is run. Why: the 2011 to 2021 decade in England and Wales has been used several times, and Scotland is data neither rule has seen (`GROWTH_STUDY_RESULT.md`).

## To settle

- [ ] **The merged group list across 2001, 2011 and 2022.** The 2001 table is S235, which has 14 groups, not S201, which has 5. The session working on Scotland's bases proposes the list; `SCOTLAND_INPUTS.md` on the branch of PR 280 has one of 12 groups. To be written here: each merged group, the printed categories it takes from each census, and why. Groups may be merged before the run and never after it.
- [ ] **Other Asian.** In 2001 the category was only "Other South Asian". Either it stays in Asian and the result says that part of the change may be a change of category, or it moves. The same decision covers what "Other" held in 2001.
- [ ] **The eleven year interval.** `UK_CENSUS_INTERVAL.md` recommends moving both censuses to mid-year and is a method note, not a decision. To be accepted in writing, with these points:
  - 2001 and 2011 are moved as one pair, and 2021 comes from the line between 2011 and 2022.
  - Scotland is scored against two versions of the 2021 mix, corrected and plain, and has to pass tests 1 to 3 on both.
  - The result says that the 2021 mix is an estimate carried back from 2022, not a count.
  - The limits stay as they are.
- [ ] **The tolerance for gaps left by disclosure control.** NRS changed cells in the 2022 tables, so they do not add up exactly. The largest gap found between the groups and everyone, in any council, sex and age band, is 19 people. NRS states no limit. To be written here: the tolerance, that 2001 and 2011 are allowed none, and what happens if a rebuilt file goes over it (the build stops; the tolerance is not raised).
- [ ] **Boundary changes.** Fife, Perth and Kinross, Glasgow City and North Lanarkshire had small changes in 2018 and 2019, and the number of people moved is not known. To be accepted as they are, with the result saying so, or settled another way.
- [ ] **The horizon rule.** `UK_HORIZON_RULE.md` adopted, changed or turned down, before any Scottish result is seen. Its status line has to say which.
- [ ] **What the pass is compared with.** The independent check of Northern Ireland found that a model with nothing fitted passed the same two tests. Decide whether the same unfitted model is printed beside Scotland's result. If it is, say now that it is a comparison and not a test, because the approved tests do not change.
- [ ] **The code for the comparison.** The runner refuses `--movement` and `--births` with `--back-test` today. Before the run, it must allow exactly GM for Scotland's back-test as a second, labelled output that cannot touch the scored record, with a test showing the scored run is the same with and without it. To be written here: the commit that does it.
- [ ] **The independent rebuild.** A second reader rebuilds the result from the input files with separate code before anyone relies on it, as was done for Northern Ireland. To be written here: who does it, that they do not use the runner's code, what counts as a match, and that a mismatch puts the result on hold and does not allow a second scored run.
- [ ] **The words for each result.** What will be said on a pass, on a pass of tests 1 to 3 with a fail on test 4, and on a fail. Include that Scotland gets no stated level for its ranges, and that each group's miss in people is given beside its miss in points.
- [ ] **The state of the code.** The commit the run will be made from, with nothing uncommitted, the full test suite passing on it, and `--nation scotland --check` reporting no problem.
- [ ] **The go-ahead.** Marking this list complete opens the lock. It is not an instruction to run. The go-ahead is given separately and recorded here with its date.

## What has been seen already

To be kept up to date, so that nobody can say later that a choice was blind when it was not. The census counts for 2001, 2011 and 2022 have been read, in full, by the sessions that built the bases. They show how each group changed, and so how far a guess of no change would miss. They do not show what the model projects. No projected Scottish share, council or national, has been worked out.

## The input files

Written by `scripts/model/build_scotland_base.mjs` and `scripts/model/build_scotland_estimates_2001.mjs` into `data/model/nations/scotland/`, which git ignores. Each sha256 is filled in once the group list and the tolerance are settled and the files have been built for the last time. If a file changes after that, the change and its reason are written here first.

| File | From | sha256 |
|---|---|---|
| `backtest/groups.json` | the merged group list | not fixed yet |
| `backtest/census_2001.json` | S235, 2001 Census | not fixed yet |
| `backtest/census_2011.json` | DC2101SC and DC1117SC, 2011 Census | not fixed yet |
| `backtest/census_2022.json` | UV201a and UV102a, 2022 Census | not fixed yet |
| `backtest/estimates_2001.json` | NRS mid-2001 estimates, as republished by Public Health Scotland | not fixed yet |

The mid-2011 and mid-2021 estimates are in `src/data/live/age-pyramids-uk.json`, whose sha256 the run records.
