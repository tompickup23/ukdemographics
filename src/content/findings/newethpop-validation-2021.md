---
headline: "A University of Leeds projection for 2021 put the White British and Irish share too high in 74% of areas"
date: "2026-04-11"
updated: "2026-12-25"
model_version: "v8.1"
category: demographics
stat_value: "1.73pp"
stat_label: "NEWETHPOP mean absolute error, White British and Irish share, Census 2021 (316 areas)"
verdict: alert
source_url: "https://reshare.ukdataservice.ac.uk/852508/"
source_label: "NEWETHPOP (University of Leeds)"
summary: "NEWETHPOP, a University of Leeds projection of ethnic groups from the 2011 Census, put the White British and Irish share too high in 235 of the 316 areas it covers in England and Wales when its figures for 2021 are set against Census 2021. Mean absolute error: 1.73 percentage points, by this site's own computation from NEWETHPOP's published file."
---

> **Correction, 25 December 2026.** The piece said every ethnic projection in use
> today, and every one made for the UK, inherits NEWETHPOP's problem, and it named a
> 2025 report as an example (Goodwin, 2025). That is withdrawn. The report does not
> take its rates from NEWETHPOP. [Its appendix](https://doi.org/10.5281/zenodo.18151364)
> takes them from Census counts, ONS births by ethnic group and the ONS 2022-based
> national projections (PDF pages 10 to 12). This site's own projection does not use
> NEWETHPOP's rates either.
>
> Three more statements are withdrawn. The piece put the misses down to migration,
> with no source, where the Leeds team put the difference for England down to deaths.
> It said the error was smaller than in the team's earlier projection, and gave no
> figures for that. And it said NEWETHPOP has published no error against Census 2021,
> when the Leeds team had compared the two for England as a whole in 2024, in the
> abstract this piece cites. NEWETHPOP was published in January 2017, not 2016. The
> words "leading" and "most cited" had no source and are removed.
>
> The notice of 14 December did not say that the main figures had been wrong. Until
> then the piece gave a mean absolute error of 3.95 points and said the model
> over-predicted in 95% of areas. That comparison had left out NEWETHPOP's three Black
> groups and set a group that includes White Irish and Gypsy or Irish Traveller
> against White British alone. The figures since then, **1.73 points and 74% of
> areas**, are right and do not change now.

> **Correction, {{v81-publish-date}}.** This piece compared NEWETHPOP with this
> site's model v8.0 on its own test, 1.56pp across 285 English areas. Model v8.1
> replaces model v8.0, and the comparison now runs with no cap on population, as
> NEWETHPOP had none. The figure this site quotes for its model's accuracy, 1.41pp
> across all 318 councils, holds each council to its actual 2021 population and is
> a best case, so it is not set against NEWETHPOP's. The data line no longer
> mentions simulations, which model v8.1 withdraws.

> **Correction, 13 December 2026.** The piece named "the post-2021 visa surge" as
> a cause of NEWETHPOP's miss against Census 2021. Census day was 21 March 2021,
> so nothing after it can explain that miss; the phrase is removed. The claim that
> nobody else has published this validation, and that this one is the first, could
> not be checked and is replaced by a statement that the comparison is this site's
> own. The authors of the two works discussed are now cited by surname and year in
> the body rather than named in full.

**In about three areas in four, the White British and Irish share in 2021 was lower than the projection expected.**

NEWETHPOP is a set of ethnic population projections for UK local authorities. It was built at the University of Leeds and published through the UK Data Service in January 2017 (ESRC grant ES/L013878/1). It projected ethnic composition from Census 2011 to 2061 using a bi-regional cohort-component model with age-specific fertility, mortality, and migration rates by ethnic group. Two scenarios were published: a Brexit variant (Leeds1) and an ONS-aligned variant (Leeds2). The full dataset (2 x 1GB) is freely available under CC BY 4.0.

Census 2021 gave the answer. The Leeds2 (ONS-aligned) Population2021 file was compared, council by council, against ONS Census 2021 table TS021.

**What is compared.** NEWETHPOP projects twelve ethnic groups. Its largest, WBI, is not White British alone: NEWETHPOP's own ethnic group document defines it as "White: British, Irish, Gypsy, Irish Traveller" (NewETHPOPEthnicgroups.docx, ReShare 852508, its one table, row WBI), and the Leeds team label it "White British & Irish" (Rees, Norman, Price and Webb, 2024, Table 1, page 2). So each area's projected WBI share, out of all twelve groups, is set against the Census 2021 share of usual residents who are White British, White Irish or White Gypsy or Irish Traveller. NEWETHPOP's file holds every council in England and Wales on its 2011 code. Councils merged since 2011 are scored on the sum of their predecessor districts, councils given a new code are read under the old one, and City of London with Westminster, and Cornwall with the Isles of Scilly, which NEWETHPOP projects as one area each, are scored once each. That makes 316 areas covering all 318 councils. The projection is for mid-2021 (Rees, Norman, Price and Webb, 2024, Table 1, page 2) and the Census was taken on 21 March 2021. The gap is not adjusted for. For England the file gives 57.452 million people in 2021, 75.13% of them in WBI, exactly the figures the Leeds team publish for the projection (Rees, Norman, Price and Webb, 2024, Table 1, page 2).

**Result: the model over-predicted the White British and Irish share in 235 of 316 areas (74%).** Mean absolute error: 1.73 percentage points. RMSE: 2.33pp. 42% of areas were accurate to within 1 percentage point.

**The largest misses ran the same way:**

- **Havering**: predicted 76.4% White British and Irish, actual 67.7%. Error +8.7pp.
- **Dartford**: predicted 76.8%, actual 68.2%. Error +8.5pp.
- **Thurrock**: predicted 74.8%, actual 67.0%. Error +7.8pp.
- **Pendle**: predicted 73.6%, actual 66.6%. Error +7.0pp.
- **Swindon**: predicted 81.0%, actual 75.0%. Error +6.0pp.

The largest miss the other way was Waltham Forest: predicted 30.8%, actual 35.6%.

Three of the five, Havering, Thurrock and Dartford, are close together on London's eastern edge. This site has not tested why any one council was missed. For England as a whole, the Leeds team put the difference in this group down to deaths: the projection assumed that life expectancy would go on improving, but it levelled off in the middle of the decade and fell in 2020 and 2021 with Covid-19 (Rees, Norman, Price and Webb, 2024, page 3).

**This is not the first time.** The [UK Data Service record](https://reshare.ukdataservice.ac.uk/852508/) for NEWETHPOP says the 2011 Census showed that both the Office for National Statistics and the Leeds team had over-estimated the growth of the White British population in their earlier work. NEWETHPOP was funded to make fresh estimates and projections. In most areas its own error runs the same way. So does the Leeds team's own check for England as a whole: this group's share fell from 80.83% in 2011 to 74.73% in the 2021 Census, adjusted to mid-year, where the projection had 75.13% (Rees, Norman, Price and Webb, 2024, Table 1, page 2).

**What it means for later years.** NEWETHPOP runs to 2061, and a projection that takes its fertility, mortality and migration rates from it takes on its assumptions too. After ten years those assumptions had overstated the White British and Irish share by an average of 1.3 percentage points across the 316 areas. This test cannot say how far out the later years will be. It says nothing about projections built another way, including this site's own, which takes observed Census-to-Census ratios instead.

**This site's model, on the same areas.** Cohort change ratios fitted on Census 2001 to Census 2011 and projected one decade forward, with no cap on population, because NEWETHPOP did not know the 2021 population either, miss the White British share by 1.46 percentage points on average across the same 316 areas, and over-predict it in 189 of them. That is not the same measure as NEWETHPOP's: this site's back-test scores White British alone, and NEWETHPOP's group also counts White Irish and Gypsy or Irish Traveller, which the back-test keeps inside White Other. So the two figures sit side by side, not head to head. The fitting window never touches the target. Model v8.1's ratio settings were chosen in August 2026 on a test of the same design across 285 English areas (MAE 1.56pp, bias +0.05pp), so the test is not wholly fresh for them. Held to each council's actual 2021 population by age and sex, which no projection knows in advance, the same test misses by 1.41pp across all 318 councils, with a bias of +0.24pp: that is a best case, and it is the figure this site quotes for the model's accuracy. **Withdrawn 13 August 2026:** an earlier version of this section reported a backcast score of 1.71pp against NEWETHPOP restricted to 269 areas, and treated it as the head-to-head. That backcast derived its cohort change ratios from the same 2011 and 2021 endpoints it was then tested against. Re-running it with the model's two internal guardrails removed reproduces Census 2021 to within 0.14pp, because the ratios are the 2021 population over the 2011 population applied back to 2011. The 1.71pp was measuring how far those guardrails pull a circular fit away from an answer it already contained, not predictive skill, so that comparison has been withdrawn and is replaced by the out-of-sample figure above.

**Accuracy distribution, NEWETHPOP, across 316 areas:**
- Within 1pp: 134 areas (42%)
- Within 2pp: 206 areas (65%)
- Within 5pp: 305 areas (97%)
- Over 10pp error: 0 areas (0%)

**This site's comparison.** The error figures above are this site's own computation from NEWETHPOP's published file and ONS Census 2021 table TS021. The Leeds team have compared the projection with Census 2021 for England as a whole (Rees, Norman, Price and Webb, 2024); this site has found no published error by council.

**Data:** NEWETHPOP Leeds2 projection, Population2021_LEEDS2.csv (University of Leeds, UK Data Service ReShare 852508, DOI: 10.5255/UKDA-SN-852508), with its ethnic group document NewETHPOPEthnicgroups.docx; ONS Census 2021 table TS021, Ethnic group, counts of usual residents by council; Rees, P., Norman, P., Price, G. and Webb, S. (2024) Estimating ethnic populations between censuses, extended abstract, European Population Conference 2024. The report in the notice of 25 December 2026 is Goodwin, M. (2025) Demographic Change and the Future of the United Kingdom: 2022-2122, Heterodox Centre Report No. 3, DOI: 10.5281/zenodo.18151364. Every area's figures are in this site's `newethpop-validation.json`. Methodology: Hamilton-Perry single-year-of-age model v8.1, 19 ethnic groups, Census 2011 DC2101EW (18 groups, observed) plus Census 2021 custom dataset (19 groups, direct) and, for 16 councils the custom dataset suppresses, bases fitted to Census tables RM032 and TS009, DfE School Census 2025/26 calibration and check, shrinkage toward the national ratio, ranges from a back-test of 2021 projected from 2011. The full circularity discussion is on the methodology page.
