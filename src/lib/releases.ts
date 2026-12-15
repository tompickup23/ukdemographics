/**
 * The release diary: one entry per change a reader would want to know about, and the
 * feed built from it.
 *
 * Entries are verbatim history. A release note records what was published at the time,
 * so an old entry is not edited when the site changes; a correction is a new entry.
 * That is why tests/coverage.test.ts leaves this file out of its sweep for stale
 * coverage counts (the launch entry says 320, which was the count published that day).
 *
 * The page at /releases/ and the feed at /feed.xml both read RELEASES, so an entry
 * written here appears in both. The feed carries releases only: a new finding gets a
 * release entry of its own, which is how it reaches the feed.
 */
import { MYE5_PUBLISHED } from "./area-density";
import { PYRAMID_PUBLISHED_DAY, UK_PYRAMID_PUBLISHED_DAY } from "./age-pyramid";
import { CHANGE_PUBLISHED_DAY } from "./population-change";
import { NOT_ANNOUNCED } from "./section-dates";
import { FEED_PATH, FEED_TITLE, RELEASES_PATH, SITE_URL, buildAbsoluteUrl, type ReleaseEntry } from "./site";
import { V81_PUBLISH_DATE } from "./v81-publish";

export { FEED_PATH, FEED_TITLE, RELEASES_PATH };
export const RELEASES_DESCRIPTION =
  "Release diary for UK Demographics covering model updates, data refreshes, and new features.";

