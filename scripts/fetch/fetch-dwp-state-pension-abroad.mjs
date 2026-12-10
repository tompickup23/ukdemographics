/**
 * Fetch DWP's "State Pension expenditure by country" table, published with the yearly
 * Benefit expenditure and caseload tables.
 *
 *   node scripts/fetch/fetch-dwp-state-pension-abroad.mjs [--dry-run]
 *
 * The publication page carries the year in its path, so the next edition needs PAGE
 * changed to benefit-expenditure-and-caseload-tables-<year>. Stat-Xplore is not used: it
 * needs a key, and this table is published openly.
 */
import { fetchGovukAttachment } from "../lib/govuk-attachment.mjs";

const PAGE = "/government/publications/benefit-expenditure-and-caseload-tables-2026";

await fetchGovukAttachment({
  dataset: "dwp_state_pension_abroad",
  publisher: "Department for Work and Pensions",
  cadence: "annual",
  pagePath: PAGE,
  title: /^State Pension expenditure by country/i,
  note: "Figures are read from the table by scripts/build/build-fiscal-observed-lines.mjs into src/data/live/fiscal-observed-lines.json."
});
