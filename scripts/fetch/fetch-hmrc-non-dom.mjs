/**
 * Fetch HMRC's "Statistical tables on non-domiciled taxpayers in the UK" (NONDOMTABLES.ods).
 *
 *   node scripts/fetch/fetch-hmrc-non-dom.mjs [--dry-run]
 *
 * One page holds the series; HMRC replaces the file in place each summer. HMRC says a
 * final update in the current form follows in 2027.
 */
import { fetchGovukAttachment } from "../lib/govuk-attachment.mjs";

await fetchGovukAttachment({
  dataset: "hmrc_non_dom",
  publisher: "HM Revenue and Customs",
  cadence: "annual",
  pagePath: "/government/statistics/statistics-on-non-domiciled-taxpayers-in-the-uk",
  title: /^Statistical tables on non-domiciled taxpayers in the UK$/i,
  note: "Figures are read from the tables by scripts/build/build-fiscal-observed-lines.mjs into src/data/live/fiscal-observed-lines.json."
});
