/**
 * The caution beside a council's Mixed and Other shares after 2041 (December 2026).
 *
 * The one place its wording is held: the place page prints it by the projection chart and
 * /data/ prints it in the notes on the council CSVs. It changes no figure and withholds
 * none; which years a council shows is plausibleThrough() in projection-plausibility.ts,
 * or yearsShown() in projection-horizon.ts once the UK release is on.
 * The reason is set out, with its source, under "Known limitations" on /methodology/.
 *
 * With the release on, the year labels and the words beside the two figures already say that
 * no test reaches these years, so the caution says only what is particular to the two groups.
 */
import { PROJECTION_YEARS } from "./projection-plausibility";
import { ukReleaseOn } from "./uk-projections";

/** The last projected year that carries a range, so the last without this caution. */
export const LAST_RANGED_YEAR = 2041;

export interface LongHorizonCaution {
  years: number[];
  lead: string;
  reason: string;
}

const listYears = (years: number[]) => (years.length < 3 ? years.join(" and ") : `${years.slice(0, -1).join(", ")} and ${years.at(-1)}`);

/** The caution for a council shown to `horizon`, in either figure, or null where nothing after 2041 is shown. */
export function longHorizonCaution(horizon: number | null, twoFigures = ukReleaseOn()): LongHorizonCaution | null {
  if (horizon === null) return null;
  const years = PROJECTION_YEARS.filter((year) => year > LAST_RANGED_YEAR && year <= horizon);
  if (years.length === 0) return null;
  const lead = `Read the Mixed and Other shares for ${listYears(years)} with extra caution.`;
  if (twoFigures) {
    return {
      years,
      lead,
      reason:
        "Each figure carries with it any change from 2011 to 2021 in how people recorded their ethnic group. " +
        "That weighs most on these two groups, and the effect builds with each decade."
    };
  }
  return {
    years,
    lead,
    reason:
      "The model carries the change from 2011 to 2021 forward every decade, including any change in how people recorded their ethnic group. " +
      "That weighs most on these two groups, and the effect builds with each decade."
  };
}
