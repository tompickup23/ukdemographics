# How far ahead a figure may be shown: one rule for every nation

**Superseded as a recommendation on 31 December 2026 by `UK_HORIZON_DESIGN.md`,** which Tom adopted on 31 December 2026. This first rule was not adopted. This note is kept for its evidence and as the record of the first proposal.

**Status: proposed, not approved.** Written on 31 December 2026, before any back-test or forecast of Scotland had been run. Nothing in the site or the runner uses it. `--horizon-check` prints what it would withhold and changes nothing.

**It was written after Northern Ireland's forecast had been seen** (`NI_FORECAST_REVIEW.md`), and because of it. So for Northern Ireland it is not a blind rule. For Scotland it is, if it is settled before Scotland is run.

## The rule proposed

1. **2031 is judged by the back-test** and by the rule the site has today. It is the only step any test covers.
2. **From 2041, a year is withheld for an area when any group's share is a larger multiple of its 2021 share than the limit below.** All groups go for that year, and every later year goes too.
3. **The rule the site has today stays**: a year is also withheld when a group reaches 25 per cent and three times its 2021 share (`src/lib/projection-plausibility.ts`).

| Group | 2041 | 2051 | 2061 |
|---|---|---|---|
| White Other | 2.03 | 3.16 | 5.12 |
| Asian | 1.96 | 2.56 | 2.82 |
| Black | 2.52 | 3.76 | 5.31 |
| Mixed | 2.50 | 4.22 | 7.32 |
| Other | 3.69 | 6.62 | 10.92 |

Each limit is the largest multiple among the 318 councils of England and Wales that the site shows, rounded up to two decimals. In words: **no nation may show growth beyond anything the site already shows.**

Details that fix the numbers:

- Shares are used to two decimals, as published. The share in 2021 is the model's base.
- Only groups with 1,000 or more people at the 2021 Census set a limit or are held to one. A smaller group has no figure in Scotland or Northern Ireland.
- A council and year the site withholds today does not set a limit.
- White British, and White as a whole, are not tested. They fall almost everywhere, and they fall because the others rise.
- The rule is applied to each council, and to the nation on its own shares.
- The limits are frozen at model v8.1. A later run is held to them and does not move them.

`scripts/model/lib/horizon-rule.mjs` holds the numbers. `tests/horizon-rule.test.mjs` works them out again from `src/data/live/ethnic-projections.json`.

## What the evidence supports

**One step.** Every back-test here fits one decade and projects the next: ten years in England, Wales and Northern Ireland. Scotland's has the same step, but the 2021 mix it is scored on is carried back from a census eleven years after 2011 (`UK_CENSUS_INTERVAL.md`). None tests a second step, and none can: 1991 is not held. The figures for 2041, 2051 and 2061 repeat the tested step two, three and four times.

**The published literature gives no longer test, and warns about this case.** Only papers whose full text was open are cited, and only for what was read in them.

- Hauer (2019) names the two weaknesses that meet here. Fast growth over a short period, compounded, gives "impossibly explosive growth" in a long projection. In a small cell, a change of a few people gives a very large ratio.
- His test ran 15 years, for US counties by age, sex and three race groups. Projected with ratios alone, the total for the whole United States was 1.5 per cent too high after 5 years, 3.9 per cent after 10 and 13.0 per cent after 15 (Table 2). With differences in place of ratios it was 0.9, 1.7 and 3.2. He still projects to 2100, but he uses differences where a group is growing and holds the results to outside totals.
- Swanson, Schlottmann and Schmidt (2010) list the usual cures: hold the results to other projections, and set ceilings and floors on change. They say informed judgement is critical where change has been rapid. They left race out of a projection to 2020 because the numbers were too small.
- Baker, Swanson and Tayman (2021) tested one ten-year step in 65,221 US census tracts. The method leaned high, and extreme values drove the averages.
- Tayman and Swanson (2025) also tested ten years. They ask for more research on horizons over ten years, and on race.

So a ceiling on growth is ordinary practice. No source read gives a number of years after which a projection by ethnic group stops being usable, and this note does not claim one.

**Fast growth in one decade says little about the next.** From 2001 to 2011, and again from 2011 to 2021, in councils outside London with 1,000 or more people in the group in 2011:

