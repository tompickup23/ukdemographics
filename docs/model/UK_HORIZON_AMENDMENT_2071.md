# One more step, to 2071: an amendment to the horizon design

**Status: approved by Tom on 1 January 2027, with all six questions answered yes as recommended.** One step is added, 2071, for England and Wales, England, and Wales as totals only; council pages, maps and council CSVs end at 2061. The crossing is stated as a decade on both figures and never as a year. After 2061 each council keeps its 2061 share of its nation. It goes into version 8.2. Written on 31 December 2026 to amend `UK_HORIZON_DESIGN.md`. The figures below are working figures from trial runs and have not been checked by a second program; the release run makes the figures that are published.

**Why.** Tom, 31 December 2026: "The model needs to at least go to when England and Wales is a white British minority, which I would guess is around 2063."

**Every projected figure here is a working figure, not for publication.** It is a share of the projected population of the 318 councils. `scripts/model/research/horizon-past-2061.mjs` made them all unless another source is named. The words are the design's: the *published figure* repeats each group's rate of growth, the *second figure* repeats the number of people added.

## The proposal in short

1. **Add one step, 2071.** On the published figure England and Wales passes below half White British **between 2061 and 2071**. That meets the requirement.
2. **Do not add 2081.** The second figure is still above half then, so a further decade would not show it crossing.
3. **Show 2071 for three totals only:** England and Wales, England, and Wales. Council pages, maps and council CSVs still end at 2061.
4. **State the crossing as a decade, always with both figures.** The published figure crosses. The second does not by 2071, and the page says so in the next sentence.
5. **Publish no single year.** 2063 is where a straight line on the published figure lands. The choice between the two rules moves the crossing by more than a decade.
6. **After 2061 each council keeps its 2061 share of its nation, by sex and age,** and the nation follows ONS. No figure to 2061 changes.

## 1. How far

White British, per cent. These use the release's settings (Wales held to ONS's projection) and the method in section 2.

| Area | Figure | 2051 | 2061 | 2071 | 2081 | Below half |
|---|---|---|---|---|---|---|
| England and Wales | Published | 57.46 | 51.30 | **46.23** | 42.21 | **2061 to 2071** |
| England and Wales | Second | 60.13 | 56.15 | 53.16 | 50.53 | not by 2081 |
| England | Published | 56.34 | 50.16 | 45.14 | 41.26 | 2061 to 2071, but see below |
| England | Second | 59.04 | 55.04 | 52.05 | 49.44 | 2071 to 2081, only just |
| Wales | Published | 79.28 | 74.02 | 68.31 | 62.05 | not by 2081 |
| Wales | Second | 81.24 | 78.22 | 75.66 | 73.19 | not by 2081 |

The published total follows the design: a council whose published figure is stopped goes in with its second figure. The design's own table has 51.44 and 56.30 for 2061 because it was made with the Welsh setting off. This script gives those same two numbers with it off.

**How firm is each decade?** The published total can be made in more than one way:

| Published figure, White British | England and Wales, 2061 | 2071 | England, 2061 | 2071 |
|---|---|---|---|---|
| As proposed | 51.30 | 46.23 | 50.16 | 45.14 |
| No second figures put in | 50.85 | 44.86 | 49.70 | 43.74 |
| Weighted by 2021 population, as the home page does now | 50.87 | 45.62 | 49.56 | 44.35 |

* **England and Wales: 2061 to 2071 every way.** The decade is firm on the published rule.
* **England alone: not firm.** It is at half in 2061, a little over or a little under. The page should say "about half in 2061" and name no decade.
* **The second figure does not cross in the 2070s,** as had been expected. For England and Wales it is 50.53 in 2081. Its fall slows from 5.2 points in the 2020s to 2.6 in the 2070s, because the same number of people each decade is a shrinking rate.

**2071 or 2081?** 2071. Going to 2081 would not meet the requirement on the second figure for England and Wales, would double the councils in which neither figure can stand (3 to 8), and would add a sixth step to one decade's evidence.

## 2. What the extra step rests on

**One decade's pattern, taken five times.** Everything is still fitted on 2011 to 2021, and the method was tested over one step. By 2071, 51 per cent of the people ONS projects for England and Wales are under 50, so were not born at the 2021 Census. By 2081 it is 62 per cent.

**How far each held source runs**

