# Scotland's back-test: the words for each result

**Status: words fixed, no result.** Written on 31 December 2026, before any run, by the manager session's decision on the owner's delegation. No figure is given here. `{{...}}` marks a slot, filled only from the run's own files.

How to use it: copy the text for the result that came out into `SCOTLAND_BACKTEST_RESULT.md`, then the whole of "Said whatever the result", and fill the slots. Delete nothing and soften nothing. A sentence may be added. If the independent rebuild does not match, use "On hold" instead of any result.

## If it passes

**Result: pass.** Every group passed tests 1 to 4. This is the one scored run Scotland gets. It was made on {{date}} from commit {{commit}} and is not to be made again.

What it allows: council and national figures for Scotland, with ranges for 2031 and 2041. **No level is given for Scotland's ranges.** They are not "80 per cent" ranges, because a rate read from so few councils depends on which councils they are.

A pass means that on one decade the model stayed within limits made from how it did in England and Wales outside London. It does not mean that the figures for any one council are right, and it says nothing about any year after the first step. It does not publish anything: that is the owner's decision.

## If it passes tests 1 to 3 and fails test 4

**Result: tests 1 to 3 passed, test 4 failed.** The size of the misses, the lean and the comparison with no change were within the limits in every group. The ranges were not: in {{groups that failed test 4}}, too few councils fell inside. This is the one scored run Scotland gets. It was made on {{date}} from commit {{commit}} and is not to be made again.

What it allows: the ranges made in England and Wales are not used for Scotland. They may be rebuilt on Scotland's own councils, as London's were on its boroughs. That needs its own proposal, and no Scottish range is shown until it is settled. **No level is given for Scotland's ranges, rebuilt or not.**

The model's central figures stayed within limits made from England and Wales outside London, but its ranges left out too many councils to be trusted here. Nothing is published by this result: that is the owner's decision.

## If it fails

**Result: fail.** {{groups and the tests each failed}}. One failing group stops the nation, because the shares add to a hundred and a miss in one group is a miss in the others. This is the one scored run Scotland gets. It was made on {{date}} from commit {{commit}} and is not to be made again, with other settings, other groups or other limits.

What it allows: no council figures for Scotland, and so no ranges. **No level is given for any Scottish range, because none is shown.** A national figure on its own, or a UK figure that rests on Scotland, would need its own proposal.

The model does not work well enough on Scotland's own past to be used for its future. The site says so and shows the census counts.

## On hold

**Result: on hold.** The scored run was made on {{date}} from commit {{commit}}. An independent rebuild with separate code did not match it: {{what differed}}. Nothing is concluded until the cause is found. The run is not made a second time. If the fault is in the runner, the owner is told and decides what the run is worth.

## Said whatever the result

### The scores

Ratios fitted on the 2001 and 2011 censuses, one step to 2021, held to the actual 2021 population by age and sex. That makes it a best case. Misses are in points of a council's population, and beside them in people.

| Group | Version of the 2021 mix | Average miss, points | Limit | Average lean, points | Limit | No change, points | Net miss, people | Net miss, per cent of the group | Councils' misses added up, people | Councils inside the range | Tests |
|---|---|---|---|---|---|---|---|---|---|---|---|
| {{group}} | {{corrected (scored) or plain (not scored)}} | {{miss}} | {{limit}} | {{lean}} | {{limit}} | {{no change}} | {{people}} | {{per cent}} | {{people}} | {{count}} | {{tests}} |

The result is taken from the corrected mix only, as settled before the run. The plain mix is shown beside it and does not change the result. On the plain mix: {{which groups were not within a limit, and which limit, or that every group was within all of them}}.

A small miss in points can be a large miss in people where a group is small. The largest here is {{group}}: {{points}} points, which is {{people}} people, or {{per cent}} per cent of the group. **Any page that gives a figure for that group says so.**

The same run with no hold to the 2021 population: {{uncapped result, with every group that changed}}.

Cells set to no change because few people were there in 2001: {{cells by group}}.

### The two comparisons

These are comparisons and not tests. They do not change the result above, whatever they show. GM does decide one other thing, fixed before the run in `UK_HORIZON_DESIGN.md`: whether a second figure is shown beside the published one in any nation.

| Model | Average miss over six groups | Groups with a smaller miss than the published rule | Groups with a larger miss | Within every limit |
|---|---|---|---|---|
| Published rule (the scored run) | {{miss}} | | | {{yes or no}} |
| GM: gains in people for cohorts that grew, Mixed births shared across Asian, Black, Mixed and Other women | {{miss}} | {{groups}} | {{groups}} | {{yes or no}} |
| Nothing fitted: every ratio one, births and the cap kept | {{miss}} | {{groups}} | {{groups}} | {{yes or no}} |

**Nothing fitted.** {{If it is within every limit: "A model that learns nothing from the past would also have been within every limit, so being within them is weak evidence for the model." If not: "A model that learns nothing from the past would not have been within every limit: it fell outside in" and the groups.}}

**The second figure.** GM was {{within every limit of tests 1 to 3 in every group, or not within them in these groups}} on the corrected mix. {{"So the second figure stays, as the design says." or "So the second figure is dropped in every nation, as the design says."}}

**The next model version.** By the rule fixed before the run: average miss over six groups {{lower or not}}; worse in {{groups, or none}}; Mixed children aged 0 to 9 {{closer or not}}, at {{GM total}} and {{published total}} against {{counted total}}. {{"GM is recommended as the next model version for the whole UK." or "The published rule stays."}} The decision is the owner's.

### What to know before relying on it

* **The 2021 mix is an estimate, not a count.** Scotland's census was in 2022. The mix scored against was carried back to mid-2021, partly from the 2011 census, in two ways. The model was scored on the corrected mix only. That was chosen before the run, because the plain mix holds a longer stretch of change than the ratios were fitted on.
* **Mixed.** The number of people recorded as Mixed went from {{Mixed, 2011 census}} in 2011 to {{Mixed, 2022 census}} in 2022. This was known from the counts before the run. A ratio cannot tell growth from a change in how people answered.
* **Other Asian and Other.** In 2001 the form's category was "Other South Asian". Part of the 2001 to 2011 change in Other Asian and in Other may be a change of category and not of people.
* **Boundaries.** Fife, Perth and Kinross, Glasgow City and North Lanarkshire had small boundary changes in 2018 and 2019. They were left as they are. How many people moved is not known.
* **Ages are fitted.** NRS publishes these groups in age bands. Every figure for a group at a single year of age is modelled.
* **Disclosure control.** NRS changed cells in the 2022 tables to protect people, so they do not add up exactly.
* **A smaller pool.** Thin groups are steadied by a ratio pooled over every council in the run. That was 32 councils here and 318 in the published test for England and Wales. In a rehearsal on 300 random sets of 32 English and Welsh councils, 224 passed all four tests with a pool of their own and 251 with the pool of 318. So the test is a little harder here than the one the limits were made from.
* **One decade.** The test makes one step. It says nothing about the second, third or fourth.

### The check and the record

{{Who rebuilt it, with what code, and that every scored share matched at two decimal places and every test gave the same answer.}}

Sources: National Records of Scotland, 2001 Census, table S235; 2011 Census, tables DC2101SC and DC1117SC; Scotland's Census 2022, tables UV201a and UV102a; NRS mid-year population estimates. The projected figures are the model's. Run files and their sha256: {{files}}.