| Group | Councils | Average growth in share, first decade | Second decade | How far a council's first decade predicts its second (0 none, 1 fully) |
|---|---|---|---|---|
| White Other | 282 | 1.46 times | 1.44 times | 0.16 |
| Asian | 240 | 1.93 times | 1.33 times | 0.01 |
| Black | 119 | 2.40 times | 1.55 times | 0.15 |
| Mixed | 220 | 1.79 times | 1.47 times | -0.10 |
| Other | 65 | 2.90 times | 2.23 times | -0.14 |

Averages are geometric. The last column is the slope of the second decade's growth on the first, both in logs. Source: the back-test's own rows (`data/model/v81/raw/out-of-sample.json`, not in git; ONS Census 2001, 2011 and 2021). Growth slowed in every group. The model assumes it does not.

**The one Northern Ireland pass is weak evidence even for 2031.** An independent rebuild on 31 December 2026 matched the recorded result, and also found that a model with nothing fitted passes the same two tests.

## What the site shows today

Each council's share as a multiple of its 2021 share, groups of 1,000 or more people, years shown.

| Group | Year | Councils | Middle | 99th in 100 | Highest | Where | Northern Ireland |
|---|---|---|---|---|---|---|---|
| White Other | 2031 | 317 | 1.20 | 1.45 | 1.48 | Stoke-on-Trent | none |
| White Other | 2041 | 317 | 1.39 | 2.00 | 2.02 | North East Lincolnshire | none |
| White Other | 2051 | 313 | 1.57 | 2.62 | 3.16 | Torfaen | none |
| White Other | 2061 | 303 | 1.78 | 3.24 | 5.12 | Torfaen | none |
| Asian | 2031 | 297 | 1.17 | 1.39 | 1.44 | Swindon | 1.30 |
| Asian | 2041 | 297 | 1.36 | 1.85 | 1.95 | Swindon | 1.66 |
| Asian | 2051 | 293 | 1.53 | 2.33 | 2.56 | Swindon | 2.02 |
| Asian | 2061 | 283 | 1.69 | 2.80 | 2.82 | Solihull | 2.28 |
| Black | 2031 | 199 | 1.25 | 1.62 | 1.64 | Rochdale | **1.76** |
| Black | 2041 | 199 | 1.54 | 2.49 | 2.52 | Rochdale | **2.97** |
| Black | 2051 | 195 | 1.88 | 3.68 | 3.75 | Oldham | **4.81** |
| Black | 2061 | 185 | 2.17 | 5.12 | 5.31 | Oldham | **7.28** |
| Mixed | 2031 | 299 | 1.38 | 1.56 | 1.59 | Gateshead | **2.09** |
| Mixed | 2041 | 299 | 1.93 | 2.45 | 2.49 | Caerphilly | **4.34** |
| Mixed | 2051 | 295 | 2.68 | 4.00 | 4.21 | Caerphilly | **8.84** |
| Mixed | 2061 | 285 | 3.69 | 6.30 | 7.32 | Rhondda Cynon Taf | **16.42** |
| Other | 2031 | 188 | 1.61 | 1.84 | 1.96 | Gateshead | 1.78 |
| Other | 2041 | 188 | 2.49 | 3.33 | 3.68 | Gateshead | 3.06 |
| Other | 2051 | 184 | 3.74 | 5.91 | 6.62 | Gateshead | 4.94 |
| Other | 2061 | 174 | 5.33 | 10.25 | 10.91 | Gateshead | 7.50 |

Bold is above every council. Northern Ireland's multiples here come from shares to two decimals, so a few differ slightly from `NI_FORECAST_REVIEW.md`. The highest is the same council, and the same figure, in the 285 councils outside London as in all 318.

Northern Ireland's small starting share is not the reason. In the 21 councils where the Mixed group was 1 per cent or less in 2021 (and 500 people or more), the highest at 2041 is also 2.49.

**Where today's rule bites.** It withholds 4 councils at 2051 (Barnet, Enfield, Hackney and Haringey) and 14 at 2061. Twelve of the 14 are in London. It needs a group to reach 25 per cent, so it cannot see a small group growing sixteenfold: Northern Ireland's Mixed group reaches 12.5 per cent.