| Source | Covers | Runs to | After that |
|---|---|---|---|
| ONS, national population projections, 2024-based | Each nation, by sex and age | mid-2124 | Nothing to extend |
| ONS, subnational projections for England, 2022-based | English councils | mid-2047 | The site's own straight line |
| Welsh Government, 2022-based | Welsh councils | mid-2047 | The same |
| NRS, 2022-based | Scottish councils | mid-2047 | The same |
| NISRA, 2022-based | Northern Ireland's districts | mid-2047 | Not used: Northern Ireland is one area |

So **the size and age of each nation in 2071 is ONS's own figure. How it divides between councils has been the site's assumption since 2047.** The ethnic mix is the model's throughout. The first two rows and the Welsh one were read from the files for this paper. The others are from `SCOTLAND_INPUTS.md` and `NORTHERN_IRELAND_INPUTS.md`.

**How far off the straight line gets.** This is what the council lines add up to before any scaling to ONS:

| | Year | Line against ONS, all ages | Ages out by a wide margin, of 180 | Furthest short | Furthest over |
|---|---|---|---|---|---|
| England | 2061 | 9% over | 63 | women 72: ONS is 2.18 times the line | women 83: 0.64 |
| England | 2071 | 14% over | 104 | men 71: 2.25 | women 66: 0.56 |
| England | 2081 | 20% over | 119 | men 74: 2.25 | women 66: 0.50 |
| Wales | 2061 | 15% over | 85 | women 72: 2.63 | women 83: 0.56 |
| Wales | 2071 | 22% over | 120 | women 70: 2.70 | women 65: 0.53 |
| Wales | 2081 | 33% over | 137 | women 73: 3.54 | women 59: 0.44 |

*Wide margin* means ONS is over 1.25 or under 0.8 times the line. The 180 are ages 0 to 89 for each sex. Some of the gap in totals is there before 2047 (3 per cent in England and 5 in Wales in 2041), because the council and national projections are different editions.

Scaling to ONS puts each nation right at every age. It does not put right how an age is shared between councils, and the line goes below nought in 340 English cells by 2071, against 4 in 2061.

**The method proposed.** After 2061, each council keeps the share it had in 2061 of its nation's people, for each sex and single year of age. The nation then moves as ONS projects.

* **It is the smallest change.** No new source, no new slope, and one sentence describes it.
* **It changes nothing to 2061.** The script compares every council, year and group, and stops on any difference. There was none.
* **It hardly moves the answer.** Against the straight line, the White British share of England and Wales in 2071 differs by 0.06 points on the published rule and 0.05 on the second. The largest move in any council is 0.90 (Gateshead).
* **It does better by age, not on totals.** ONS's council projection was cut short and extended both ways to 2047, then compared with its own later years:

| Cut at | Average miss by council, sex and age: line | Shares held | Council total, average miss: line | Shares held |
|---|---|---|---|---|
| 2037 | 7.07% | 3.03% | 0.84% | 1.23% |
| 2033 | 12.46% | 3.99% | 1.69% | 1.91% |

It assumes that no council gains on another at any age after 2061. It also keeps whatever the line had got wrong by 2061. Using it from 2047 would be better, but would move 2051 and 2061 figures, so that is for the next model version.

## 3. Limits and labels

**The limits stay frozen.** The design holds every twenty years inside a forecast to the most growth counted in any council from 2001 to 2021. The new year adds one more stretch, 2051 to 2071, held to the same table (2061 to 2081 would be the next). The rule of 25 per cent and three times the 2021 share stays too.

| Councils stopped, of 318 | 2041 | 2051 | 2061 | 2071 | 2081 |
|---|---|---|---|---|---|
| Published figure | 1 | 5 | 19 | **37** | 65 |
| Second figure | 0 | 0 | 0 | **3** | 8 |
| Neither figure left | 0 | 0 | 0 | **3** | 8 |
| Share of people where the published figure is stopped | 0.5% | 2.2% | 7.6% | 14.2% | 25.7% |

* The three with neither figure in 2071 are Dartford (Black), Enfield and Haringey (both Other). All three go over the 25 per cent rule.
* Of the 18 councils newly stopped in 2071, 17 go over the 25 per cent rule. Only Northumberland is stopped by the counted limits alone (Mixed, 2.50 against 2.48). The 25 per cent rule counts from 2021, so it bites harder every decade.
* England and Wales as one area is never over a limit, on either figure, to 2081.
* **A check on the crossing itself.** The limits do not test White British. Its share fell by 13.07 points in the twenty years counted (87.49 per cent in 2001, 74.42 in 2021). The steepest twenty years to 2071 is 12.27 points on the published figure and 9.98 on the second, so neither falls faster than has been counted.

