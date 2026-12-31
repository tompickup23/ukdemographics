# Northern Ireland as one area: the forecast, for review

**For review only. Nothing here is published, and nothing here should be until the owner decides.** Made on 31 December 2026, after the scored run passed (`NI_BACKTEST_RESULT.md`). No setting was changed after seeing it.

Share of the population, per cent. 2021 is the census, the rest are the model's.

| Group | 2021 | 2031 | 2041 | 2051 | 2061 |
|---|---|---|---|---|---|
| White | 96.7 | 94.7 | 91.2 | 85.5 | 76.9 |
| Asian | 1.6 | 2.1 | 2.7 | 3.2 | 3.7 |
| Black | 0.6 | 1.0 | 1.7 | 2.8 | 4.2 |
| Mixed | 0.8 | 1.6 | 3.3 | 6.7 | 12.5 |
| Other | 0.4 | 0.6 | 1.1 | 1.8 | 2.7 |

People. Projected figures are to the nearest 100.

| Group | 2021 | 2031 | 2041 | 2051 | 2061 |
|---|---|---|---|---|---|
| White | 1,840,158 | 1,837,000 | 1,757,900 | 1,625,000 | 1,416,400 |
| Asian | 30,679 | 40,500 | 51,700 | 61,700 | 67,500 |
| Black | 11,026 | 19,800 | 33,200 | 53,100 | 77,800 |
| Mixed | 14,386 | 30,900 | 63,700 | 127,800 | 229,700 |
| Other | 6,919 | 12,500 | 21,100 | 33,800 | 49,600 |

Sources: NISRA, Census 2021, table DT-0035 (2021 column); the model, held to ONS, National population projections: 2024-based, principal projection.

## Checks

* The total equals ONS's projection for Northern Ireland in 2031, 2041, 2051 and 2061, and the groups add up to it.
* Two runs gave the same figures.
* No group is under the floor of 1,000 people.

## What stands out: Black and Mixed

**Both grow faster than in any of the 318 councils in England and Wales that the site publishes,** in 2031, 2041 and 2061. This is each group's share as a multiple of its 2021 share.

| Group | Year | Northern Ireland | Middle council | Highest council |
|---|---|---|---|---|
| Black | 2031 | 1.8 | 1.2 | 1.6 |
| Black | 2041 | 3.0 | 1.5 | 2.5 |
| Black | 2061 | 7.3 | 2.0 | 5.4 |
| Mixed | 2031 | 2.1 | 1.4 | 1.6 |
| Mixed | 2041 | 4.4 | 1.9 | 2.5 |
| Mixed | 2061 | 16.5 | 3.6 | 7.3 |

Asian and Other are within what councils show. Source for the councils: `src/data/live/ethnic-projections.json`, model v8.1.

The model repeats the change of one decade, 2011 to 2021, in every later decade. In that decade the Mixed group rose from 6,014 to 14,386 people and the Black group from 3,616 to 11,026. Doubling again by 2031 continues what was seen. Doubling four times running is the arithmetic of the method, and nothing tested supports it.

The site's rule for withholding a year does not catch this. It acts when a group reaches 25 per cent of the population and three times its 2021 share, and Mixed reaches 12.5 per cent by 2061. The scored run tested one step of ten years, so it covers 2031 and nothing later.

## Recommendation

1. Do not publish 2051 or 2061 for Northern Ireland, or carry them into a UK figure by ethnic group without saying what they rest on.
2. Treat 2031 as the year the test speaks to. Show 2041, if at all, with a caution.
3. Show no range (`NI_BACKTEST_RESULT.md`).
4. Any rule for holding the later years back should be written as a rule for every nation, and settled before Scotland's results are seen.

## The record

The run file is `data/model/nations/northern-ireland/run/forecast.json`, which git ignores: commit `9268603`, sha256 `3873dbf14099087a30eef0d2f02aab889b8ba334fc6edbe64a1780fd3bbc22ec`. It can be made again:

```
node scripts/model/run_v81.mjs --nation northern-ireland
```
