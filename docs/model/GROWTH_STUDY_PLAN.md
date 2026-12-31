# Does the model's growth run away? The plan for a test of other growth rules

**Status: research, not approved.** Written and committed on 31 December 2026, before any variant below had been coded or scored in the engine. Nothing here changes a published figure. Every figure this study makes is a working figure, not for publication.

## The question

The published model (v8.1) has two parts that can compound:

1. **Cohorts move by ratios.** A cohort that grew by 30 per cent from 2011 to 2021 is made to grow by 30 per cent in every later decade.
2. **Mixed births are tied to Mixed women.** Mixed children are worked out per Mixed woman aged 15 to 44. Many Mixed children have mothers of other groups.

The study asks whether another rule for either part does better in the real engine, with its age detail and its population totals.

## What was known before this plan

This is not a blind test, and a reader should know why.

* A first look at group totals for 2001, 2011 and 2021 (manager session, 31 December 2026) had already seen the 2021 answer. It found that repeating the gain in people came closer than repeating the ratio for Asian, Black and Mixed, and not for White Other.
* PR 217 had already scored ratios, differences and blends on the same decade. It found no gain on the White British share beyond noise, and a gain on the average of six groups (`scripts/model/score_ratio_blend.mjs`).
* The published settings, shrinkage of 25 and a ceiling of 1.65, were themselves chosen on this back-test (`scripts/model/run_hp_single_year.mjs`). **So the published model has a home advantage in it.**
* The first look had no ceiling. The engine has one, and it already cuts growth in the first step. The gap found on totals should not be expected to appear in full.

## The variants

| Name | Cohorts | Mixed births |
|---|---|---|
| **RO** | ratios, as published | own women, as published |
| **GO** | gains | own women |
| **RM** | ratios | shared rate |
| **GM** | gains | shared rate |
| **XM** | gains, but White Other keeps ratios | shared rate |
| **HM** | ratios, with growth halved each decade | shared rate |

RO, GO, RM and GM are the two by two. XM and HM are the two extra variants allowed, fixed here:

* **XM**, because White Other was the exception on totals. That exception was seen in the decade being scored, so a win for XM over GM is weaker evidence than a win for GM.
* **HM**, because growth slowed in every group from the first decade to the second (`UK_HORIZON_RULE.md`, "Fast growth in one decade says little about the next"). It is the slowest of the rules, so it shows the other end of the range.

No other variant is added after this commit. PR 217's `hauer` and `ccd` runs are printed beside the results for reference. They cannot be recommended.

### Gains (G)

A **cell** is one council, detailed group, sex and single year of age. In a cell, W is the cohort at the earlier census, N is the same cohort ten years older at the later census, and r is the published ratio after shrinkage, floor and ceiling.

1. **Applied by cell, not by group.** Old age and students shrink in a group that is growing.
2. **Which cells grew.** A cell grew if r is above 1. Using the shrunk ratio means that a thin cell is judged mainly by its group, age and sex across the nation, not by a handful of people.
3. **A cell that grew:** next cohort = this cohort + (N - W), not below nought. N - W is the count as it stands, with no shrinkage and no ceiling. Shrinkage would drop everyone who arrived in a cell that was empty before. A ceiling guards against compounding, and a gain does not compound. In a thin cell N - W can be negative although r is above 1. It is still used, so that chance ups and downs cancel across cells. Keeping only the ups would push every small group upwards.
4. **A cell that shrank or stood still:** next cohort = this cohort x r, as published.
5. **The Brexit damp** (White Other, ages 10 to 34, 15 per cent off growth) takes 15 per cent off a positive gain. In a cell on ratios it works as published. It is not in the back-test, in any variant, as today.
6. **The School Census step** multiplies the ratios of ages 0 to 5 by a factor close to 1. For a cell on gains the projected cohort is multiplied by the same factor, before any clamp.
7. **The same gain is added in each of the four decades.** Capping to the population totals comes afterwards and is unchanged.
8. **Ages 90 and over** gain survivors at 0.3, unchanged.

How this differs from PR 217: `ccd` uses the difference in every cell, so it takes a fixed number of deaths off a cohort of any size. `hauer` chooses by group and council, so a growing group has differences at every age, deaths included. Both use the raw difference (N - W), as here. Both exist only in the back-test, not in the forward model.

### Mixed births (M)

* **Rate.** In each council and each of the four detailed Mixed groups: children aged 0 to 9 of that group, for every woman aged 15 to 44 who is Asian, Black, Mixed or Other. White women are not counted, though many are mothers of Mixed children. That is a known gap.
* **Small councils.** The rate is pooled with the nation's as (children + 100 x national rate) / (women + 100). A council with 100 such women is half its own rate and half the nation's. With 2,000 it is 95 per cent its own. The 100 is a judgement and will not be tuned.
* **Use.** The rate is applied to the projected women of the same decade, before the cap, spread evenly over ages 0 to 9 and split by sex as published.
* **Other groups are unchanged.**