**Why totals only.** More than one council in nine would have no published figure, and three would have none at all. A council's mix fifty years ahead also rests on a division between councils that no publisher projects. The requirement is about England and Wales, and the national figures are the steadiest thing the model gives.

**The three councils and the total.** The release contract lets a total carry a nation's name only when every council has a figure. Under that rule 2071 would be "315 of 318 councils". **Proposed exception, for 2071 only:** the three go into both totals with their second figure, and the page says how many councils were stopped. Leaving them out gives 46.57 and not 46.23, and the same decade.

**Label.** 2071 is an **"Illustration, fifty years on"** (`yearBasis: "fifty-years"`). No range and no level, as for 2051 and 2061. Words for the page:

> This takes the change seen between 2011 and 2021 and repeats it five times. The method has been tested over one ten year step, not five. About half the people it counts in 2071 had not been born at the 2021 Census. It shows where the last decade leads if it carries on. It is not a prediction.

## 4. How the crossing is stated

**The words,** with figures filled from the release run:

> If each group keeps growing at the same rate, White British people become fewer than half of the population of England and Wales between 2061 and 2071. If each group keeps adding the same number of people, they are still more than half in 2071, at 53 per cent. Nobody can yet say which is closer.

**The rules**

1. The unit is the decade between two projected years, as `src/lib/crossing.ts` already has it for councils.
2. **Both figures, always together,** the published one first. This holds in headings, cards, search text and the release entry too. If a surface has room for one, it does not state the crossing.
3. **When the two disagree by a decade or more, that is the finding,** and it is said in the same paragraph. No midpoint, no "between 2061 and 2081", no earliest and latest.
4. **"Not by 2071" is all that is said** of a figure that has not crossed. The site does not say when it would.
5. **Within one point of half in a projected year, say "about half in that year"** and give no decade. This is for England in 2061 (50.16), where the ways of making the total differ by 0.6 points. It assumes the total is weighted by projected population, as the design's is. On the home page's present weighting England and Wales would be 50.87 in 2061, and this rule would catch it too. The weighting is still open (`UK_RELEASE_CONTRACT.md`, section 8, question 2).

**For which areas**

| Area | What is said |
|---|---|
| England and Wales | Both sentences above |
| England | "About half in 2061 at the same rate", and 52 per cent in 2071 on the second figure |
| Wales | More than two thirds White British in 2071 on both figures |
| United Kingdom and Great Britain | **Nothing.** Northern Ireland publishes no White British count, and the contract gives both totals five groups with White as a whole. Their figures by group still end at 2061 |
| Scotland | Nothing. No forecast exists |

**What is not claimed**

The measure is **White British**, a census group. It is not "white minority". On the same figures, everyone recorded as White:

| England and Wales, all White groups | 2021 | 2061 | 2071 |
|---|---|---|---|
| Published figure | 81.71 | 62.17 | **57.71** |
| Second figure | 81.71 | 68.05 | **65.64** |

The page gives these beside the crossing, and says that White British would still be much the largest of the six groups in 2071: 46.23 per cent on the published figure, with Asian next at 13.96. It makes no claim about country of birth, nationality or religion, or about how people will describe themselves by then.

### A single year: the case for, and why not

**For.** It is what people ask. Drawn as a straight line between 2061 and 2071, the published figure crosses at about 2063.6, so Tom's guess matches the model's own rule. Across the three ways of making the total the line crosses between 2062.4 and 2063.6.

**Against**

* **It states the least certain thing most exactly.** The model has no 2063. The line between two steps is drawn, not projected.
* **That narrow spread is one rule only.** On the other rule England and Wales has not crossed by 2081. A year would hide the choice that matters most.
* **Small misses are years.** The published share falls by about half a point a year at the crossing, so a miss of one point moves the date by two years. The two figures are 6.9 points apart in 2071.
* **The record is thin.** In the one decade scored, the published rule missed the national White British share by 0.15 points. That test was given the true 2021 population, and it covers one step, not five.
* **The site has corrected this before.** It stopped printing interpolated years in October 2026 and corrected a finding that had one.

**Recommendation: no year.** If asked, the answer is "in the 2060s if the rate holds, later if the numbers hold".

## 5. Cost

