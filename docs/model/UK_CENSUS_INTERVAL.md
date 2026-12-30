# Scotland's eleven year census interval

Status: method note and tested functions, 30 December 2026. Nothing here is wired into the engine, no
Scottish data has been read, and no figure below describes Scotland. Every worked number is from a synthetic
population made up so that the true answer is known.

Code: `scripts/model/lib/census-interval.mjs`. Tests: `tests/census-interval.test.mjs`.

## The problem

The model takes cohort change ratios between two populations ten years apart and applies them in ten year
steps from 2021 to 2061. England, Wales and Northern Ireland counted on 27 March 2011 and 21 March 2021
(9.98 years). Scotland counted on 27 March 2011 and 20 March 2022 (10.98 years). Used as they stand, the
Scottish censuses put people one year of age out of place and one year of births in excess.

## Recommendation

Option (a), with one correction. Move both censuses to mid-year (mid-2011 and mid-2021) by birth cohort, and:

1. take the **size** of every sex and single year of age from National Records of Scotland's mid-year
   estimate, never from the census;
2. take the ethnic **mix** of each birth cohort from the straight line between its two census observations;
3. take ratios over exactly ten years and run the engine unchanged to 2031, 2041, 2051 and 2061.

Step 2 is the correction. Moving only the 2022 mix back and holding it to the estimate, the plain form of
option (a), leaves all 10.98 years of change in the mix inside a ratio labelled ten years. A group growing
relative to the rest would grow about a tenth too fast at every step, and the error compounds over four steps.
On the line, the mid-2021 mix hands back 0.72 / 10.98 of the change and the mid-2011 mix takes on
0.26 / 10.98, which leaves ten years' worth. A point on the line lies between two observed mixes, so it adds
to one, cannot go negative and needs no rule for zeros.

`moveCensusPair()` does all three. `moveCensusToBase()` moves one census on its own and is the plain form.

## Unfinished in this commit

The comparison of the three options, the failure modes and the back-test design are still to be written up.
Known fault: at the ages where people arrive to study and leave again (about 17 to 24) a mix belongs to the age
rather than to the cohort, and following the cohort there is wrong by tens of per cent in a synthetic test.
