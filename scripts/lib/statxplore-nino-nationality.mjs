/**
 * Request body for scripts/fetch/fetch-nino-uk-nationality.mjs: NINo registrations for the
 * UK by nationality, with no geography, each period one recode item.
 *
 * Why: the site's figures by nationality were sums of Stat-Xplore cells by council,
 * nationality and quarter. DWP alters each cell with random error, and summing hundreds of
 * small altered cells loses count, as it did for the totals (scripts/lib/statxplore-nino-totals.mjs).
 * Asking for the UK with no geography, and for each period as one recode item, makes each
 * nationality's count for a period one cell, altered once.
 */
import { DATABASE, MEASURE, NATIONALITY, QTR_FIELD, QTR_VALUE_PREFIX } from "./statxplore-nino-totals.mjs";

/** The UK by nationality by period: one cell per nationality and period. */
export function ukByNationalityByPeriodBody(groups) {
  return {
    database: DATABASE,
    measures: [MEASURE],
    dimensions: [[NATIONALITY], [QTR_FIELD]],
    recodes: { [QTR_FIELD]: { map: groups.map((g) => g.map((q) => `${QTR_VALUE_PREFIX}${q}`)), total: false } }
  };
}
