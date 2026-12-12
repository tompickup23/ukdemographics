/**
 * Published inputs and published answers for the reconciliation harness (tier A and B).
 * Every value is a figure another body printed, with its source. Nothing here is estimated.
 *
 * Checked against figures_ledger.csv (rows marked verified) and pr186_source_check.md, both
 * in the Reports repo, Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02/.
 */

import type { GroupLine, PublishedTarget, Source, Sourced } from "./types";

const MAC_2025_URL =
  "https://assets.publishing.service.gov.uk/media/6938108633c7ace9c4a41e42/The_Fiscal_Impact_of_Immigration_Final__1_.pdf";

const mac2025 = (locator: string, quoted: string, ledgerRow?: string, sourceCheck?: string): Source => ({
  publisher: "Migration Advisory Committee",
  title: "The Fiscal Impact of Immigration: Static and Dynamic Estimates for the UK",
  locator,
  date: "December 2025",
  url: MAC_2025_URL,
  ledgerRow,
  sourceCheck,
  quoted
});

const macAnnual2025: Source = {
  publisher: "Migration Advisory Committee",
  title: "Migration Advisory Committee (MAC) annual report, 2025",
  locator: "Chapter 1, Table 1.3 'Baseline Net Lifetime Fiscal Impact of SWs and Partner Applicants, 2022/23', row 'H&CW Main Applicant'",
  date: "17 December 2025",
  url: "https://www.gov.uk/government/publications/migration-advisory-committee-annual-report-2025/migration-advisory-committee-mac-annual-report-2025-accessible",
  ledgerRow: "MACAR-01 (Table 1.3 read in raw text)",
  quoted: "H&CW Main Applicant +£54,000 +£5.5bn"
};

const HO_CARE_URL =
  "https://www.gov.uk/government/publications/estimated-lifetime-net-fiscal-costs-for-care-workers-and-their-adult-dependants/estimated-lifetime-net-fiscal-costs-for-care-workers-and-their-adult-dependants";
const hoCare = (locator: string, quoted: string, sourceCheck: string): Source => ({
  publisher: "Home Office",
  title: "Estimated lifetime net fiscal costs for care workers and their adult dependants",
  locator,
  date: "5 March 2026",
  url: HO_CARE_URL,
  ledgerRow: "HO-LT-01",
  sourceCheck,
  quoted
});

const IPPR_URL = "https://www.ippr.org/articles/earned-settlement-decision-time";
const ippr = (locator: string, quoted: string, sourceCheck: string): Source => ({
  publisher: "Institute for Public Policy Research (Morris, M.)",
  title: "Earned settlement: Decision time",
  locator,
  date: "2 November 2026",
  url: IPPR_URL,
  ledgerRow: "IPPR-01",
  sourceCheck,
  quoted
});

const POUNDS_PV = "£ per person, lifetime net fiscal contribution, present value (MAC 2022/23 cohort)";
const PEOPLE = "people expected to settle in 2026 to 2030";

