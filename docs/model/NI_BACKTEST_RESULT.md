# Northern Ireland as one area: the result of the scored run

**Result: pass.** Every group passed both tests. This is the one scored run that `NI_NATIONAL_PROPOSAL.md` allows. Tom approved the test, then gave the go-ahead for the run, both on 31 December 2026. It is not to be made again. The run file records the sha256 of the proposal as it stood at the run, which is the copy at commit `c3acd42`. One sentence of the proposal was corrected afterwards (see the corrections below), so the current file has a different sha256.

Ratios fitted on the 2001 and 2011 censuses, one step to 2021, held to the actual 2021 population by age and sex. That makes it a best case. Shares are per cent of the population, and misses are in points of share.

| Group | Projected 2021 | Census 2021 | Miss | Limit (test 1) | Miss if nothing had changed (test 2) | Half-width of the range | Range |
|---|---|---|---|---|---|---|---|
| White | 97.28 | 96.69 | +0.59 | 1.35 | 1.59 | 0.67 | inside |
| Asian | 1.66 | 1.61 | +0.05 | 0.88 | 0.55 | 0.44 | inside |
| Black | 0.31 | 0.58 | -0.27 | 0.62 | 0.38 | 0.23 | **outside** |
| Mixed | 0.58 | 0.76 | -0.18 | 1.04 | 0.43 | 0.36 | inside |
| Other | 0.17 | 0.36 | -0.19 | 0.82 | 0.23 | 0.41 | inside |

The same run with no hold to the 2021 population also passes. Before rounding, no miss moves by more than 0.02: White moves by 0.019 and Asian by 0.014.

Source: NISRA, Census 2021, table DT-0035; 2011 Census, table CT0156NI; 2001 Census, table S303. The projected figures are the model's.

## What the pass does not show

**It missed about half of the Black and Other groups.** The limits are in points of share, and these groups are small, so a large miss in people is a small miss in points.

| Group | Projected 2021, people | 2021 in the model's input, people | Miss in people |
|---|---|---|---|
| White | 1,851,500 | 1,840,158 | under 1 per cent too many |
| Asian | 31,600 | 30,679 | 3 per cent too many |
| Black | 5,800 | 11,026 | 47 per cent too few |
| Mixed | 11,000 | 14,386 | 24 per cent too few |
| Other | 3,300 | 6,919 | 52 per cent too few |

Projected people are worked out from the unrounded share, to the nearest 100.

The 2021 people are the model's input, which is table DT-0035 scaled to table C21002LGD, and not NISRA's printed counts. DT-0035 itself adds up to 1,903,189, with White and Irish Traveller 1,840,179 (NISRA, Census 2021, table DT-0035). No group's share moves at two decimal places.

* **The Other group only just beat no change:** a miss of 0.19 against 0.23.
* **Few people in 2001.** A ratio was set to 1.0, so that an age group neither grew nor shrank, where 2001 held five people or fewer in the cell: 240 of 324 cells for Black, 287 of 648 for Asian, 67 of 162 for Other, 35 of 162 for Mixed and 37 of 324 for White. A forecast from 2011 and 2021 starts from larger groups, but this run does not test how much that helps.
* **One area and one decade.** One pass cannot say how often the model would be right.

## What it allows

* One figure for each of the five groups for Northern Ireland, and its part in a UK total.
* **No range for any group.** The proposal allows one only if all five shares fell inside theirs, and Black fell outside. The page has to say that none has been tested.
* No district figures.
* Words: "tested on one area over one decade". Any page giving the Black or Other figure should say that the test missed about half of the group.

It does not decide whether anything is published. That is the owner's decision.

## Corrections, 31 December 2026

**The result is unchanged: pass.** An independent check rebuilt every share, miss, limit and half-width from the inputs with separate code, and they matched. It found these errors in this note and in `NI_NATIONAL_PROPOSAL.md`, now corrected in place:

1. The projected people had been worked out from shares rounded to two decimal places. From unrounded shares they are White 1,851,493, Asian 31,618, Black 5,807, Mixed 10,960 and Other 3,287. Black is 47 per cent too few (not 46), Mixed 24 (not 23) and Other 52 (not 53).
2. With no hold to the 2021 population, misses move by up to 0.019, not "no more than 0.01". The earlier figure held only between rounded misses.
3. The 2021 people, such as White 1,840,158, are scaled model inputs and were headed as census counts.
4. In the proposal, the councils run alone as one area fail test 2 most often in Other (20 of the 100) and Black (17), not Asian or Mixed, which lead in the published back-test (23 and 19).

The independent check's record is at `~/wt/_evidence_2026-12-31-ni-verify/` (`NOTES.md`, `output.txt`), kept outside this repository. It also found that a model with nothing fitted passes the same two tests, so the pass is weak evidence.

## The record

`ni-back-test-2026-12-31.json` is the run file with the folder taken off each input path and nothing else changed. The run was made from commit `c3acd42` with no uncommitted changes. The original is at `data/model/nations/northern-ireland/run/back-test.json`, which git ignores, with sha256 `a3bd94f3ef78816204be0495726aba5ac7473658996a59af6a821ec49531e7e0`.
