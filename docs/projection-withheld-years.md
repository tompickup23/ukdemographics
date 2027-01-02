# Withheld projection years: a note for sister sites

`src/data/live/ethnic-projections.json` (model v8.2) carries every projected figure the
model wrote, including years this site does not publish. Since 24 December 2026 the file
says which years those are, so a site that syncs it (asylumstats) can apply the same rule
without copying code.

## What the file holds

- `areas.<code>.withheldYears`: on every council. An array of projected years this site
  withholds for that council, empty where nothing is withheld. Model v8.2 withholds one
  council at 2041 (Enfield), five at 2051 (Ashfield, Barnet, Enfield, Hackney, Haringey)
  and nineteen at 2061. Model v8.1 withheld none, four and fourteen.
- `areas.<code>.withheldBecause`: only where `withheldYears` is not empty.
  `firstYear` is the first year withheld; `groups` names the six-group key or keys that
  tripped the rule in that year. From model v8.2, `reasons` gives one entry for each year
  and group: the `test` (`quarter` or `counted-growth`), the `multiple` of the 2021 share,
  and the `limit` it passed.
- `setToNull` at the top of the file, since 2 January 2027: each field whose value is null for
  some councils because the site has stopped or withdrawn the figure, with where, why and the
  number of councils. See "Fields set to null" below.
- `yearBasis` at the top of the file, from model v8.2: what each projected year rests on.
- `withholding` at the top of the file: the rule in words, its two thresholds, the groups
  tested and a count of councils withheld by year.
- `knownLimitations`, entry `other_group_carry_forward`: why. The six-group Other share is
  driven by the detailed group Any other ethnic group (OOT), whose 2011 to 2021 growth
  Hamilton-Perry carries forward every decade with no envelope.

## The rule

A projected year is withheld for a council where any of Other, Mixed, White Other, Asian or
Black reaches 25% or more and is at least three times its 2021 share. Once a year is
withheld, every later year is too. White British is not tested.

Model v8.2 adds a second test. A year is also withheld where a group grows by a larger
multiple than it did in any council in England and Wales between the 2001 and 2021 Censuses,
from a similar starting share. `withholding.limits` holds those limits. The rule is in
`docs/model/UK_HORIZON_DESIGN.md`; pages read it through `src/lib/projection-horizon.ts`, and
`tests/projection-horizon.test.ts` works every stop out again.

## How to honour it

1. Before showing any projected figure for a council and year, check `withheldYears`. If the
   year is listed, show no figure for any group in that year, and no figure derived from it
   (a crossing year, a rank, a count of councils, a national sum).
2. Say the year is withheld, and why, in plain words. This site writes: "Years after 2041
   are withheld for this area because the model stops being plausible there."
3. Do not cap, damp or interpolate a withheld figure. The model's number is left in the file
   so the record is complete; it is not a forecast.
4. A count across councils for a withheld year needs its denominator: at 2041, 317 of 318
   councils are publishable; at 2051, 313; at 2061, 299.
5. `src/data/live/projections-second.json` holds the second figure (the same number of people
   added each decade). Do not show it, or use it in place of a withheld figure, without its
   own label. The two figures are not a range.

Every Welsh council's projected shares change with model v8.2, so a synced copy needs
replacing whole. No English council's do.

## Fields set to null

The run writes some projected figures outside `projections`. Where this site has stopped or
withdrawn one, the published file holds null, and a reader must treat null as no figure.

| Field, under `areas.<code>` | Null for | Reason in `setToNull` | Since |
| --- | --- | --- | --- |
| `headlineStat` | the five councils whose `withheldYears` holds 2051 | `year-withheld` | 1 January 2027 |
| `modelSpread2051` (the whole object) | the same five | `year-withheld` | 2 January 2027 |
| `impactProjections.housingDemand.implication` | 307 councils; the other 11 say there is no projection | `country-of-birth-projection-withdrawn` | 2 January 2027 |

The five come from `withheldYears`, not from a list, so a later release can change them. The
third field was a sentence giving a projected rise in the foreign-born share to 2051. This
site took projections of country of birth and religion off its pages in December 2026.
`housing-demand.json` carried the same sentence as `housingImplication`; that field is gone.

Still in the file, and not for publication:

- `foreignBornGrowthPp` in `impactProjections.housingDemand` (and in `housing-demand.json`),
  `foreignBornPct2051`, `muslimPct2051` and the projected years of `nativity` and `religion`.
  They are the withdrawn projections. The first stays because the exposure index is built from it.
- `smoothedProjections`, which holds every year, withheld or not: check `withheldYears` first.
- `impactProjections.schoolDiversity.projectedMinorityPupils2041Pct`, worked out from the
  projected 2041 White British share, for Enfield, whose 2041 figure is withheld.
- `housingTenure`, `economicActivity`, `qualifications` and `health`. **Do not publish these by
  group.** In `housingTenure` the group called White British also counts everyone in the Asian and
  Black groups, which matches RM134 for every council with a row there; one function names the
  groups for all four fields (`simplifyEth()` in `scripts/model/integrate_socioeconomic.mjs`).
  For tenure by ethnic group use `census-tenure-ethnic.json` (Census 2021, RM134).

## Keeping it current

`node scripts/model/publish_uk.mjs --publish` runs the annotation after it writes the
run's file. To check or redo it on the committed file alone:

    node scripts/model/annotate_withheld_years.mjs           # exits 1 if the flag is out of date
    node scripts/model/annotate_withheld_years.mjs --write

The step adds fields, recomputes `annualChangePp`, and sets to null the fields in the table
above. The run's own values are kept in `docs/model/annual-change-replaced.json`,
`headline-stat-replaced.json`, `model-spread-replaced.json` and
`housing-implication-replaced.json` in the same folder, which are not for publication. It refuses to write unless the file, with the annotation taken
out, is byte for byte the file the run published (the sha256 under `published` in
`docs/model/uk-publish-record.json` from model v8.2), and records itself under `annotations` in that file.
