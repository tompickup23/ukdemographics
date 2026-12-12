/**
 * How a figure is carried from councils to a larger area. One rule per kind of measure,
 * and a refusal where no rule is valid.
 *
 *   count       added up over the area's councils (people, births, registrations).
 *   share       recomputed from the summed numerator and the summed denominator. A share
 *               is never averaged, with or without weights.
 *   median      not derivable from council medians. Use the publisher's figure for the
 *               area, or recompute from a full distribution (single years of age).
 *   service     belongs to the body that provides the service (adult social care, SEND:
 *               the upper-tier council). Shown for that body's area only; never split
 *               down to districts or added across providers into a different service area.
 *   projection  modelled counts are added up by group; if any council's figure is
 *               withheld, the area's figure is withheld.
 *   perturbed   cells the publisher has disturbed for disclosure (National Insurance
 *               registrations by nationality). Do not add cells; use the publisher's total.
 *
 * Where the publisher gives its own figure for the area (ONS county rows), that figure is
 * the one to show, with the sum of councils beside it as a check, as the county pages do.
 *
 * Every function here refuses rather than returns a partial figure: an area with one
 * council missing gets no number, and the reason says which council.
 */
import { canReport } from "./dataset-coverage";
import { getCouncil, siteMembersOf } from "./registry";

export type MeasureKind = "count" | "share" | "median" | "service" | "projection" | "perturbed";

export const AGGREGATION: Record<MeasureKind, { method: "sum" | "ratio" | "publisher-or-distribution" | "provider-area-only" | "sum-unless-withheld" | "publisher-total"; }> = {
  count: { method: "sum" },
  share: { method: "ratio" },
  median: { method: "publisher-or-distribution" },
  service: { method: "provider-area-only" },
  projection: { method: "sum-unless-withheld" },
  perturbed: { method: "publisher-total" }
};

export type Aggregate<T> = { ok: true; value: T; councils: number } | { ok: false; reason: string };

/** A council's value: a finite number, or null or undefined when it has none or it is withheld. */
export type ValueOf = (siteCode: string) => number | null | undefined;

function nameOf(code: string): string {
  return getCouncil(code)?.name ?? code;
}

/**
 * Add a count up over an area. `dataset` is the file the values come from, so coverage is
 * checked before anything is added. `valueOf` is called with the code this site's data
 * files use for each council.
 */
export function sumOver(areaCode: string, dataset: string, valueOf: ValueOf): Aggregate<number> {
  const allowed = canReport(dataset, areaCode);
  if (!allowed.ok) return allowed;
  const members = siteMembersOf(areaCode);
  let total = 0;
  for (const code of members) {
    const v = valueOf(code);
    if (v === null || v === undefined || !Number.isFinite(v)) {
      return { ok: false, reason: `${dataset} has no figure for ${nameOf(code)} (${code}), so no total is given` };
    }
    total += v;
  }
  return { ok: true, value: total, councils: members.length };
}

/**
 * A share or rate for an area: the summed numerator over the summed denominator, times
 * `per` (100 for a percentage, 1,000 for a rate per thousand). Both must come from files
 * that cover the area. The result is not rounded; round once, where it is shown.
 */
export function ratioOver(
  areaCode: string,
  numerator: { dataset: string; valueOf: ValueOf },
  denominator: { dataset: string; valueOf: ValueOf },
  per = 100
): Aggregate<number> {
  const top = sumOver(areaCode, numerator.dataset, numerator.valueOf);
  if (!top.ok) return top;
  const bottom = sumOver(areaCode, denominator.dataset, denominator.valueOf);
  if (!bottom.ok) return bottom;
  if (bottom.value === 0) return { ok: false, reason: "the denominator is zero" };
  return { ok: true, value: (top.value / bottom.value) * per, councils: top.councils };
}