/** MAC per person values. */
export const MAC = {
  skilledWorkerExclHC: {
    value: 689_000,
    unit: POUNDS_PV,
    countOf: "average Skilled Worker main applicant outside Health and Care, 2022/23 cohort",
    source: mac2025("Printed p.31 (PDF p.34)", "the average lifetime contribution is a substantial +£689,000 in present value", "MAC-01", "items 2, 60")
  },
  skilledWorkerExclHCStayers: {
    value: 931_000,
    unit: POUNDS_PV,
    countOf: "Skilled Worker main applicants outside Health and Care who remain in the UK",
    source: mac2025("Printed p.31 (PDF p.34)", "The lifetime net contribution of those who remain in the UK is +£931,000", "MAC-02", "item 65")
  },
  skilledWorkerExclHCLeavers: {
    value: 174_000,
    unit: POUNDS_PV,
    countOf: "Skilled Worker main applicants outside Health and Care who leave",
    source: mac2025("Printed p.31 (PDF p.34)", "whilst it is only +£174,000 for those who leave", "MAC-03", "item 65")
  },
  careWorker: {
    value: -36_000,
    unit: POUNDS_PV,
    countOf: "Health and Care route main applicants working as care workers",
    source: mac2025("Printed p.33 (PDF p.36)", "For care workers, the lifetime contribution is estimated to be -£36,000", "MAC-04", "item 12")
  },
  healthCareMainApplicant: {
    value: 54_000,
    unit: POUNDS_PV,
    countOf: "average Health and Care route main applicant, all occupations",
    source: macAnnual2025
  },
  skilledWorkerExclHCAdultDependant: {
    value: 3_000,
    unit: POUNDS_PV,
    countOf: "adult dependant of a Skilled Worker outside Health and Care",
    source: mac2025(
      "Printed p.34 (text) and p.37, Table 22, baseline row",
      "There average lifetime contributions are +£3,000 and -£67,000 respectively",
      "MAC-10 (notes: baseline +£3,000 and -£67,000)",
      "method note: values repeated in IFS Green Budget, October 2026"
    )
  },
  healthCareAdultDependant: {
    value: -67_000,
    unit: POUNDS_PV,
    countOf: "adult dependant on the Health and Care route",
    source: mac2025("Printed p.37, Table 22, baseline row", "Baseline: 10 pp employment gain +£3,000 -£67,000", "MAC-10 (notes)", "item 15")
  }
} satisfies Record<string, Sourced>;

/** Volumes each body used. */
export const VOLUMES = {
  hoCareWorkers: {
    value: 117_000,
    unit: "people",
    countOf: `care worker main applicants ${PEOPLE}`,
    source: hoCare("Section 2.2 Volume calculations", "189,000 * 62% = 117,000", "item 11")
  },
  hoCareAdultDependants: {
    value: 79_000,
    unit: "people",
    countOf: `adult dependants of care workers ${PEOPLE}`,
    source: hoCare("Section 2.2 Volume calculations", "274,000 * 62% * 47% = 79,000", "item 14")
  },
  ipprSkilledWorkerMain: {
    value: 164_000,
    unit: "people",
    countOf: `Skilled Worker main applicants outside Health and Care ${PEOPLE}`,
    source: ippr("Methodology, paragraph 1", "164,000 skilled worker main applicants (excluding health and care)", "items 20, 22")
  },
  ipprSkilledWorkerAdultDependants: {
    value: 75_000,
    unit: "people",
    countOf: `adult dependants of Skilled Workers outside Health and Care ${PEOPLE}`,
    source: ippr("Methodology, paragraph 1", "75,000 adult dependants expected to settle in 2026-2030", "items 20, 23")
  },
  ipprHealthCareMain: {
    value: 189_000,
    unit: "people",
    countOf: `Health and Care main applicants ${PEOPLE}`,
    source: ippr("Methodology, paragraph 2", "189,000 health and care main applicants", "items 20, 24")
  },
  ipprHealthCareAdultDependants: {
    value: 129_000,
    unit: "people",
    countOf: `Health and Care adult dependants ${PEOPLE}`,
    source: ippr("Methodology, paragraph 2", "129,000 adult dependants expected to settle in 2026-2030", "items 20, 25")
  }
} satisfies Record<string, Sourced>;

/**
 * The Home Office calculation as the note sets it out (section 2.3). The note prints costs as
 * positive "net cost" figures; here they carry the sign of a net fiscal contribution.
 */
export const HOME_OFFICE_LINES: GroupLine[] = [
  { label: "Care workers", people: VOLUMES.hoCareWorkers, perPerson: MAC.careWorker },
  { label: "Adult dependants", people: VOLUMES.hoCareAdultDependants, perPerson: MAC.healthCareAdultDependant }
];

/**
 * IPPR's calculation. IPPR prints the volumes and the line totals, not the per person values;
 * the values below are the MAC values the ledger notes (section 4, item 6) identify.
 */
