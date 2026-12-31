# The nation run and the back-test scorer

Written on 31 December 2026. It covers how Scotland and Northern Ireland are run, how `UK_BACKTEST_CRITERIA.md` is applied, and what was proved on England and Wales. No limit in that note was changed. No back-test of Scotland or Northern Ireland had been run or scored when it was written. Northern Ireland's one scored run was made later that day and passed: `NI_BACKTEST_RESULT.md`. Scotland has none.

## Commands

```
node scripts/model/run_v81.mjs --nation northern-ireland --check
node scripts/model/run_v81.mjs --nation northern-ireland
node scripts/model/run_v81.mjs --nation northern-ireland --back-test
```

The first checks the input files (`UK_NATION_INPUT_CONTRACT.md`) and writes nothing. The second makes a forecast. The third makes the one scored run. It refuses while the criteria note is marked as proposed, and it refuses to replace a scored run that is there already. Every output records the sha256 of every input. Without `--nation` the runner is the v8.1 run as before.

**Scotland's scored run is locked** until `SCOTLAND_PRE_RUN_CHECKLIST.md` is marked as complete, with every item ticked and the sha256 of every input. The lock is checked before any file is read. `--comparisons` adds the two labelled comparisons, GM and a model with nothing fitted, in files of their own: see that note.

`--horizon-check` reads a forecast that has been made and prints which years the rule proposed in `UK_HORIZON_RULE.md` would withhold. It writes nothing and changes nothing.

**Northern Ireland is run as one area** (`unit` in `scripts/model/lib/nation-config.mjs`), so its forecast has no districts, and its back-test is the one in `NI_NATIONAL_PROPOSAL.md`, scored by `scripts/model/lib/one-area-score.mjs`. That run is locked unless the proposal is marked as approved, which it has been since 31 December 2026. It only takes the input files the proposal lists. The rest of this note is about nations scored on their councils.

**A forecast gives figures with the floor applied** (1,000 people at the latest census, `scripts/model/lib/figure-floor.mjs`). The model's own groups are in the same file under `workings`, for adding up only.

## What the scorer does

* `scripts/model/lib/backtest-score.mjs` holds a copy of the limits. A test fails if they differ from the note.
* Each group is printed with its four results and the number of pooled cells that took the ratio of 1.0.
* Averages are compared with the printed limits before any rounding. A figure equal to its limit passes tests 1, 2 and 4. Test 3 needs a smaller miss than no change, so a level result fails.
* For each group it prints how many councils would have a figure under the floor of 1,000 people, and the miss, lean and no-change miss in those alone. It does the same for the "all other groups" line. These are not tests: every council is scored, because the limits were made from every council.
* Under the three tests it prints each group's miss in people and as a per cent of the group (added 31 December 2026, after Northern Ireland was scored). For councils it gives two: the net miss, as it would be in the nation's figure, and the councils' misses added up whichever way they go. Both hold the projected shares to the population counted, so an uncapped run's miss in the total is not mixed in. It is for reading only: no test, limit or pass mark uses it. It works from the shares it is given. A new run gives it unrounded shares. The Northern Ireland run file keeps them to two decimals, so applied to that file it can differ by a point from `NI_BACKTEST_RESULT.md`, whose people are from unrounded shares (corrected 31 December 2026).
* The uncapped run is printed beside the capped one and is not the scored result. For a nation scored on its councils it says "within" or "not within" the limit, never pass or fail.
* Scotland is scored against two versions of its 2021 mix (`UK_CENSUS_INTERVAL.md`). The corrected one decides every test. The plain one is printed beside it, marked "not scored", and changes nothing.
* If 2001 is held for the whole nation only, rule 5 is not met. The result is "not tested", whatever the figures are.

## White as a whole, for test 4

The criteria note says White as a whole needs a `q` before the run. It is **q 0.2154, offset 2.15**, from the same 285 councils by the same rule (`calibrateConformal()` in `scripts/model/lib/error-bands.mjs`, level 0.8, rank 229 of 285). The input was the v8.1 back-test with its 2001 and 2011 shares, `data/model/v81/raw/out-of-sample.json`, sha256 `52cf911327af1c66f2f8aecf0ab6c18143c63c3b942f1bcc196a58f655f91893`, which is the file the published back-test names as its source. The same code gives the published `q` and offset for the other six groups. With one region left out at a time the range holds in 81.1 per cent of councils, inside the 78.9 to 81.8 of the six.

## Proof on England and Wales

The 2001 and 2011 census tables were read separately, put in the contract's shape and run through the nation path. The errors equal the published back-test exactly, in every group and all 318 councils.

Random sets of councils, scored in six groups, 1,000 sets each:

| Sets | Pass tests 1 to 3 | Pass test 4 | Pass all four |
|---|---|---|---|
| 32 councils outside London | 89.9% | 83.1% | 77.1% |
| 11 councils outside London | 78.2% | 77.1% | 60.5% |
| 32, or 11, London boroughs | 0.0% | not run | 0.0% |

The first column agrees with the note (89.6 and 77.2). The 22 Welsh councils pass tests 1 to 3 against limits made for 22.

**The last column is new and matters for the decision.** The note says a nation as good as England and Wales would fail about 1 time in 10 with 32 councils and 1 in 5 with 11. That is for tests 1 to 3. With test 4 as well it is about 1 in 4 and 2 in 5. Test 4 fails that often because every group has to pass it, and the note's 4 and 5 in 100 are for one group. A nation that passes tests 1 to 3 and fails test 4 is not turned away in the same way (see "What each result allows").

## Two things in the v8.1 forecast that the back-test does not have

Both were found by comparing the two on England and Wales. Both are left as they are there, so the published output does not move, and neither applies to another nation.

1. **Whole people.** The forecast rounds every group, sex and age cell to a whole number at every step. The back-test does not. Run with both of these differences, the back-test moves by more than 0.1 points in 30 of 318 councils and by up to 1.06 points in one, the Isles of Scilly. The middle council moves by 0.02.
2. **A birth ratio of 0 is read as missing.** A group with more than five women and no children gets a ratio of 0.03 and so gains children. In the back-test this alone changes a figure in 11 councils, by 0.02 points at most.

## Not done

* The 0.0 per cent for London and all four tests follows from tests 1 to 3.
* The councils used to check test 4 are the ones its ranges were made from, so the true rate for another nation is likely to be lower.
* Northern Ireland's 2001 table is on 26 older districts, so rule 5 cannot be met as written. It stays as written, and there are no district projections.
