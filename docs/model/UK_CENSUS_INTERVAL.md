# Scotland's eleven year census interval

**Accepted for Scotland:** option (a), corrected. Decided by the manager session on the owner's delegation, 31
December 2026, with the conditions in `SCOTLAND_PRE_RUN_CHECKLIST.md`. The runner uses it
(`scripts/model/lib/nation-run.mjs`). The rest of this note is as it was written.

Status: method note and tested functions, 30 December 2026. Not wired into the engine. No Scottish data has been
read and no figure here describes Scotland. Every error quoted is from a **synthetic** population, made up so
that the true answer is known, and must not be cited as evidence about a real place.

Code: `scripts/model/lib/census-interval.mjs`. Tests: `tests/census-interval.test.mjs`.

## The problem

The model takes cohort change ratios between two populations ten years apart and applies them in ten year steps
from 2021 to 2061. England, Wales and Northern Ireland counted on 27 March 2011 and 21 March 2021 (9.98 years).
Scotland counted on 27 March 2011 and 20 March 2022 (10.98 years). Used as they stand, the Scottish censuses put
every cohort a year of age out of place, add a year of births and add a year of migration.

## Recommendation

Option (a), corrected. Move both censuses to mid-year (mid-2011 and mid-2021), then run the engine's ten year
steps to 2031, 2041, 2051 and 2061. `moveCensusPair()` does it:

1. **Size** comes from the publisher's mid-year estimate for each sex and single year of age, never the census.
2. **Ethnic mix** comes from the straight line between the two censuses. Mid-2021 sits 93.4 per cent of the way
   along it and mid-2011 sits 2.4 per cent along.
3. The two ends of the line are the **same birth cohort** where it was counted twice at settled ages, and the
   **same age** in both censuses otherwise: student ages, children born after 2011, and the oldest ages.
4. The student ages are found from the two censuses, not chosen: an age is listed where its 2022 mix is nearer
   to the 2011 mix at the same age than to the 2011 mix of the same people. All councils are pooled for this.

Why the plain form of (a) is not enough. Moving the 2022 mix back and holding it to the estimates fixes the
sizes, but leaves 10.98 years of change in the mix inside a ratio labelled ten. A group gaining on the rest gains
about a tenth too fast at every step, and that compounds over four steps. It also reads students who arrived in
autumn 2021 as if they were already there, a year younger, at mid-2021.

## The three options

| | (a) corrected | (b) convert the ratios | (c) own years |
|---|---|---|---|
| Method | both censuses moved to mid-year | eleven year ratio to the power 10/10.98 | steps to 2033, 2044, 2055, 2066 |
| Bias | uneven change inside a nine month gap | assumes change at one steady rate at every age | none in the ratios |
| Births, youngest ages | ages 0 to 9 at mid-2021, as in the engine | base is still 2022, so the first step has to be nine years | children are ages 0 to 10, over eleven years |
| 90 and over | size from the estimate, mix from the 90+ group | too much death: the eleventh year is the heaviest | the engine's ten year survival of 0.3 must be restated |
| Small cells | no logs or powers, so zeros are safe | a power of a noisy ratio, no better than the ratio | the rawest counts |
| Migration timing | the gap's arrivals are the main risk | student years land on the wrong ages | the wave after mid-2021 is spread over eleven years |
| Sum for the UK, 2031 to 2061 | direct | direct after a nine year first step | needs interpolation in every published year |
| Back-test | same step, same years as the forecast | as (a), with the bias in both halves | 2001 to 2011 is ten years, so the ratio must be converted by (b) |

Synthetic errors in the ten year ratio of the small group, largest at any starting age from 0 to 78:

| Synthetic case | (a) corrected | (a) plain | (b) |
|---|---|---|---|
| Steady gain of 5 per cent a year | 2.4 per cent | 4.9 per cent | 8.1 per cent |
| Students arrive at 18, leave by 24 | under 0.1 per cent | 48.6 per cent | 67.9 per cent |
| Everyone moves like that, mix constant | under 0.1 per cent | under 0.1 per cent | 67.9 per cent |
| Students, growing cohorts and steady gain | 1.4 per cent | 49.2 per cent | 67.8 per cent |

**Why not (b).** Even when both groups behave alike it fails, because it spreads the student years over the wrong
ages and takes an average year of death off survival when the year to remove is the last and heaviest. Option (a)
avoids both by taking sizes from the estimates.