### Growth halved (H)

A ratio above 1 becomes 1 + (r - 1) x 0.5 in the first projected decade, x 0.25 in the second, x 0.125 in the third and x 0.0625 in the fourth. Ratios at or below 1 are unchanged. The damp and the School Census step come first. The first decade is halved so that the back-test can judge the rule at all. The later halvings cannot be tested.

## The back-test

`scripts/model/validate_out_of_sample.mjs`: fit 2001 to 2011, one step to 2021, 318 councils, scored on Census 2021. Two runs for each variant:

* **Capped** by age and sex to the actual 2021 population, as the published ranges use. **This is the run that decides.**
* **Uncapped**, reported beside it.

Reported for each of the six groups, for all 318 councils, the 285 outside London and the 33 in London:

* **Share error in points:** average miss (mean absolute error) and average lean (bias).
* **Error in people, per cent of the group:** lean (median) and typical miss (median of the absolute errors), over councils with 1,000 or more of the group in 2011. That year is known before the step, so the outcome does not choose the councils. Also the group's total over all councils in the scope, projected against counted.
* **Mixed children aged 0 to 9** on their own, in people: the same measures over councils with 500 or more in 2011, and the total.
* **Paired bootstrap** over councils, 2,000 draws, seed 1: the change in average miss against RO with its 95 per cent interval, for every group and for the average of six.
* **Leave one region out:** the variant with the lowest average miss on nine regions is scored on the tenth, for every group and for the average of six.

### What counts

For one group in one scope, against RO, on average miss in points:

* **Better:** the 95 per cent interval lies wholly below nought **and** the miss falls by at least 5 per cent of RO's.
* **Worse:** the interval lies wholly above nought **and** the miss rises by at least 5 per cent of RO's.
* **No different:** anything else.

The 5 per cent stops a tiny change that happens to be consistent from being called a gain. Many comparisons are made (five variants, six groups), so one "better" alone proves little. The bootstrap treats councils as independent, which they are not, so its intervals are too narrow. The region test is there for that reason.

### What would lead to a recommendation

A variant is **recommended for the next model version** only if, on the capped run:

1. it is worse in no group, over all 318 councils and over the 285 outside London;
2. it is better in at least two of the five groups other than White British, over all 318;
3. its typical miss on Mixed children is no larger than RO's;
4. leave one region out picks it, or a variant with the same rule for cohorts, on the average of six in at least six of ten regions; and
5. the two-decade totals test below does not contradict its rule for cohorts.

If more than one passes, the one with the lowest average miss over six groups is taken, and where two are within 0.01 points the one that changes less.

If none passes all five, the recommendation is **none**, and the note says which part failed. A rule may still be worth more work, but that is said as a judgement and not as a result. A worse result in London is always reported. It does not block by itself, because London has 33 councils and its ranges state no level.

## One decade cannot test a horizon

The back-test makes one step. The case against ratios is about the second, third and fourth steps, so **no result here shows that any variant is right for 2041 or later.** No earlier census with these groups is held (1991 did not split White British, White Other or Mixed).

What stands in for it is weaker:

* **The totals test over two decades.** Each group's count in 2021 is predicted from its 2001 and 2011 counts, by repeating the ratio or repeating the gain. It shows whether growth in the second decade was more like the same ratio or the same number. That is the question a second step turns on. It will be redone from the census files with separate code (`scripts/model/growth_totals_check.mjs`), not the first look's, and any difference from the first look's figures is reported.
* **The births rate over three censuses**, by the same code: Mixed children for every Mixed woman and for every woman of the Asian, Black, Mixed and Other groups, in 2001, 2011 and 2021.

Both use the decade that the back-test scores, so they are not independent of it.

## The forecasts, for review only

Every variant is run to 2061 for England and Wales with the v8.1 inputs and totals, into `data/model/growth-study/` (git-ignored). Against the live file:

* each group's national share in 2031, 2041, 2051 and 2061;
* the move in each council's share: median size, largest, and councils moving by a point or more;
* council-years withheld by today's rule and by the proposed horizon rule, whose limits stay frozen at v8.1;
* the ranges: how many councils' new central figures fall outside the published 2031 and 2041 ranges, and how the width would change if it were rebuilt from the variant's own back-test errors.

Northern Ireland's review forecast is run under each variant and its shares and multiples of 2021 are given. **Its scored back-test is not run again.** One scored run was allowed and it has been made.

**Nothing is run for Scotland, and no projected Scottish figure is read.** The runner refuses a variant for Scotland.

## Safety

* Each variant is behind a flag. With no flag the model gives the same output as before. This is proved by rerunning `npm run model:v81` and comparing every output file with a run made before the change, leaving out build times and the hashes that contain them, and by `tests/hp-regression.test.mjs`.
* A variant can write raw output only, never the site's format, and nothing under `src/`.
* No limit, range, live file or published note changes.