## The candidates

| Rule | England and Wales, beyond today | Northern Ireland |
|---|---|---|
| **(a) Share multiple above the highest shown, from 2041** (proposed) | none | 2031 shown, 2041 on withheld |
| (a) The same, from 2031 | none | nothing shown |
| (a) Above the 99th in 100, from 2041 | 34 council-years in 14 councils | 2031 shown, 2041 on withheld |
| (a) Above the 99th in 100, from 2031 | 54 council-years in 18 councils | nothing shown |
| (b) Count multiple above the highest shown, from 2041 | none | 2031 shown, 2041 on withheld |
| (b) Above the 99th in 100, from 2041 | 36 council-years in 15 councils | 2031 shown, 2041 on withheld |
| (c) Damp the ratios after 2031 | none withheld, but 318 councils' figures change | Mixed is still above the limit |
| (d) 2051 and 2061 withheld where the test covers one area only | none | 2031 and 2041 shown |
| (d) 2051 and 2061 withheld everywhere | 618 council-years in 314 councils | 2031 and 2041 shown |

A council-year is one council losing one year, for all its groups.

**(a) Share multiple.** Works on published figures, so anyone can check it. Taking the highest value withholds nothing in England and Wales, by construction. Taking the 99th in 100 always withholds some councils, sound or not, and would change live pages. Two council figures at 2061 do pass a limit, Black in Hartlepool (445 people in 2021) and Other in Merthyr Tydfil (227). They are under 1,000 people, so the rule does not test them.

**(b) Count multiple.** The same idea on people: a group's projected count over its 2021 count. It gives the same answer for Northern Ireland: at 2041 Black is 3.01 times against a highest of 2.79, and Mixed 4.43 against 2.71. It mixes growth of the group with growth of the council, and the live file holds no projected totals, so no test in CI could work it out again. Rejected.

**(c) Damping.** Tried by keeping only part of each ratio's growth above 1.0 after 2031. The part kept was set from the table above (the second decade's growth over the first, in logs: White Other 0.96, Asian 0.43, Black 0.50, Mixed 0.66, Other 0.75), and then a flat half.

- It does not cure the problem. Northern Ireland's Mixed group reaches 3.9 times its 2021 share by 2041 with the first setting and 3.7 with the second. **Even with no growth in any ratio after 2031 it reaches 3.0**, against a limit of 2.50. The growth comes from children: the group is young, and births are not in the ratios.
- It changes the live site. With the first setting, 128 councils move by a point or more at 2041, 265 at 2051 and 316 at 2061, by up to 11.13 points (Barking and Dagenham).
- The damping would rest on one pair of decades. It is a different model, and would need its own back-test. Rejected as a rule for withholding. It is worth its own study.

**(d) A fixed horizon.** Simple, and nothing about it depends on a result. But it does not do the job. For Northern Ireland it would show 2041, where Mixed is at 4.34 times and no council passes 2.49. It would say nothing about Scotland, which has 32 councils. And the reason given for it, that the test covers one step only, is just as true of England and Wales.

## Can it be gamed?

- **The limits cannot be tuned to a nation**, because they come from England and Wales only and are frozen. The choices that could be bent are the year it starts, the highest or the 99th, and the floor.
- **For Northern Ireland the starting year matters, and it was chosen after the forecast was seen.** Started at 2031 the rule would leave Northern Ireland with nothing. The case for starting at 2041 does not rest on that: 2031 is the step that was tested, and in that test the model put Black and Mixed too low, not too high. In the last decade the Mixed share in Northern Ireland grew 2.3 times and the Black share 2.9 times. The rule gives 2.1 and 1.8 for the next. Still, a reader is entitled to know that Mixed in 2031 already grows faster than in any council shown, and the page should say so.
- **The highest or the 99th makes no difference** to Northern Ireland.
- **For Scotland it can only be fair if it is settled first.** What can be foreseen from the census alone should be said now. Scotland's Mixed group went from 19,815 people in 2011 to 60,899 in 2022, and Arab and Other together from 14,325 to 49,622 (`SCOTLAND_INPUTS.md`, on the branch of PR 280). That is faster than Mixed grew in any council outside London with 1,000 or more Mixed residents in 2011 (at most 1.91 times in share). So **the rule may well stop much of Scotland at 2031.** No Scottish projection has been made, so this is not a result. Loosening the rule after seeing one would be the thing this note exists to prevent.