**Why not (c).** It is the purest reading of Scotland alone, but every UK figure would then rest on
interpolating Scotland. Where change curves evenly, a straight line between points T years apart misses by an
amount in proportion to t(T - t). For (c) that product is 18 at 2031, 24 at 2041, 28 at 2051 and 30 at 2061. For
the move in (a) it is 0.72 x 10.26 = 7.4, once, at the base. Option (c) also needs a fourth step to 2066 to reach
2061, and its back-test would test a converted ratio rather than the one published. Keep (c) as a check on
Scotland alone: run it and compare with (a) interpolated to the same years.

## How the recommended option can fail

1. **A wave inside the gap.** People who arrived between mid-2021 and 20 March 2022 are read as already here, less
   the small part the line gives back. In a synthetic test with a wave at ages 20 to 34, the group is still more
   than 15 per cent too high at those ages. If a census table of arrivals in the gap by group, sex and age can be
   had (not confirmed), pass it as `arrivals` and they are taken out first; the test then recovers the truth.
   People who left in the gap cannot be recovered. University cities carry most of this risk.
2. **Change that was not steady.** The line assumes an even pace from 2011 to 2022. A change that came late in the
   period is handed back too little, and one that came early is handed back too much.
3. **Banded ages.** The functions need single years of age. Within a band every year would share one mix, so
   moving nine months changes nothing inside it and blurs its edges; a 15 to 19 band would mix pupils with
   students. A step that spreads bands is not written.
4. **Rounding in the engine.** `projectArea()` in `hp-core.mjs` rounds every group, sex and age cell at every
   step. A moved base is not whole numbers: twenty people spread over 182 cells are 0.11 each and all round to
   nothing at the first step (run through the engine on 30 December 2026: 20 people in 2021, none in 2031). Turn
   that rounding off, or round only at the end, before using this base.
5. **Small councils.** A cohort nobody was counted in takes the mix of the nearest ages in the same council and
   sex, and `notes.borrowed` lists each one. The engine's pull towards the national ratio still does the work of
   steadying the ratios. Do not swap in the national mix here: it would add people to groups an island does not have.
6. **Two dates called 2021.** The base for England and Wales is census day counts, March 2021. Scotland's would be
   mid-2021. A UK figure for 2021 mixes the two and has to say so. From 2031 all are held to mid-year totals.
7. **Estimates from two editions.** Mid-2011 and mid-2021 must come from one edition, rebased to the 2022 census.
8. **Changed questions.** Groups have to be put on one scheme before anything is moved.

## What a 2001 to 2011 to 2022 back-test would show

Move 2001 and 2011 as one pair, take ten year ratios, project mid-2011 to mid-2021, and score the ethnic mix
against mid-2021 as moved from the 2011 and 2022 pair. Mid-2011 falls after the 2011 census, so the first pair
stops at the census mix and never looks ahead to 2022.

- **It tests** whether ratios from one decade hold in the next, council by council and group by group. Expect the
  largest misses where migration changed between the decades. That is an expectation to test, not a result.
- **It cannot test the move itself**, because the answer it is scored against has also been moved. Score against
  the corrected mid-2021 mix, and print the plain one beside it, not scored. (This note first asked for both. Changed on
  31 December 2026, before any run: see `SCOTLAND_PRE_RUN_CHECKLIST.md`.)
- **It cannot vouch for 2051 or 2061.** It covers one step of ten years.

Two checks of the move that do not depend on it, neither yet run:

- **England and Wales, 2011 hidden.** Read 2011 from the line between 2001 and 2021 and compare with the 2011
  count. By the t(T - t) rule that miss is about thirteen times what the same curve would cost Scotland.
- **The annual pupil census in Scotland**, if ethnic background is published by council and year group: how far a
  school cohort's mix moves in a year is the assumption, observed.

## Left to do

- Read real Scottish tables (none held) and confirm single years of age by sex and group by council.
- Settle rounding with the owner of `hp-core.mjs`. The join is otherwise tested on synthetic data: `asPop2011(start)`
  and `end` go to `computeRatios()`, with `withConvertedBase(SCOTLAND, { baseYear: 2021, method: CONVERSION_METHOD })`.
- Write the band spreading step if only bands are published.
- Run the back-test and both independent checks before any figure is published.