export const IPPR_LINES: GroupLine[] = [
  { label: "Skilled worker main applicant (excluding health and care)", people: VOLUMES.ipprSkilledWorkerMain, perPerson: MAC.skilledWorkerExclHC },
  { label: "Health and care worker main applicant", people: VOLUMES.ipprHealthCareMain, perPerson: MAC.healthCareMainApplicant },
  { label: "Skilled worker adult dependant (excluding health and care)", people: VOLUMES.ipprSkilledWorkerAdultDependants, perPerson: MAC.skilledWorkerExclHCAdultDependant },
  { label: "Health and care worker adult dependant", people: VOLUMES.ipprHealthCareAdultDependants, perPerson: MAC.healthCareAdultDependant }
];

const POUNDS_TOTAL = "£, lifetime net fiscal contribution of the group";

/** What each body printed. */
export const TARGETS = {
  hoCareWorkers: {
    value: -4.2e9,
    printedStep: 1e8,
    unit: POUNDS_TOTAL,
    countOf: "care workers expected to settle 2026 to 2030",
    source: hoCare("Section 2.3", "117,000 * -£36,000 = £4.2 billion net cost", "item 13")
  },
  hoAdultDependants: {
    value: -5.3e9,
    printedStep: 1e8,
    unit: POUNDS_TOTAL,
    countOf: "adult dependants of care workers expected to settle 2026 to 2030",
    source: hoCare("Section 2.3", "79,000 * -£67,000 = £5.3 billion net cost", "item 16")
  },
  hoTotalTenth: {
    value: -9.5e9,
    printedStep: 1e8,
    unit: POUNDS_TOTAL,
    countOf: "care workers and adult dependants expected to settle 2026 to 2030",
    source: hoCare("Section 2.4 and section 3", "£4.2 billion net cost + £ 5.3 billion net cost = £9.5 billion net cost", "item 17")
  },
  hoTotalBillion: {
    value: -10e9,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "care workers and adult dependants expected to settle 2026 to 2030",
    source: hoCare("Section 3 Conclusions", "estimated at £9.5 billion, or £10 billion to the nearest billion", "items 1, 5, 17")
  },
  ipprSkilledWorkerMain: {
    value: 113e9,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "Skilled Worker main applicants outside Health and Care expected to settle 2026 to 2030",
    source: ippr("Table, row 'Skilled worker main applicant (excluding health and care)', £ billions, 2022/23 prices", "113", "item 22")
  },
  ipprHealthCareMain: {
    value: 10e9,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "Health and Care main applicants expected to settle 2026 to 2030",
    source: ippr("Table, row 'Health and care worker main applicant'", "10", "item 24")
  },
  ipprSkilledWorkerAdultDependants: {
    value: 0,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "Skilled Worker adult dependants expected to settle 2026 to 2030",
    source: ippr("Table, row 'Skilled worker adult dependant (excluding health and care)'", "0", "item 23")
  },
  ipprHealthCareAdultDependants: {
    value: -9e9,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "Health and Care adult dependants expected to settle 2026 to 2030",
    source: ippr("Table, row 'Health and care worker adult dependant'", "-9", "item 25")
  },
  ipprTotal: {
    value: 115e9,
    printedStep: 1e9,
    unit: POUNDS_TOTAL,
    countOf: "all skilled workers, including Health and Care, and adult dependants expected to settle 2026 to 2030",
    source: ippr("Table, row 'Total'; article text", "is roughly £115 billion", "items 1, 6")
  }
} satisfies Record<string, PublishedTarget>;

/** IPPR's own table rows, in the order of IPPR_LINES. */
export const IPPR_LINE_TARGETS: PublishedTarget[] = [
  TARGETS.ipprSkilledWorkerMain,
  TARGETS.ipprHealthCareMain,
  TARGETS.ipprSkilledWorkerAdultDependants,
  TARGETS.ipprHealthCareAdultDependants
];
