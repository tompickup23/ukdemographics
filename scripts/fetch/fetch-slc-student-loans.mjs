/**
 * Fetch the Student Loans Company workbook "Student Loans in England: Financial Year
 * <year> - Tables" (slcsp01<yyyy>.xlsx), which holds Table 3A on borrowers overseas.
 *
 *   node scripts/fetch/fetch-slc-student-loans.mjs [--dry-run]
 *
 * The publication page carries the financial year in its path, so the next edition needs
 * PAGE changed to student-loans-in-england-<yyyy>-to-<yyyy>.
 */
import { fetchGovukAttachment } from "../lib/govuk-attachment.mjs";

const PAGE = "/government/statistics/student-loans-in-england-2025-to-2026";

await fetchGovukAttachment({
  dataset: "slc_student_loans",
  publisher: "Student Loans Company",
  cadence: "annual",
  pagePath: PAGE,
  title: /^Student Loans in England: Financial Year \d{4}-\d{2} .{1,3} Tables$/i,
  note: "Figures are read from Table 3A by scripts/build/build-fiscal-observed-lines.mjs into src/data/live/fiscal-observed-lines.json."
});
