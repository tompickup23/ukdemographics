# Projection ranges (model v8.1)

How the low and high figures beside each projected share are made, and what they can and cannot be taken to mean. Written 14 December 2026 with `scripts/model/apply_error_bands.mjs`. The method follows PRs 217 and 222; the output contract is in `docs/product/ukd-v81-plan-2026-12-14.md`.

**Status.** Nothing here is published. The back-test figures below are working figures from PRs 217 and 222, reproduced by the script on the v8.1 candidate run; the publishing run (wave 3) rebuilds them and they go through the fact-check protocol before any page uses them.

## What a range is

For each council, each of six broad groups (White British, White Other, Asian, Black, Mixed, Other) and each of 2031 and 2041, a low and a high share of residents around the central projection.

The range says: **when this same method projected 2021 from 2011, it missed by this much in councils like this one.** Outside London, ranges built that way held the Census 2021 share in about 80 per cent of councils, including when a whole region was left out of the calibration. That is the evidence for the stated level of 80 per cent.

## What a range is not

- **Not a probability for this council.** It is a statement about how often ranges built this way held across councils in one past decade.
- **Not a bound.** About one council in five fell outside its range in the back-test, outside London, and more in London.
- **Not tested beyond ten years.** The back-test has one ten-year step. The 2041 range rests on an assumption about how error grows (below).
- **Not a full account of uncertainty.** The back-test capped each council to the actual 2021 population, a perfect control. The published projections are capped to a forecast, so real errors will be larger: these ranges are a floor.
- **Not for the 20 detailed groups, or after 2041.** Only the six broad groups were scored, and no range is given past 2041.
- **Not a London level.** London boroughs carry a range with no stated level (below).

## How a range is built

