import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-10-12",
  title: "Pupils with an EHC plan corrected: the old count was doubled",
  summary: "Every place page's \"Total EHCPs\" figure was twice the Department for Education's count. Blackburn with Darwen showed 2,768; DfE's 2024/25 figure is 1,384. The script reading DfE's file sen_phase_type_.csv added up every local authority row marked as the total for all phases and all school types, and that file carries two such rows for each authority, one for all schools and one for schools that are not hospital schools, each with the full count. The 132 areas then on the site summed to 649,346, more than DfE's 482,640 for the whole of England. The \"EHCPs / 10k\" rate was built on the doubled count, so it was twice too high as well; five-year growth compared two counts doubled in the same way, so it was right. The section now reads DfE, Special educational needs in England, academic year 2025/26, published 11 June 2026, data set \"Pupils in all schools, by type of SEN provision\", taking only the row for all schools. It shows pupils with an EHC plan and DfE's own percentage of pupils, in place of a rate per 10,000 residents of every age that DfE does not use: Blackburn with Darwen has 1,549 pupils with an EHC plan, 5.2% of pupils, and England 538,547, 6.0%. The 21 county councils, left out of the old file, are back, so district pages now show their county's figures.",
  sourceUrl: "https://explore-education-statistics.service.gov.uk/find-statistics/special-educational-needs-in-england"
};

export default entry;
