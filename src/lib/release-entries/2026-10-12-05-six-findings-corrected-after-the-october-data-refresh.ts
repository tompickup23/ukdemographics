import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-10-12",
  title: "Six findings corrected after the October data refresh",
  summary: "Every figure in the findings was recomputed from the data files the site now publishes, and six findings carry a dated correction. The adult social care and SEND findings had used a 25-authority file typed in by hand in April 2026 that matched no published table and gave figures for district councils, which run neither service. On DHSC's 2024-25 figures, spend per adult is £687 for Lancashire County Council, which covers eight of the ten councils the adult social care finding compared, so its comparison does not hold. On DfE's 2025/26 figures, pupils with an EHC plan in England rose by 65.4% in five years, not the 42% the SEND finding gave, and growth shows no relationship with demographic change (rank correlation -0.04 across 123 authorities). The births finding had 2024 figures for five local authorities, four national counts and Burnley's split by the mother's region of birth that did not match ONS Tables 1 and 6a; Tower Hamlets, at 65.1%, was not past 70%. The 86-areas and Birmingham findings carry the corrected cohort-component figures, 54.7% and 20.6%, and the 86-areas finding no longer says the two models agree to within half a point. The Blackburn finding corrects a 2011 share and an asylum figure for Preston that matched no Home Office quarter. The adult social care and SEND findings are retitled to say what the published figures show, with the old headlines kept in their corrections.",
  sourceUrl: "https://ukdemographics.co.uk/findings/"
};

export default entry;