1. **The back-test.** `validate_out_of_sample.mjs --countries E,W --successors on --cap-mode age-sex --extended --band-inputs` fits cohort change ratios on 2001 to 2011, projects one ten-year step to 2021 for the 318 councils of England and Wales, caps each age and sex to the actual 2021 population, and scores the share of each group against Census 2021. Error is predicted minus actual, in percentage points. Pure ratios: no Hauer blend (PR 217 found it does not beat ratios on the White British share by more than noise).
2. **Two strata.** London boroughs (codes E09, 33 councils) and the rest of England and Wales (285). Each is calibrated on its own councils only; London's errors do not widen the rest's ranges (PR 222).
3. **The scale.** A council whose group share moved fast in the fitting decade is given a wider range. For the back-test the scale is the council's 2001 to 2011 change in the group's share plus the stratum's median change (so a council whose share stood still still has a range).
4. **The quantile.** In each stratum and group, each council's score is its absolute error divided by its scale. The published quantile q is the split conformal quantile at 80 per cent over **every council of the stratum**: the k-th smallest score with k = ceil((n + 1) x 0.8), which is 229 of 285 for the rest and 28 of 33 for London. Held-out splits are used to test this rule, never to set q.
5. **The published range.** For a council, the production scale is its 2011 to 2021 change in the group's share plus the stratum's median 2011 to 2021 change (the same construction moved on a decade; shares from the back-test rows, 2011 from DC2101EW and 2021 from the v8.1 base). The half-width is q x scale x (years since 2021) / 10, so 1 for 2031 and 2 for 2041. The range is the central projection plus and minus the half-width.
6. **Clipping and rounding.** Each bound is clipped to 0 and 100 and rounded outward to two decimal places, so rounding never narrows a range. A clipped range is one-sided (for example a small group's low at 0); it is reported in `rangesMeta.source.clippedBounds` and in the difference report, and left as it is. Because the range is symmetric about the central value before clipping, the central value always lies inside it; if it did not, the script stops rather than repairing it, since that could only mean a bad central figure.
7. **No central figure, no range.** A council missing any of its twelve central figures (six groups, two years) gets no ranges and is listed in `rangesMeta.source.areasWithoutCentral`. A council with central figures and no back-test row stops the script.

## The back-test coverage behind it

Coverage at 80 per cent: councils whose Census 2021 share fell inside a range built the same way, calibrated without them. Working figures (PRs 217 and 222), reproduced by the script into `rangesMeta.evidence`.

**Rest of England and Wales (285 councils), calibrated without London**

| Group | Leave one region out | Leave one council out |
|---|---|---|
| White British | 231 of 285 (81.1) | 228 of 285 (80.0) |
| White Other | 225 of 285 (78.9) | 228 of 285 (80.0) |
| Asian | 233 of 285 (81.8) | 228 of 285 (80.0) |
| Black | 230 of 285 (80.7) | 228 of 285 (80.0) |
| Mixed | 228 of 285 (80.0) | 228 of 285 (80.0) |
| Other | 226 of 285 (79.3) | 228 of 285 (80.0) |

Leave one region out (eight English regions outside London, and Wales) is the test that matters: the calibration never sees the region it is scored on. Leave one council out holds 80 per cent by the rank rule whatever the errors, so it shows the arithmetic, not the method.

**London (33 boroughs)**

| Group | Leave one borough out | Inner calibrates outer (19) | Outer calibrates inner (14) |
|---|---|---|---|
| White British | 27 of 33 | 17 of 19 | 6 of 14 |
| White Other | 27 of 33 | 19 of 19 | 9 of 14 |
| Asian | 27 of 33 | 14 of 19 | 13 of 14 |
| Black | 27 of 33 | 19 of 19 | 5 of 14 |
| Mixed | 27 of 33 | 19 of 19 | 8 of 14 |
| Other | 27 of 33 | 11 of 19 | 13 of 14 |

Inner London is the ONS statistical definition, 14 boroughs with the City.

## Why London has no stated level

The back-test projected London's White British share too low and its Asian, Black and Mixed shares too high in almost every borough (PR 222). A range calibrated on the whole of England and Wales held only about 58 per cent of London's White British outcomes and about 21 to 24 per cent for Asian, Black and Mixed, when London was held out. So London is calibrated on its own 33 boroughs.

That gives 27 of 33 leaving one borough out, but that figure is mechanical: with exchangeable boroughs the rank rule gives it whatever the errors. The real test is whether one part of London predicts the other, and it does not reliably: calibrated on outer London, the range held 6 of 14 inner boroughs for White British and 5 of 14 for Black. Inner and outer London do not share one error distribution, so a quantile read from 33 boroughs depends on which 33. The range is shown because it is the best measure of London's own misses, but **no level is stated**: `rangesMeta.strata.london.level` is `null`, and the page never prints "80 per cent" for a London borough. No 95 per cent range is offered anywhere: in London it would be the single largest 2021 miss.

## The horizon assumption

> The range for each year is assumed to widen in proportion to the years since 2021, so the 2041 range is twice as wide as the 2031 range, because the back-test measured one ten-year step only and cannot show how error grows beyond it.

Linear growth was chosen over growth with the square root of the horizon because it is the more cautious and the one with published support: in Rayer, Smith and Tayman (2009) forecast error for county totals rose roughly in line with each added decade. Nothing in a one-decade back-test can tell the two rules apart. Ranges stop at 2041 because each further decade rests more on the assumption than on evidence.

## Shelf life

> On the back-test, projections made this way kept 80 per cent of areas within 10 per cent of their total population for about 16 years from the base outside London and about 7.5 years in London, so these ranges describe the projections up to about 2037 outside London and about 2028 in London and should be rebuilt from new evidence before then.

The definition follows Simpson, Wilson and Shalley (2020): the furthest horizon at which at least 80 per cent of areas are within 10 per cent of the outcome for total population. The figures (about 15 years overall, 16 outside London, 7.5 in London) are PR 217's, from the uncapped back-test's total population errors at ten years extended on the linear rule. A threshold for shares, rather than totals, is a choice still open (PR 217 gives "within 2 points" and "within 5 points" alternatives).

## The output

Added to `ethnic-projections.json`, everything else unchanged:

- `rangesMeta`: `method` (`conformal-backtest-2011-2021`), `groups`, `years` (`[2031, 2041]`), `strata` (`rest`: level 80, 285 areas, "England and Wales outside London"; `london`: level null, 33 areas, "London boroughs"), `horizonRule`, `shelfLife`, `source` (script, options, sha256 of both inputs, back-test settings, clipped bounds, areas without a central figure), `calibration` (n, rank, q and both offsets per stratum and group) and `evidence` (the coverage above, with Clopper-Pearson 95 per cent intervals).
- `areas[code].ranges`: `stratum` and `years["2031" | "2041"][group] = { low, high }`.

The page side (PR 232, `src/lib/projection-ranges.ts`) validates this shape and stops a flag-on build on any breach. `tests/apply-error-bands.test.mjs` carries a copy of those rules.

## How to rerun

```bash
npm ci                     # if packages are missing
npm run model:v81          # the whole candidate run into data/model/v81/ (git-ignored), about two minutes
```

The ranges step is `ranges` in `scripts/model/lib/v81-steps.mjs`, straight after the out-of-sample step. On its own, after a run:

```bash
node scripts/model/apply_error_bands.mjs --file data/model/v81/live/ethnic-projections.json --errors data/model/v81/raw/out-of-sample.json
```

It refuses to write under `src/` without `--publish`, refuses to write through a symlink, refuses a back-test that is not the age-sex capped pure ratio run with band inputs, and gives the same bytes from the same inputs. The difference report (`data/model/v81/candidate-vs-v80.md`, scratch) has a ranges section: median and largest half-width by group, year and stratum, bounds at 0 or 100, and every council whose 2041 White British range straddles 50 per cent.

Tests: `npx vitest run tests/apply-error-bands.test.mjs tests/error-bands.test.mjs tests/london-bands.test.mjs tests/run-v81.test.mjs`. The held-input part runs only where `data/model/v81` is on disk.

## What would change the method

- A second decade of errors (Census 2031 against a projection from 2021): the only test of whether the 2011 to 2021 errors carry forward in time, and of whether London's range could carry a level.
- A 1991 to 2001 to 2011 back-test (1991 Census Local Base Statistics table L06), which would test four groups only (no White British, White Other or Mixed split in 1991).
- A forecast cap in the back-test instead of the actual 2021 population.

## References

Hauer, M.E. (2019) 'Population projections for U.S. counties by age, sex, and race controlled to shared socioeconomic pathway', *Scientific Data*, 6, 190005. doi:10.1038/sdata.2019.5.

Rayer, S., Smith, S.K. and Tayman, J. (2009) 'Empirical prediction intervals for county population forecasts', *Population Research and Policy Review*, 28(6), pp. 773-793. doi:10.1007/s11113-009-9128-7.

Simpson, L., Wilson, T. and Shalley, F. (2020) 'The shelf life of official sub-national population forecasts in England', *Applied Spatial Analysis and Policy*, 13(3), pp. 715-737. doi:10.1007/s12061-019-09325-3.

Each reference was checked against its Crossref record (deposited by the publisher) on 14 December 2026. Not yet checked: which table of Rayer, Smith and Tayman (2009) shows error by horizon (PR 217 cites Table 2), and which table of Hauer (2019) compares ratios with differences (PR 217 cites Table 3); the article pages could not be read.