## What the rule does not show

A year that passes is not shown to be right. It is only no more extreme than what the site already shows, and England and Wales has no test beyond 2031 either. The limits are the model's own output, not something observed. The wording beside later years (`src/lib/long-horizon-caution.ts`) is still needed, and 2041 needs a line in Scotland and Northern Ireland saying that no test reaches it.

It is also blunt. The limit is often set by one council, and a nation could sit just under it.

## What a UK figure could cover

| | 2031 | 2041 | 2051 | 2061 |
|---|---|---|---|---|
| Total population, UK and each nation | yes | yes | yes | yes |
| By ethnic group, Northern Ireland | yes | no | no | no |
| By ethnic group, United Kingdom | yes, if Scotland passes | no | no | no |
| By ethnic group, Great Britain | yes, if Scotland passes | if Scotland passes, and is not withheld | councils shown only | councils shown only |

- **Total population does not depend on this rule.** It comes from ONS, National population projections: 2024-based, principal projection, for every nation to 2061 (`UK_NATIONAL_TOTALS.md`). The UK is 70,570,169 in mid-2031 and 72,278,708 in mid-2061.
- **UK by ethnic group stops at 2031, not 2041,** because Northern Ireland stops there. Northern Ireland is 2.7 per cent of the UK in 2041 and 2.5 per cent in 2061, so the gap is small, but leaving it out makes a figure for Great Britain and not for the UK.
- **Great Britain by ethnic group cannot simply run to 2061.** Today's rule already withholds 4 councils at 2051 and 14 at 2061, which hold 2.0 and 6.3 per cent of the projected population of England and Wales. The home page meets this by giving the share for the councils shown and saying how many. A figure for Great Britain would have to do the same.
- UK groups are White as a whole, Asian, Black, Mixed and Other. Northern Ireland publishes no White British.

## To decide

1. Whether to adopt the rule, before Scotland is run.
2. Whether 2031 for Northern Ireland carries a line saying that Mixed and Black grow faster than in any council shown.
3. Whether a Great Britain figure for 2051 and 2061 is wanted on the councils shown.

If it is adopted: put it in `projection-plausibility.ts` so that one function still decides, and write its result into the published file. No England and Wales page would change.

## Checked and not checked

- The limits, the England and Wales table, the 99th in 100 counts and Northern Ireland's result are worked out again by the test. The Northern Ireland part, and the table of two decades, need held files, so CI skips them.
- The count rule and the damping were run once with scratch code on the engine itself, not kept in the repo. With no damping the scratch run gave the live file exactly, in all 318 councils.
- Not read, so not cited: Wilson (2016); Smith, Tayman and Swanson (2013); Marquez and others (2024), of which only the abstract was open.

## References

Baker, J., Swanson, D. and Tayman, J. (2021) 'The accuracy of Hamilton-Perry population projections for census tracts in the United States', *Population Research and Policy Review*, 40(6). doi:10.1007/s11113-020-09601-y. Available at: <https://escholarship.org/uc/item/5656t7rn> (Accessed 31 December 2026).

Hauer, M.E. (2019) 'Population projections for U.S. counties by age, sex, and race controlled to shared socioeconomic pathway', *Scientific Data*, 6, 190005. doi:10.1038/sdata.2019.5.

Swanson, D.A., Schlottmann, A. and Schmidt, B. (2010) 'Forecasting the population of census tracts by age and sex: an example of the Hamilton-Perry method in action', *Population Research and Policy Review*, 29(1), pp. 47-63. doi:10.1007/s11113-009-9144-7. Available at: <https://pmc.ncbi.nlm.nih.gov/articles/PMC2822904> (Accessed 31 December 2026).

Tayman, J. and Swanson, D.A. (2025) 'A simplified version of the Hamilton-Perry method for forecasting population by age group and gender', *Population Research and Policy Review*, 44, 31. doi:10.1007/s11113-025-09951-5. Available at: <https://escholarship.org/uc/item/13s9n12m> (Accessed 31 December 2026).