| Where | What changes |
|---|---|
| Release contract | 2071 for three totals; the new label; the exception for councils with neither figure; the crossing rules |
| `uk-projection-types.ts` (session 1) | A total may carry 2071; an area record may not. One new `YearBasis` value |
| Control totals (session 2) | An option for the method after 2061, off by default, so v8.1's file is unchanged. Welsh and English councils only |
| Runs (session 2) | Both forecasts for England and Wales with 2071 as the last year. Scotland and Northern Ireland still end at 2061 |
| Data files (session 2) | 2071 goes in `uk-projections.json`, in `totals` for England and Wales, England and Wales alone, with ONS's population for mid-2071. **`ethnic-projections.json` and `projections-second.json` do not change**, so sister sites see nothing new. The publish record lists the councils stopped in 2071 |
| Publish checks (session 2) | Refuse 2071 on any council, nation other than these, map or council CSV; refuse a range on it; refuse a crossing stated with one figure or as a year |
| Pages (session 4) | Home and `/national/`: a fifth point, the label, the crossing words, the all White share |
| Words (session 6) | A methodology paragraph on the fifth step and the method after 2061; the release entry; new ledger entries. Findings do not change |
| Independent check (session 7) | Works out the 2071 totals and stops again |
| Place pages, Scottish and Northern Irish pages, maps, ranges, council CSVs (sessions 3 and 5) | **Nothing** |

**In session work:** a small addition to sessions 1, 2, 4, 6 and 7, and no new session. Showing 2071 on council pages as well would reopen session 3, the maps, 318 CSVs, the sister site note and most of the ledger, which is the larger part of a release.

**Could it follow as 8.3?** Yes, and nothing in 8.2 would need undoing if its last year stays a setting. What is lost: 8.2 would end with England and Wales at 51 per cent and never say what happens next, short of Tom's requirement. The national figures would be run, checked and explained twice.

**Recommendation: in 8.2, if approved before the release run.** That run is waiting for the decision on Scotland's Mixed and Other groups in any case. If approval comes after it, make it 8.3 and do not hold 8.2.

## 6. Questions for Tom

1. **Add one step, 2071, and not 2081?** Recommended: yes. It shows the crossing on the published figure. 2081 would still not show it on the second.
2. **Show 2071 for England and Wales, England, and Wales only, with council pages ending at 2061?** Recommended: yes. The other choice is council pages too, with 37 councils on the second figure alone or on nothing.
3. **State the crossing as "between 2061 and 2071" on the published figure, always beside "not by 2071" on the second, and never as a year?** Recommended: yes.
4. **Hold each council's 2061 share of its nation after 2061, in place of the straight line?** Recommended: yes.
5. **Let the three councils with neither figure in 2071 go into the national totals with their second figure, with the number stated?** Recommended: yes. Otherwise the total cannot be called England and Wales.
6. **Put it in 8.2, or in 8.3 if this is not settled before the release run?** Recommended: yes.

A yes to all six is enough to start. The contract would then be amended first, by the manager session.

## Run and not run

* **Run:** both rules for England and Wales to 2081, under three sets of control totals, on one machine. The counts to 2061 equal the growth study's held runs in all 318 councils, every year and all 19 groups. The limits were checked against `forecastFails()` council by council.
* **Not run:** anything for Scotland or Northern Ireland, any back-test, the test suite, a site build. The scored misses in section 4 were read from files the growth study had already made.
* **Not checked:** the 2071 figures by a second program. The release's independent check would do that. ONS's own variants (high or low migration) were not tried; they would change how many people there are at each age, not the mix within an age.

To repeat it, link the inputs, then write both control files to a scratch folder and run the script:

```
node scripts/model/build_control_totals.mjs --to 2081 --skip-3596 --wales-control none --out <scratch>/none.json
node scripts/model/build_control_totals.mjs --to 2081 --skip-3596 --wales-control npp-level --out <scratch>/npp-level.json
node scripts/model/research/horizon-past-2061.mjs --control <scratch>/none.json --control-wales <scratch>/npp-level.json \
    --base <v81>/inputs/base_single_year_2021_v81.json --schools <v81>/live/school-validation.json --held <growth-study folder>
```

## Sources

* Office for National Statistics (2026) *National population projections: 2024-based*, principal projection, England and Wales files, sheet Population, published 28 April 2026.
* Office for National Statistics (2025) *Population projections for local authorities by single year of age and sex, England: 2022-based*, migration category variant, published 24 June 2025.
* Welsh Government, *2022-based population projections by local authority*, principal projection (StatsWales).
* ONS and Nomis: Census 2001, table ST101; Census 2011, table DC2101EW; Census 2021, custom dataset by ethnic group, sex and single year of age. All files and hashes are in `data/model/INPUTS.json`.
* UK Demographics: `UK_HORIZON_DESIGN.md`, `UK_RELEASE_CONTRACT.md`, `UK_NATIONAL_TOTALS.md`, `GROWTH_STUDY_RESULT.md`.
