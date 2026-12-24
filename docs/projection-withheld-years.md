# Withheld projection years: a note for sister sites

`src/data/live/ethnic-projections.json` (model v8.1) carries every projected figure the
model wrote, including years this site does not publish. Since 24 December 2026 the file
says which years those are, so a site that syncs it (asylumstats) can apply the same rule
without copying code.

## What the file holds

- `areas.<code>.withheldYears`: on every council. An array of projected years this site
  withholds for that council, empty where nothing is withheld. Model v8.1 withholds four
  councils at 2051 (Barnet, Enfield, Hackney, Haringey) and fourteen at 2061.
- `areas.<code>.withheldBecause`: only where `withheldYears` is not empty.
  `firstYear` is the first year withheld; `groups` names the six-group key or keys that
  tripped the rule in that year (`other` in most cases; `asian` in Swindon and `black` in
  Dartford at 2061).
- `withholding` at the top of the file: the rule in words, its two thresholds, the groups
  tested and a count of councils withheld by year.
- `knownLimitations`, entry `other_group_carry_forward`: why. The six-group Other share is
  driven by the detailed group Any other ethnic group (OOT), whose 2011 to 2021 growth
  Hamilton-Perry carries forward every decade with no envelope.

## The rule

A projected year is withheld for a council where any of Other, Mixed, White Other, Asian or
Black reaches 25% or more and is at least three times its 2021 share. Once a year is
withheld, every later year is too. White British is not tested. The rule lives in one place,
`withheldYearsFor()` in `src/lib/projection-plausibility.ts`; the place pages, the CSVs and
the flag all answer from it, and `tests/projection-withheld.test.ts` fails if the file and
the function disagree.

## How to honour it

1. Before showing any projected figure for a council and year, check `withheldYears`. If the
   year is listed, show no figure for any group in that year, and no figure derived from it
   (a crossing year, a rank, a count of councils, a national sum).
2. Say the year is withheld, and why, in plain words. This site writes: "Years after 2041
   are withheld for this area because the model stops being plausible there."
3. Do not cap, damp or interpolate a withheld figure. The model's number is left in the file
   so the record is complete; it is not a forecast.
4. A count across councils for a withheld year needs its denominator: at 2051, 314 of 318
   councils are publishable; at 2061, 304.

## Keeping it current

`node scripts/model/publish_v81.mjs --publish` runs the annotation after it writes the
run's file. To check or redo it on the committed file alone:

    node scripts/model/annotate_withheld_years.mjs           # exits 1 if the flag is out of date
    node scripts/model/annotate_withheld_years.mjs --write

The step adds fields only. It refuses to write unless the file, with the annotation taken
out, is byte for byte the file the run published (the sha256 under `published` in
`docs/model/v81-publish-record.json`), and records itself under `annotations` in that file.
