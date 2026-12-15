import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-05-20",
  title: "Site audit and corrections",
  summary: "Reconciled the NEWETHPOP MAE figures across findings and methodology. National headline figures (White British share 2011 / 2021 / 2051 / 2061) are now computed live from the projection data rather than hard-coded. Added null-safety to per-place stat blocks so missing values render \"n/a\" rather than \"undefined%\". Constituency pages now carry a derived demographic snapshot (White British share, foreign-born share), weighted by postcode share and 2021 population. Removed AI-style writing tells (em-dashes, hype words, shouty caps). Expanded modelling acronyms (WBI, CCR, CWR, TFR, SNPP, IPF, MAE, NEWETHPOP, NINo, EAL, DC2101EW, RM021, TS021 / 22 / 27 / 29) in the glossary. Northern Ireland party colours added to the constituency template. Hardcoded \"of 320\" rank labels now derive from the dataset. Sources page expanded to list DWP Stat-Xplore, NOMIS and ONS births data.",
  sourceUrl: "https://ukdemographics.co.uk"
};

export default entry;