const ENTRIES: ReleaseEntry[] = [
  {
    date: "2026-12-15",
    title: "Scotland's and Northern Ireland's councils: population and age",
    summary: `Each of the 32 council areas of Scotland and the 11 local government districts of Northern Ireland now has a short page of its own and a population pyramid. The page gives ONS's mid-2025 estimate, the population every year from mid-2011 as a chart and a table, the age bands and the median age, with a CSV that names the source table and row of every figure. The pyramid has the same controls as every other: a year slider, comparison with another area and a cohort to follow. The figures are ONS's, from its UK detailed time series (tables MYEB1 and MYEB3, published ${UK_PYRAMID_PUBLISHED_DAY}), produced by National Records of Scotland and the Northern Ireland Statistics and Research Agency; each country's councils add up to ONS's own figure for the country in every year. These councils have no ethnic group, Census or projection figures on this site, and no population change page, and they are not in the council lists, the maps or the comparisons, which cover England and Wales only.`,
    sourceUrl: "https://ukdemographics.co.uk/places/"
  },
  {
    date: "2026-12-15",
    title: "Projected years on the county and region maps, and the site menu on the maps page",
    summary: "The county and region pages now show the White British share projected for 2031 and 2041 by model v8.1, as the national map and the place pages have since model v8.1 was published on 14 December 2026: one map with a switch between the two years, and a table of every council, A to Z, with the Census 2021 share and each projected year's central figure and range. Every projected map says it is a projection, names the model and states the year, inside a dashed frame. The share cards stay on the Census years: a card is an image that travels without its page and does not carry the range. The national map's table now gives each council's range on a projected year. Outside London, ranges built from how far the method missed when it projected 2021 from 2011 held the Census 2021 figure in 80 per cent of councils for 2031; London's boroughs and the later year carry no stated level. The maps page now uses the site's own header, menu, search and footer. Sources: ONS Census 2021, table TS021; UK Demographics model v8.1.",
    sourceUrl: "https://ukdemographics.co.uk/maps/"
  },
  {
    date: "2026-12-15",
    title: "Population pyramids: compare with another area and follow a cohort",
    summary: `Every population pyramid now has two new controls. "Compare with area" draws any other area with a pyramid, a council, England and Wales, the United Kingdom, Great Britain, Scotland or Northern Ireland, as a dashed outline for the year on the slider, each age as a share of that area's own residents, with a table of both; the choice is kept in the page address so it can be shared. It replaces the England and Wales outline checkbox. "Follow a cohort" marks the people born in a span of years and keeps them marked as the years step on, with their number in the year shown and in the first year. The marked people are those of the right ages living in the area each year, mostly but not all the same people, because people move in and out and some die; the 90 and over group cannot be followed. Source: ONS, Population estimates and components of population change, detailed time series 2011 to 2025, table MYEB1 (published ${PYRAMID_PUBLISHED_DAY}), and the UK edition, table MYEB4 (published ${UK_PYRAMID_PUBLISHED_DAY}).`,
    sourceUrl: "https://ukdemographics.co.uk/population-pyramids/"
  },
  {
    date: "2026-12-15",
    title: "Where people moving within the UK come from and go to, for every council",
    summary: "Each council's population change page now shows where moves into it from elsewhere in the UK came from in the year to mid-2025, and where moves out went: by English region, Wales, Scotland and Northern Ireland, and by every council in England and Wales with 100 or more moves both ways together, listed A to Z. The figures are ONS's, Internal migration in England and Wales, tables IM2025-T1 and IM2025-T2 (published 29 July 2026), and the same tables back to the year to mid-2012. Each council has a CSV with its moves by area for every year from mid-2012 and by council for the latest year. For every council and year, ONS's net moves within the UK in these tables agree with the population estimates on the page to within one move.",
    sourceUrl: "https://ukdemographics.co.uk/population-change/"
  },
  {
    date: V81_PUBLISH_DATE,
    title: "Model v8.1: every council projected by one model, with ranges from a back-test",
    summary: "The ethnic projections are now model v8.1, which projects all 318 councils in England and Wales, 296 in England and 22 in Wales, from one run. Model v8.0 projected 269 of them and carried the other 49 from an earlier run that its code could not reproduce: the 22 Welsh councils, councils whose 2021 Census figures are suppressed and councils whose code changed after 2011. Those 49 move most, because they are projected for the first time with the published settings: their 2051 White British share rises in 42 of them, and the median change across all 49 is 9.2 points, against a median change of 0.6 points either way for the other 269. Each council's population is now held by sex and single year of age to this site's control totals, built from ONS mid-year estimates, ONS and Welsh Government projections and the ONS 2024-based national projection for England, in place of one total a year. The 80 and 95 per cent simulation bands are withdrawn. They came from rerunning one model with a small fixed noise on its ratios, so they measured how far runs of one model disagreed, not how far the model misses; rerun on a back-test (200 runs per council), the 95 per cent band held the Census 2021 White British share in 52 per cent of the 318 councils. Place pages now show a range for six groups in 2031 and 2041, built from how far the method missed when it projected 2021 from 2011. Outside London, ranges built that way held the Census 2021 figure in 80 per cent of councils for 2031; the 2041 range assumes the error grows in a straight line, and London's 33 boroughs, which the method missed by more, carry no stated level. No range is given after 2041. The back-test now covers every council: mean absolute error 1.41 percentage points on the White British share, 1.11 outside London and 3.99 in London. It holds each council to its actual 2021 population, so it is a best case; with no such hold, across all 318 councils taken as the 316 areas NEWETHPOP projects, the method missed by 1.46 points. NEWETHPOP missed its White British and Irish group, a different measure that also counts White Irish and Gypsy or Irish Traveller, by 1.73 points on the same areas, by this site's own computation. Two findings are re-headed: Birmingham is projected 16% White British by 2051, not under 15%, and the Blackburn finding names Pendle and Preston following Blackburn with Darwen by 2041, with Burnley between 2051 and 2061. The count of councils projected below half White British by 2051 is 87, not 86. The same-model alternatives are one table on the methodology page. Every changed finding carries a dated correction. Sources: ONS Census 2001, 2011 and 2021; ONS, Estimates of the population for England and Wales, mid-2025 (29 July 2026); ONS 2022-based subnational population projections for England, migration category variant (24 June 2025); ONS 2024-based national population projections for England (28 April 2026); Welsh Government 2022-based local authority population projections (20 November 2025); DfE, Schools, pupils and their characteristics, academic year 2025/26 (4 June 2026).",
    sourceUrl: "https://ukdemographics.co.uk/methodology/"
  },
  {
    date: "2026-12-13",
    title: "Five findings rewritten from the published tables",
    summary: "A check of every finding against its sources found that five had a headline or central claim that did not match them: the family visa income threshold, British emigration, care worker visas, the EU Settlement Scheme and India's place in the migration tables. Each has been rewritten from the publisher's own tables and documents (Home Office immigration system statistics, year ending June 2026; ONS Annual Survey of Hours and Earnings 2024; ONS long-term international migration; Skills for Care 2026) and keeps its address. A dated correction at the top of each piece lists what it said before and what it says now.",
    sourceUrl: "https://ukdemographics.co.uk/findings/"
  },
  {
    date: "2026-12-13",
    title: "Population change for combined authorities and ceremonial counties",
    summary: "New pages show births, deaths, moves to and from the rest of the UK and international migration from mid-2011 to mid-2025 for each of the 15 combined authority and combined county authority areas in ONS's Local Authority District to Combined Authority (December 2026) Lookup in EN, and for 10 ceremonial counties, each with a CSV. Every figure is ONS's council figures from table MYEB3 (ONS, Population estimates and components of population change, detailed time series 2011 to 2025, England and Wales, published 29 July 2026) added together; for each ceremonial county the total equals ONS's own county council row plus the councils outside it. Ceremonial counties are this site's own grouping from the Lieutenancies Act 1997, not an ONS geography. Where two kinds of area have the same councils there is one page naming both: the Lancashire combined county authority page also covers the ceremonial county of Lancashire, whose 14 councils are the 12 of the Lancashire county council area plus Blackburn with Darwen and Blackpool. Eight ceremonial counties have the same councils as their county council area and are shown on its existing page. Indexes are at /places/combined-authorities/ and /places/ceremonial-counties/.",
    sourceUrl: "https://ukdemographics.co.uk/places/combined-authorities/"
  },
  {
    date: "2026-12-13",
    title: "Corrections to fourteen findings after a check of every figure against the data",
    summary: "Every checkable statement in the 21 findings was recomputed from the data file it comes from. Statements that did not match, and that a second source confirmed, are corrected, each with a dated note on the finding. Working and not working by passport: Burnley's UK-passport retired residents are 12,402, 53.2% of the inactive UK-passport population, not 16,297 and 70% (16,297 is every retired resident); residents looking after home or family are 36.2% of Middle East and Asian passport holders, not 23.4%; the table's last column now gives each group's share of its own inactive population (13.0%, 29.1%, 60.8% and 12.1%) in place of figures on two different bases; and the employment gap is 41 points, not 40. Roma and Gypsy or Irish Traveller: Gypsy or Irish Traveller has the highest Census child-woman ratio of any White group, not of any group. NINo registrations over 24 years: a three-quarters share with no source and two school years with no derivation are removed, and Romania and Poland, not Bulgaria, led 2014 to 2019. Fertility by deprivation: the deciles add up to 567,460 births, not 567,412. Fertility rates: 558,194 of the 567,460 births have the mother's ethnicity stated. NEWETHPOP: one bucket's percentage was corrected. Six headlines change. NINo registrations: one third in the post-2020 surge becomes 22% in 2022 to 2025 (22.1% of the summed total). Arab population: the share at least triples by 2051 in 64 of 263 council areas, not 63, and more than triples in 60; Syria (79.2%) and Iraq (37.7%) did not have grant rates of 80% or more from January 2020 to March 2026. Fertility by deprivation: the 1.66 is a ratio of births between the most and least deprived fifths of areas, not births per woman, and the rates quoted are now ONS's own for England in 2024 (total fertility rate 1.42; 93.9 per 1,000 women aged 30 to 34; 7.3 under 20) in place of the site's 1.50, 98.0 and 8.1. Fertility rates: White British 1.31 is a crude rate, births over women aged 15 to 44 times 30, and is labelled so here and in three other findings; academic assumptions of 1.55 and 2.45 that could not be found in the sources cited are removed. Albanian ethnicity: Albania is sixth, not second, by asylum claims and decisions since 2001, and the headline describes Census residents, not asylum seekers. Birmingham: three councils pass half Muslim a decade earlier, so \"first major English city\" is removed. Sentences with no data behind them are removed from the passport, NEWETHPOP, Blackburn and births findings, the Blackburn finding now says a back-test found bands of its kind too narrow, and claims that this site's projections were the first of their kind are replaced by statements of what the model does. Sources: ONS Census 2021 table RM021; ONS Births in England and Wales 2024, linked births Table 8 and birth registrations Tables 1 and 10; DWP Stat-Xplore NINo registrations; Home Office Immigration system statistics, Asy_D01 and Asy_D02; the site's held data files.",
    sourceUrl: "https://ukdemographics.co.uk/findings/"
  },
  {
    date: "2026-12-12",
    title: "Population pyramids for the UK, Great Britain, Scotland and Northern Ireland",
    summary: "Four new pages show the population of the United Kingdom, Great Britain, Scotland and Northern Ireland by single year of age and sex for every year from mid-2011 to mid-2025, from ONS's UK detailed time series (table MYEB4, published 1 October 2026), each with a CSV. The England and Wales figures in that edition match the England and Wales pyramids already on this site exactly, for every council, year, sex and age. Births, deaths and migration are not shown for Scotland, Great Britain or the UK: ONS's published parts for each differ by 100 from the change in population in the years to mid-2012, mid-2017 and mid-2020.",
    sourceUrl: "https://ukdemographics.co.uk/population-pyramids/"
  },
  {
    date: "2026-12-12",
    title: "Constituency population and age at mid-2025, from ONS",
    summary: "Each of the 575 constituency pages in England and Wales now shows the ONS estimate of the people usually living in the seat at 30 June 2025, with the median age and the shares aged 0 to 17, 18 to 64 and 65 and over, beside England and Wales. The figures replace the snapshot the site had estimated from council figures by postcode share. They are from ONS, Population estimates by output areas, electoral, health and other geographies, England and Wales: mid-2025, revised mid-2022 to mid-2024, published 1 December 2026, which ONS publishes for constituencies only on Nomis (dataset PESTOA2021) and classes as official statistics in development. The seats add exactly to the ONS mid-2025 estimates for England and for Wales. The 57 Scottish seats are outside the release and have no population figure; each of their pages now says why. Each constituency CSV now carries the same figures.",
    sourceUrl: "https://ukdemographics.co.uk/constituencies/"
  },
  {
    date: "2026-12-12",
    title: "Correction: projected crossing years in the Blackburn and Birmingham findings",
    summary: "The Blackburn finding gave single years for four Lancashire councils falling below half White British: Blackburn with Darwen 2027, Pendle around 2034, Preston around 2037 and Burnley around 2050. The Birmingham finding repeated Blackburn's 2027 and placed Birmingham's Muslim share passing half in the middle of the 2040s. The model projects 2031, 2041, 2051 and 2061 only, and those years had been read off a straight line drawn between them, which the place pages stopped doing in October 2026. Both findings now give the decade in which the projection first falls below or passes half: Blackburn with Darwen between 2021 and 2031, Pendle and Preston between 2031 and 2041, Burnley between 2041 and 2051, and Birmingham's Muslim share between 2041 and 2051. The Blackburn finding now also says that Burnley's 2051 projection, 49.2%, sits inside the model's own 95% band of 45.6% to 55.2%, and that the cohort-component model gives 55.8% for the same year. No projected share changes. Both findings carry a dated correction.",
    sourceUrl: "https://ukdemographics.co.uk/findings/blackburn-minority-wb-2027/"
  },
  {
    date: "2026-12-12",
    title: "State Pension paid abroad: every year since 1995/96, frozen and uprated, and by country",
    summary: "A new page shows the State Pension DWP paid to people whose address was outside Great Britain or not known: £5,670 million in 2025/26, against £990 million in 1995/96, in the money of each year. It splits each year into frozen pensions and pensions uprated as in the UK, quoting DWP's own definition, and lists every country of residence in 2025/26 in DWP's own order, with no ranking. DWP's 1998/99 figures do not add up (£557 million frozen and £625 million non frozen against a total of £1,184 million) and are shown as printed. All figures are from DWP's State Pension expenditure by country 2025 to 2026, Tables 1a and 2, in the Benefit expenditure and caseload tables 2026, updated 24 November 2026. The figures are money, not a count of people: DWP publishes the number of recipients by country only on Stat-Xplore.",
    sourceUrl: "https://ukdemographics.co.uk/migration/state-pension-paid-abroad/"
  },
  {
    date: "2026-12-12",
    title: "National Insurance number totals are sums of nationality counts, and a correction to the 24-year finding",
    summary: "Every National Insurance number registration total on the site is a sum of DWP's Stat-Xplore counts by nationality. DWP alters each of those counts with random error to protect confidentiality, its methodology note says, so the sum is not DWP's own total: summed that way, the UK had 569,659 registrations in 2025, against the 610,000 DWP gives in National Insurance numbers allocated to adult overseas nationals to December 2025, published 26 February 2026. The national, compare and council pages now say so beside the figures. Each council page also shows a second 2025 count, from DWP's table by age and sex, which is a sum of fewer, larger counts and so differs: for Burnley 611 against 498. The page now says why, in DWP's words: the effect of its random error \"is minimised if the statistic required is found direct from a tabulation rather than from aggregating more finely classified data\" (DWP Stat-Xplore, Data Confidentiality). Correction: the finding on 24 years of registrations said its totals reconcile to DWP's year-end releases within rounding. They do not, and the finding now carries a dated correction. Its shares are marked as shares of the summed total, which would be lower on DWP's total. A second correction fixes four statements in the same finding that did not match the site's own data file. The 2002 to 2019 row said 10,372,055 registrations and 69.4% of the summed total; the yearly sums give 10,784,123 and 72.2%. The claim that 2025 sat at the 90th percentile of the years before 2020 is removed: the summed 2025 total is higher than 4 of those 18 years. The \"17-year mean of 580,000\" is removed, since no run of years in the series averages that. \"Half of the summed 2024 registrations went to 20 local authorities\" now reads: the 20 councils with the most took 199,520 of the 639,072 summed registrations, 31.2%, and it takes 44 councils to reach half. A claim that most of those 20 councils were also among the 20 with the fastest projected White British decline is removed, because the site's projections do not bear it out. Each figure was checked twice, from the site's yearly sums and from the held Stat-Xplore extracts summed cell by cell; DWP prints no calendar year totals for 2002 to 2019 to check them against.",
    sourceUrl: "https://ukdemographics.co.uk/findings/nino-24-year-arc/"
  },
  {
    date: "2026-12-12",
    title: "Correction: an older correction note on the Birmingham finding",
    summary: "The Birmingham finding's correction of 7 September 2026 still said, as if current, that the Muslim majority crossing \"is dated to the middle of the 2040s\". The correction of 12 December 2026 withdrew that dating, because the model projects 2031, 2041, 2051 and 2061 only; so the live page said both. The September note now records that it dated the crossing that way at the time and points to the December correction, which gives the decade, between 2041 and 2051. Its other content, including the Christian share comparison from Census 2021 table TS030, is unchanged. The check that holds findings to the model's projection years now reads correction notes too, and lets a withdrawn year stand only in a sentence that reports what was said.",
    sourceUrl: "https://ukdemographics.co.uk/findings/birmingham-demographic-transformation/"
  },
  {
    date: "2026-12-10",
    title: "Correction: 2024 majorities on 32 constituency pages",
    summary: "The majority over the runner up, in percentage points, was rounded twice: stored to two decimal places and then rounded again to the one place the pages and CSVs show. On 32 constituency pages that put the majority 0.1 points off. It is now worked out from the unrounded vote shares and rounded once. In Ynys Môn, Plaid Cymru's 10,590 votes less the Conservatives' 9,953, of 32,628 valid votes, is a majority of 1.952 points, which rounds to 2.0; the page had shown 1.9 (House of Commons Library general election results, checked against Democracy Club's record of the declarations). The other changes, old value then new: Ashton-under-Lyne 19.1 to 19.2; Ayr, Carrick and Cumnock 10.2 to 10.1; Basildon and Billericay 0.1 to 0.0 (a majority of 20 votes); Bassetlaw 12.8 to 12.9; Birmingham Ladywood 9.3 to 9.4; Broadland and Fakenham 1.4 to 1.5; Bromley and Biggin Hill 0.7 to 0.6; Christchurch 15.8 to 15.7; Derby South 16.1 to 16.0; Earley and Woodley 1.9 to 1.8; Faversham and Mid Kent 3.1 to 3.2; Glasgow West 16.1 to 16.2; Grantham and Bourne 9.8 to 9.7; Guildford 17.4 to 17.5; Ilford South 16.8 to 16.7; Kingston upon Hull East 13.2 to 13.1; Kingswinford and South Staffordshire 13.9 to 14.0; Liverpool Wavertree 41.0 to 40.9; Moray West, Nairn and Strathspey 2.1 to 2.2; Motherwell, Wishaw and Carluke 18.1 to 18.2; North East Fife 31.6 to 31.5; Nottingham East 41.6 to 41.7; Old Bexley and Sidcup 7.5 to 7.4; Ossett and Denby Dale 10.3 to 10.4; South Basildon and East Thurrock 0.3 to 0.2; Southend West and Leigh 4.2 to 4.1; Thornbury and Yate 5.7 to 5.6; Warrington North 22.9 to 23.0; Westmorland and Lonsdale 43.4 to 43.3; Wigan 23.4 to 23.3; Wokingham 15.4 to 15.5. Each new value was checked against the declared votes.",
    sourceUrl: "https://ukdemographics.co.uk/constituencies/ynys-mon/"
  },
  {
    date: "2026-12-10",
    title: "Place pages lead with the latest population estimate, and link to their age and change pages",
    summary: "Each council page's title and search description now start with the council's name and its population at mid-2025 from the ONS mid-year estimates, then the change since mid-2011 and the median age; the Census 2021 ethnicity, religion and country of birth topics follow. Under the figures, a line says mid-2025 is the latest official estimate and when ONS says the next is due. Each council page now links to its own population pyramid and population change pages, and each region and county council area page links to its population change page. Region and county pages open with the mid-2025 total, which is the sum of the councils they cover, and say which councils those are. No figure is new: every one was already on the site.",
    sourceUrl: "https://ukdemographics.co.uk/places/"
  },
  {
    date: "2026-12-10",
    title: "Moves in and out of the UK for every council, region and county council area",
    summary: "Every council population change page now shows moves in from outside the UK and moves out of the UK each year since mid-2011, as counts and for every 1,000 residents, beside the council's region and England and Wales. The nine English regions, Wales and the 21 county council areas gain population change pages of their own, each the exact sum of its whole councils, with a CSV each. A new page at /migration/by-region/ sets every region on one scale. The figures are from ONS table MYEB3, published 29 July 2026, already used on the population change pages; the only figure worked out here is the rate for every 1,000 residents. These are the mid-year estimates of moves, not the ONS net migration figure for the UK, which is on the migration page.",
    sourceUrl: "https://ukdemographics.co.uk/migration/by-region/"
  },
  {
    date: "2026-12-03",
    title: "Estimates of what immigration costs or contributes: every UK study on one page",
    summary: "A new page lists every UK estimate of the net fiscal effect of immigrants for a single year or a span of years, starting with a Home Office study of the year 1999/2000. Each figure is read from the study itself and set beside the same study's figure for the UK-born, with its price basis where the study states one. OBR migration scenarios, HMRC tax receipts by nationality and Home Office asylum spending are shown separately, because they measure different things. Points the documents leave open, such as a price basis a study does not state, are listed on the page rather than settled by assumption.",
    sourceUrl: "https://ukdemographics.co.uk/migration/fiscal-estimates/"
  },
  {
    date: "2026-12-03",
    title: "Money sent abroad from the UK",
    summary: "A new page brings together the official figures on money sent from the UK to other countries: the ONS series for transfers paid abroad and received by UK households, what the State Bank of Pakistan records receiving from the UK, what EU countries record receiving from the UK (Eurostat), and State Pension paid to people living abroad (DWP). Each series is shown in its own currency, with no conversion and no estimate added.",
    sourceUrl: "https://ukdemographics.co.uk/migration/money-sent-abroad/"
  },
  {
    date: "2026-12-03",
    title: "Arrivals and departures: who came to live in the UK and who left",
    summary: "A new page shows long-term arrivals to and departures from the UK by age, sex and broad nationality group, from the ONS long-term international migration estimates, with no model added and no estimate of cost. Alongside are official records by route: for each route of first leave, the share of people still holding valid leave, settled or with leave expired in each later year (worked out from the Home Office Migrant journey report), visa holders' PAYE employment and earnings (Home Office visa holder earnings statistics), and Universal Credit claimants by immigration status (DWP). Leave expired means the permission ended; it does not show that the person left.",
    sourceUrl: "https://ukdemographics.co.uk/migration/arrivals-and-departures/"
  },
  {
    date: "2026-12-03",
    title: "Finding: why the estimates of immigration's lifetime fiscal effect disagree",
    summary: "The Home Office puts the lifetime effect on the public finances of care workers and their adult dependants expected to settle from 2026 to 2030 at minus £10 billion. IPPR puts all skilled workers and their adult dependants expected to settle in the same years at plus £115 billion. Both take their per person values from the same Migration Advisory Committee estimates and apply them to the same Home Office settlement forecast; they differ in which groups they multiply. The finding sets five estimates out on one basis.",
    sourceUrl: "https://ukdemographics.co.uk/findings/fiscal-estimates-one-basis/"
  },
  {
    date: "2026-12-01",
    title: "Net migration for the year to June 2026, and a correction to the reasons table",
    summary: "The net migration page now uses the ONS bulletin Long-term international migration, provisional: year ending June 2026, released 26 November 2026, and its data tables. Net migration was 77,000 in the year to June 2026: 738,000 people arrived to stay and 661,000 left. A year earlier it was 204,000, and the peak was 944,000 in the year to March 2023. ONS now publishes a 90 percent revision interval, 31,000 to 128,000 for the latest figure, which is the range it expects its own later revisions to fall within. It replaces the 95 percent interval published up to May 2026 and ONS says the two cannot be compared. The British figures in this release rest on a 15-month projection, because the tax and benefit records ONS uses for British nationals were not available. A new table gives net migration by nationality: for non-EU+ nationals it fell from 379,000 to 258,000 over the year. Correction: since the page was first published in May 2026, the section headed non-EU+ immigration by reason had shown ONS Table 4a, which covers EU+ visa holders. It now shows Table 4b, the non-EU+ table: of 550,000 non-EU+ nationals who arrived to stay, 257,000 came to study, 135,000 to work and 73,000 claimed asylum. The methodology and sources pages now read the same file as the migration page, so the three cannot disagree.",
    sourceUrl: "https://ukdemographics.co.uk/migration/"
  },
  {
    date: "2026-11-27",
    title: "The latest UK population figure, the ONS provisional estimate for mid-2026, on the national page",
    summary: "The national page now gives the latest official population figure for the whole UK: 69,564,000 people at 30 June 2026, from the ONS statistical bulletin Provisional population estimate for the UK: mid-2026, released 26 November 2026. ONS starts from its mid-2025 estimate of 69,484,000, adds 646,000 births, takes off 643,000 deaths and adds long-term net international migration of 77,000 for the year to 30 June 2026. The figure is provisional and ONS gives each part to the nearest thousand. It covers the UK and has no breakdown by council, age or sex, so no place page changes, and the projections on the national page still cover England and Wales only. ONS aims to publish full mid-2026 estimates, with local authorities, in summer 2027.",
    sourceUrl: "https://ukdemographics.co.uk/national/#uk-latest-estimate"
  },
  {
    date: "2026-11-18",
    title: "Why the population changed: births, deaths and migration for every council",
    summary: `Each council now has a population change page (for example /places/burnley/population-change/). It shows births, deaths, moves within the UK, international migration and the other changes ONS records, and the parts add up exactly to the change in the ONS estimate, for the latest year and for every year since mid-2011. The figures are from ONS table MYEB3, published ${CHANGE_PUBLISHED_DAY}. A hub at /population-change/ lists every council A to Z, and each council has a CSV of the same figures. These are observed estimates: there is no projection and no breakdown by ethnic group.`,
    sourceUrl: "https://ukdemographics.co.uk/population-change/"
  },
  {
    date: "2026-11-15",
    title: "A chart on each dashboard, the latest estimate on /compare/, and a footer that says what is counted",
    summary: "The compare page now leads with the population at mid-2025, the change since mid-2011 and median age, from the ONS mid-year estimates; the Census 2021 count stays and is labelled as such. The regional page charts population change by region, and the pressure, housing and schools pages each chart how many councils fall in each range of the measure the page already tables, with the counts in a table beneath. Those charts name and order no area. The footer on every page said \"No tracking\". Page views are counted, as totals only, by Cloudflare Web Analytics, which sets no cookie; the footer now says so, as the privacy page already did. Constituency pages now head their demographic snapshot as estimated, because it is built from council figures and is not an official constituency figure, and credit the MP photograph to UK Parliament, whose server it loads from.",
    sourceUrl: "https://ukdemographics.co.uk/compare/"
  },
  {
    date: "2026-11-11",
    title: "Postcode lookup described accurately, and phone layout and contrast fixes",
    summary: "The page at /your-area/ said that nothing typed into the search box is sent anywhere. That was wrong. When what you type looks like a postcode, your browser sends it to Postcodes.io to find the council it belongs to, from the search box there and the one on the homepage. The page now says so, and the privacy page has a section on the lookup. This site does not record what is typed, and the lookup itself is unchanged. Separately, the housing and migration pages no longer scroll sideways on a phone, and party names, bar labels and notes that fell below the 4.5 to 1 contrast minimum were corrected.",
    sourceUrl: "https://ukdemographics.co.uk/privacy/#postcode-lookup"
  },
  {
    date: "2026-11-10",
    title: "Population pyramids for every council, mid-2011 to mid-2025",
    summary: `Each council now has a population pyramid (for example /places/burnley/population-pyramid/): population by single year of age and sex for every year from mid-2011 to mid-2025, from ONS table MYEB1, published ${PYRAMID_PUBLISHED_DAY}. The picture is drawn for the latest year with mid-2011 as an outline and reads without script. With script there is a year slider, playback, a share of population view and a comparison outline. A hub at /population-pyramids/ has the England and Wales pyramid and a council finder, and each council has a CSV. These are observed estimates: there is no projection and no breakdown by ethnic group.`,
    sourceUrl: "https://ukdemographics.co.uk/population-pyramids/"
  },
  {
    date: "2026-11-05",
    title: "The latest population estimate first, with density, median age and neighbouring councils",
    summary: `The homepage and every place page now lead with the latest ONS population estimate. The homepage opens on population from mid-2011 to mid-2025 for England and Wales, as the sum of the councils the site covers. On a place page the answer box gives the mid-2025 estimate and the change since mid-2011 before the Census 2021 count, then density (ONS table MYE5) and median age (ONS table MYE6), each with its table and publication date (${MYE5_PUBLISHED}). Place pages also link to the councils that border them, related findings are matched by place, and there is a new page at /about/.`,
    sourceUrl: "https://ukdemographics.co.uk/about/"
  },
  {
    date: "2026-11-04",
    title: "How to cite a place page, and when each section's data was last checked",
    summary: `Every place page now ends with a citation in Harvard form: the site, the year, the page's own title, the editions of the ONS figures behind it (mid-year estimates published ${MYE5_PUBLISHED}, Census 2021 TS021 and Census 2011 KS201EW), the address and a space for the date you read it. A copy button sits beside it, with a link to that place's CSV of the same figures. The line under each section that gives the next update now also says when the publisher's schedule was read. A next update date appears only where the register holds the publisher's schedule page and the date it was read; elsewhere the line reads "${NOT_ANNOUNCED}".`,
    sourceUrl: "https://ukdemographics.co.uk/data/"
  },
  {
    date: "2026-10-14",
    title: "County census pages and regional population maps",
    summary: "New pages cover the 21 English county council areas, with population estimates, both censuses, six ethnic groups and district maps. Ceremonial unitaries are shown separately and excluded from county totals. Census 2021 county figures use the published county row. The accessible reconciliation records every difference from the district sum. Census 2011 and all 15 annual population estimates agree exactly with their district sums. Region pages now carry population and observed census maps. All area lists are A to Z.",
    sourceUrl: "https://ukdemographics.co.uk/places/counties/"
  },
  {
    date: "2026-10-14", title: "Population and census timeline maps",
    summary: "A national map shows population change since 2011 for each year of ONS estimates and ethnic group shares at the 2011 and 2021 censuses. Equal-area hexagons and geographic boundaries use the same figures. Population playback steps through held years; census views show the two censuses or their change, with all six groups beside the map. An alphabetical table remains available throughout.",
    sourceUrl: "https://ukdemographics.co.uk/maps/"
  },
  {
    date: "2026-10-14",
    title: "Map card reuse terms travel with each download",
    summary: "The terms now allow map cards on place pages to be shared unaltered with the site credit visible. The population cards link to those terms in their image metadata, and every downloaded card carries the same wording. The cards have their own reuse terms; the underlying government data remains under the Open Government Licence v3.0.",
    sourceUrl: "https://ukdemographics.co.uk/terms/#cards"
  },
  {
    date: "2026-10-14",
    title: "Area lists shown A to Z",
    summary: "Area lists now use alphabetical order across the homepage, places index, national, regional, schools, housing and exposure pages. The places index keeps its figures and filters, with ordering by area name or region only. Constituencies on place pages also appear A to Z. The national, schools, housing and exposure lists include every area with data instead of a selection ordered by a figure. The underlying figures are unchanged.",
    sourceUrl: "https://ukdemographics.co.uk/places/"
  },
  {
    date: "2026-10-14",
    title: "Crossing below half given as a decade, not a year",
    summary: "Place pages, the homepage and the places index gave a single year in which the White British share was projected to fall below half, such as \"around 2044\". The model projects 2031, 2041, 2051 and 2061 only, and the year was drawn in a straight line between two of them, so it was an assumption rather than model output. Each is now given as the decade between two projection years, such as \"between 2041 and 2051\", and only where both years are inside the area's plausibility horizon. The homepage listed the eight areas soonest to cross, which read as a ranking; it now groups the areas by decade, A to Z. The places index had shown \"not by 2061\" for areas within two model errors of the line and for areas whose later projection years are withheld; those now read n/a or \"not by\" the area's last published year.",
    sourceUrl: "https://ukdemographics.co.uk/places/"
  },
  {
    date: "2026-10-14",
    title: "Shift-share for all 318 councils, and Census 2021 shares as published",
    summary: "Census 2021 shares now use TS021 published counts, and the descriptive share calculation covers all 318 councils using exact predecessor sums for 2011. The national component is -6.1 percentage points. Its counts are sums of local authority rows, which can differ slightly from published national rows. The composition adjustment was previously called an age effect and the residual a migration effect, although neither age nor migration data enters the formula. Those unsupported labels and causal claims have been corrected. Burnley's components round to 80% national trend, 5% composition adjustment and 15% local residual. The finding records both the source and method corrections.",
    sourceUrl: "https://ukdemographics.co.uk/findings/shift-share-what-drives-change/"
  },
  {
    date: "2026-10-14",
    title: "2011 Census figures for the eleven councils formed since 2011",
    summary: "Eleven councils formed after 2011 had no 2011 point in their ethnic group timeline, because the site held their 2021 Census figure where the 2011 one belongs: Bournemouth, Christchurch and Poole; Buckinghamshire; Cumberland; Dorset; East Suffolk; North Northamptonshire; North Yorkshire; Somerset; West Northamptonshire; West Suffolk; and Westmorland and Furness. Each is a merger of whole 2011 districts, so its 2011 figure is now the sum of those districts' counts in Census 2011 table KS201EW: Cumberland's 274,549 residents are Allerdale's 96,422, Carlisle's 107,524 and Copeland's 70,603. Their place pages gain a 2011 point in the timeline and in the composition table, and the 318 areas' 2011 totals now add up to the England and Wales total of 56,075,912 exactly. The SEND finding's rank correlation had counted Bournemouth, Christchurch and Poole and Dorset as having no change in the White British share; with their 2011 figures it is -0.05, not -0.04, across the same 123 authorities, and the finding carries a dated update. The shift-share breakdown still covers the 307 areas with a 2011 Census row of their own; extending it to all 318 follows separately.",
    sourceUrl: "https://ukdemographics.co.uk/places/cumberland/"
  },
  {
    date: "2026-10-12",
    title: "Constituency profiles weighted by postcode share alone",
    summary: "Constituency pages build their White British and foreign-born shares from the local authorities each constituency overlaps. Each authority was weighted by the share of the constituency's postcodes in it multiplied by the whole authority's population, which pulled every split constituency towards its larger authority: Rossendale and Darwen showed 71.5% White British in 2021, weighted towards all of Blackburn with Darwen, and now shows 78.0%. The weight is now the postcode share alone. The 229 constituencies that span more than one authority are recomputed, and 175 of them move by 0.05 points or more on the 2021 share; the 345 inside one authority do not change. These remain authority-level figures apportioned by postcode share, not constituency counts.",
    sourceUrl: "https://ukdemographics.co.uk/constituencies/"
  },
  {
    date: "2026-10-12",
    title: "Six findings corrected after the October data refresh",
    summary: "Every figure in the findings was recomputed from the data files the site now publishes, and six findings carry a dated correction. The adult social care and SEND findings had used a 25-authority file typed in by hand in April 2026 that matched no published table and gave figures for district councils, which run neither service. On DHSC's 2024-25 figures, spend per adult is £687 for Lancashire County Council, which covers eight of the ten councils the adult social care finding compared, so its comparison does not hold. On DfE's 2025/26 figures, pupils with an EHC plan in England rose by 65.4% in five years, not the 42% the SEND finding gave, and growth shows no relationship with demographic change (rank correlation -0.04 across 123 authorities). The births finding had 2024 figures for five local authorities, four national counts and Burnley's split by the mother's region of birth that did not match ONS Tables 1 and 6a; Tower Hamlets, at 65.1%, was not past 70%. The 86-areas and Birmingham findings carry the corrected cohort-component figures, 54.7% and 20.6%, and the 86-areas finding no longer says the two models agree to within half a point. The Blackburn finding corrects a 2011 share and an asylum figure for Preston that matched no Home Office quarter. The adult social care and SEND findings are retitled to say what the published figures show, with the old headlines kept in their corrections.",
    sourceUrl: "https://ukdemographics.co.uk/findings/"
  },
  {
    date: "2026-10-12",
    title: "Two-model spread recomputed after a double count",
    summary: "The cohort-component model behind the two-model comparison on place pages read its population envelope, the ONS 2022-based subnational population projections, twice over: it added each area's \"All ages\" row to the rows for each single year of age, so every target was double the published figure (Burnley in 2031: 199,651 against the file's 99,825). It has been re-run on its own, with the fix and on the same inputs as model v8.0, and only its own fields change: the cohort-component 2051 White British share and its scenario range in 315 of the 318 areas, and the spread computed from them. The Hamilton-Perry projections, which are the headline figures, do not change. Across the 269 areas the current Hamilton-Perry model projects, the median 2051 spread is 6.7 percentage points, not approximately 8; the largest is 25.2, not 32.3; and 8 areas have a spread above 20 points, not 17. The spread changed in 266 of those 269 areas, by a median of 2.1 points and at most 7.1. The comparison is no longer shown for the other 49 areas, which carry projections from an earlier model run: in 28 of them the Hamilton-Perry figure was the cohort-component model's own earlier output, so the comparison set the model against itself. The methodology page now reads these figures from the data.",
    sourceUrl: "https://ukdemographics.co.uk/methodology/#two-models"
  },
  {
    date: "2026-10-12",
    title: "Pupils with an EHC plan corrected: the old count was doubled",
    summary: "Every place page's \"Total EHCPs\" figure was twice the Department for Education's count. Blackburn with Darwen showed 2,768; DfE's 2024/25 figure is 1,384. The script reading DfE's file sen_phase_type_.csv added up every local authority row marked as the total for all phases and all school types, and that file carries two such rows for each authority, one for all schools and one for schools that are not hospital schools, each with the full count. The 132 areas then on the site summed to 649,346, more than DfE's 482,640 for the whole of England. The \"EHCPs / 10k\" rate was built on the doubled count, so it was twice too high as well; five-year growth compared two counts doubled in the same way, so it was right. The section now reads DfE, Special educational needs in England, academic year 2025/26, published 11 June 2026, data set \"Pupils in all schools, by type of SEN provision\", taking only the row for all schools. It shows pupils with an EHC plan and DfE's own percentage of pupils, in place of a rate per 10,000 residents of every age that DfE does not use: Blackburn with Darwen has 1,549 pupils with an EHC plan, 5.2% of pupils, and England 538,547, 6.0%. The 21 county councils, left out of the old file, are back, so district pages now show their county's figures.",
    sourceUrl: "https://explore-education-statistics.service.gov.uk/find-statistics/special-educational-needs-in-england"
  },
  {
    date: "2026-10-12",
    title: "Homepage 2011 White British share corrected to 80.5%",
    summary: "The homepage gave the White British share of England and Wales in 2011 as 80.0%. It weighted each area's 2011 share by its 2021 population, and it counted the eleven authorities created after 2011, whose earliest figure on this site is from the 2021 Census, inside the 2011 figure. Census 2011 table KS201EW gives 45,134,686 White British residents of 56,075,912 in England and Wales, 80.5%, which is the figure the homepage now shows. Both Census years are now summed from Census counts and weighted by their own population; the 2021 figure, 74.4%, does not change.",
    sourceUrl: "https://ukdemographics.co.uk/"
  },
  {
    date: "2026-10-12",
    title: "Shift-share national effect recomputed from the Census",
    summary: "Every place page's shift-share breakdown, and the finding on what drives ethnic change, gave the national effect as -6.4 percentage points. That figure was not computed from the 2011 Census: the site's 2011 population totals were all zero, because the script reading Census table KS201EW did not recognise its \"All usual residents\" row, and the calculation fell back to a typed 80% for 2011. With the real totals, the White British share across the 307 authorities that can be compared on the same boundaries fell from 79.7% in 2011 to 73.5% in 2021 (Census 2011 KS201EW, Census 2021 TS021), a national effect of -6.2 points. The age structure and local components move with it on every page, and Barnsley and Sheffield, whose 2011 figures had left out the Other ethnic group, are recomputed in full: Sheffield's total change is -6.3 points, not -9.5. Coventry's leading component changes from the national trend to the local one. The finding carries a dated correction.",
    sourceUrl: "https://ukdemographics.co.uk/findings/shift-share-what-drives-change/"
  },
  {
    date: "2026-09-07",
    title: "One withholding rule for the counts, and a denominator with them",
    summary: "The homepage and the national page counted areas crossing below a 50% White British share, under a label promising the areas already below it. That is a flow counted as a stock, and it published 60 for 2051 while leaving out Birmingham, Leicester, Luton, Slough, Manchester and 22 others that had passed the threshold before the count began. The place pages also withhold a projected year where a residual Census group runs away past a quarter of the population at several times its 2021 share, so the site was counting Enfield in 2051 while Enfield's own page declined to show 2051 at all. Both rules now apply everywhere: 86 areas below 50% at 2051, across the 312 areas where 2051 is publishable, and 99 at 2061 across 255. The counts carry their denominator, because a count without one invites a comparison against the full 318. This is the figure the site's own finding has published since 13 August 2026. See pull request 58 and commit a9a98f0.",
    sourceUrl: "https://github.com/tompickup23/ukdemographics/pull/58"
  },
  {
    date: "2026-09-07",
    title: "Four findings reconciled to v8.0 data",
    summary: "The findings on Birmingham, the Arab population, Roma and Gypsy or Irish Traveller, and the NEWETHPOP validation were still carrying figures from the model run that the 13 August 2026 recalibration replaced. Every number in them has been re-derived from the data the place pages and the homepage render. Birmingham's projection table now reads 32.8% White British in 2031, 22.9% in 2041 and 9.1% in 2061, the last of those 4.4 points above the figure it replaces, and its 2021 Christian share is 36.2% rather than the raw Census Muslim share it had been crossed with. Six of the eight Arab 2051 shares were re-derived, Ealing to 11.2% and Kingston upon Thames to 4.2%, and the national count is now the Census figure at source: 320,203 people in England, 0.57% of the population, from table TS021. The Roma and Gypsy or Irish Traveller national counts could not be derived from the projection file at all, because 49 of the 318 areas carry no 20-group detail, so they are now Census 2021 TS021 for England and Wales, 100,981 Roma and 67,768 Gypsy or Irish Traveller, 168,749 between them. Swale, at 0.61%, leads the Gypsy or Irish Traveller list it had been missing from. One bucket of the NEWETHPOP accuracy distribution was corrected. The 86-areas finding keeps its count and its table; its national-picture paragraph is regenerated on the site's own weighting at 74.4% in 2021 across all 318 areas and 56.3% by 2051 across the 312 where 2051 is publishable.",
    sourceUrl: "https://ukdemographics.co.uk/findings/"
  },
  {
    date: "2026-09-07",
    title: "Exposure index regenerated, with an observed language input",
    summary: "The exposure index published one component that scored zero for every area. It read a projected growth in non-English speaking that no script in the pipeline writes, so the field was null for all 318 areas, the component contributed nothing, and a score described as five components was in practice four. The site models ethnic group and nothing else, so no honest projection of language exists to put there. The component now reads an observation instead: the share of residents aged 3 and over whose main language is not English, ONS Census 2021 TS029 via NOMIS, multiplied by 1.0 and capped at 20 points, so 20 points is a 20% share. Like the asylum support rate, it is a level rather than a change, and the index page says so. The whole file was regenerated at the same time, because the published scores had been computed on the projection vintage that model v8.0 replaced on 13 August 2026 and on the 320-area map that the Barnsley and Sheffield duplicate-code fix cut to 318. Between the three causes, 98 of the 318 areas move band, all of them upward, and the high exposure band grows from 17 areas to 59. The 42 areas entering that band do so on the language component: it gives them between 7 and 20 points, a median of 17, and not one of them would reach 70 on the other four components alone. Barnsley and Sheffield pick up the asylum support rate they had been scoring zero on, because the Home Office file keys them on codes the model does not use. The place pages also drop an item labelled projected non-English growth, which was the fall in the White British share with its sign reversed and measured nothing about language. See pull request 65.",
    sourceUrl: "https://ukdemographics.co.uk/pressure/"
  },
  {
    date: "2026-05-20",
    title: "Site audit and corrections",
    summary: "Reconciled the NEWETHPOP MAE figures across findings and methodology. National headline figures (White British share 2011 / 2021 / 2051 / 2061) are now computed live from the projection data rather than hard-coded. Added null-safety to per-place stat blocks so missing values render \"n/a\" rather than \"undefined%\". Constituency pages now carry a derived demographic snapshot (White British share, foreign-born share), weighted by postcode share and 2021 population. Removed AI-style writing tells (em-dashes, hype words, shouty caps). Expanded modelling acronyms (WBI, CCR, CWR, TFR, SNPP, IPF, MAE, NEWETHPOP, NINo, EAL, DC2101EW, RM021, TS021 / 22 / 27 / 29) in the glossary. Northern Ireland party colours added to the constituency template. Hardcoded \"of 320\" rank labels now derive from the dataset. Sources page expanded to list DWP Stat-Xplore, NOMIS and ONS births data.",
    sourceUrl: "https://ukdemographics.co.uk"
  },
  {
    date: "2026-05-20",
    title: "Per-place MiniMap (Phase 3)",
    summary: "Place and constituency pages now show a thumbnail map highlighting the focal area against neighbouring boundaries. Local authority maps use the indigo brand colour for the focal; constituency maps use the 2024 General Election winner's party colour.",
    sourceUrl: "https://ukdemographics.co.uk"
  },
  {
    date: "2026-08-13",
    title: "Model v8.0, recalibrated on an out-of-sample test",
    summary: "Cohort change ratios are now shrunk toward the national ratio by cell size and capped at 1.65 growth per decade. Both settings were selected on a new validation that fits ratios on Census 2001 to 2011 and forecasts 2021, scored against the actual Census 2021, so the fitting window never touches the target. On that test the model scores MAE 1.56pp on the White British share with a bias of +0.05pp, against 2.82pp and -2.13pp for the settings it replaces. The previous backcast score of 1.71pp has been withdrawn: it fitted on the same two Censuses it was tested against and was measuring the model's own guardrails, not its accuracy. It also had the direction wrong. The old settings were projecting change too fast, not too slow. Two code fixes land with it: births were being sized off the previous projection step's women for male cohorts, and the stochastic run carried its own separate copy of the ratio construction, which is why confidence bands failed to contain their own point estimate in 71% of area-years. Runaway long-horizon projections fall from 177 area-years to 19.",
    sourceUrl: "https://ukdemographics.co.uk/methodology/"
  },
  {
    date: "2026-05-19",
    title: "Coverage parity (P2)",
    summary: "Added 631 Westminster constituency pages with 2024 General Election results, sitting MPs and Personal Independence Payment claimant counts. Constituency-to-local-authority cross-links use postcode-share weights from the ONS pcon-lookup. Three new findings: 24-year NINo arrivals arc, working-and-not-working by passport group (Census 2021 RM021), and 2024 births by mother's country of birth.",
    sourceUrl: "https://ukdemographics.co.uk"
  },
  {
    date: "2026-04-29",
    title: "Model v7.0",
    summary: "Census 2011 DC2101EW (18 groups, observed) replaces the previous proportional-splitting Census 2011 base, so per-area Hamilton-Perry CCRs now derive from direct Census observations at both ends of the calibration window. DfE School Census 2024/25 independent calibration applied to ages 0-5 (20% damped). Per-area MAE published on the methodology page. Backcast MAE reported at the time as 1.71pp against NEWETHPOP 2.58pp. That comparison was withdrawn on 13 August 2026: the backcast fitted on the same endpoints it was tested against, so it measured the guardrails rather than accuracy. See the v8.0 entry above.",
    sourceUrl: "https://ukdemographics.co.uk"
  },
  {
    date: "2026-04-14",
    title: "UK Demographics launch",
    summary: "Initial release: 320 local authority demographic profiles with ethnic projections to 2061. Hamilton-Perry v6.0 model, 20 ethnic groups, Census-direct base, 1,000 Monte Carlo simulations with sigma 0.02 generating 80% and 95% confidence intervals.",
    sourceUrl: "https://ukdemographics.co.uk"
  }
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Newest first. The sort is stable, so entries that share a date keep the order they
 * were written in.
 */
export const RELEASES: readonly ReleaseEntry[] = [...ENTRIES].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The id of an entry on /releases/, and so the fragment of its permanent address. */
export function releaseAnchor(release: ReleaseEntry): string {
  return `${release.date}-${slugify(release.title)}`;
}

/** The permanent address of one entry: the feed's link and guid. */
export function releaseUrl(release: ReleaseEntry): string {
  return `${buildAbsoluteUrl(RELEASES_PATH)}#${releaseAnchor(release)}`;
}

/**
 * The link shown under an entry on /releases/: the page the entry is about, or the
 * outside source it names. Entries that only point at the homepage get none.
 */
export function releaseLink(release: ReleaseEntry): { href: string; label: string; external: boolean } | null {
  let url: URL;
  try {
    url = new URL(release.sourceUrl);
  } catch {
    return null;
  }
  const site = new URL(SITE_URL);
  if (url.host !== site.host) {
    return { href: url.toString(), label: `Source: ${url.host.replace(/^www\./, "")}`, external: true };
  }
  const path = `${url.pathname}${url.hash}`;
  if (path === "/" || path === "") return null;
  return { href: path, label: `See ${path}`, external: false };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * RSS 2.0 wants RFC 822 dates. Entries carry a day and no time, so each is stamped
 * 09:30 UTC, the hour ONS publishes at, which keeps the order within a day stable.
 */
function rfc822(date: string): string {
  if (!ISO_DATE.test(date)) throw new Error(`Release date is not YYYY-MM-DD: ${date}`);
  return new Date(`${date}T09:30:00Z`).toUTCString();
}

/** /feed.xml: RSS 2.0, one item per release entry, newest first. */
export function buildReleasesFeed(releases: readonly ReleaseEntry[] = RELEASES): string {
  const feedUrl = buildAbsoluteUrl(FEED_PATH);
  const items = releases
    .map((release) => {
      const url = escapeXml(releaseUrl(release));
      return (
        `    <item>\n` +
        `      <title>${escapeXml(release.title)}</title>\n` +
        `      <link>${url}</link>\n` +
        `      <guid isPermaLink="true">${url}</guid>\n` +
        `      <pubDate>${rfc822(release.date)}</pubDate>\n` +
        `      <description>${escapeXml(release.summary)}</description>\n` +
        `    </item>`
      );
    })
    .join("\n");
  const newest = releases[0];

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n` +
    `  <channel>\n` +
    `    <title>${escapeXml(FEED_TITLE)}</title>\n` +
    `    <link>${escapeXml(buildAbsoluteUrl(RELEASES_PATH))}</link>\n` +
    `    <description>${escapeXml(RELEASES_DESCRIPTION)}</description>\n` +
    `    <language>en-GB</language>\n` +
    (newest ? `    <lastBuildDate>${rfc822(newest.date)}</lastBuildDate>\n` : "") +
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />\n` +
    (items ? `${items}\n` : "") +
    `  </channel>\n` +
    `</rss>\n`
  );
}
