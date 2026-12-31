/**
 * PCON demographic aggregation.
 *
 * Aggregates local-authority-level demographic data up to Westminster
 * constituency level using the per-LA postcode-share weights stored on
 * each PconEntry. The weight is the share of the constituency's postcodes
 * that fall in that LA, which sums to approximately 1.0 across the
 * constituency's constituent LAs.
 *
 * The aggregation is population-weighted: each LA's contribution is
 * `postcodeShare * laPopulation`, normalised by the sum of weights.
 * This assumes population is uniformly distributed across postcodes
 * within an LA. That assumption breaks down where a constituency takes
 * a high-density urban core of an LA but only a small share of its
 * postcodes (or vice versa). The approximation is good enough for the
 * indicative figures shown on the constituency page but should not be
 * treated as a direct PCON-level Census observation.
 *
 * Source: every figure derives from data already published on the
 * /places/ pages. Numbers shown on /constituencies/ are derived; numbers
 * shown on /places/ are direct.
 */
import { getPconByCode, type PconEntry } from "./pcon-data";
import { getPublicPlaceAreas, type DemographicAreaSummary } from "./site";
import rawProjections from "../data/live/ethnic-projections.json";
import { figureFor } from "./projection-horizon";
import type { ProjectionFiles } from "./uk-projection-types";
import { LIVE_FILES, ukReleaseOn, yearLabel } from "./uk-projections";
import { canonicalAreaCode } from "./area-codes";

const projData = rawProjections as {
  areas: Record<string, {
    current?: { total_population?: number; groups?: { white_british?: number } };
    // Only the observed 2021 share is read. The 2031 to 2051 series is not shown anywhere
    // (tests/no-birthplace-religion-projection.test.ts).
    nativity?: Record<string, { foreignBornPct?: number }>;
  }>;
};

const _publicAreaByCode: Map<string, DemographicAreaSummary> = (() => {
  const m = new Map<string, DemographicAreaSummary>();
  for (const a of getPublicPlaceAreas()) m.set(a.areaCode, a);
  return m;
})();

/**
 * No projected estimate where the councils that still have a figure hold less than this
 * share of the seat (docs/model/UK_RELEASE_CONTRACT.md, section 5). Ashfield is 94.6 per
 * cent of the Ashfield seat by postcodes: with its 2051 stopped, an average would rest on
 * the other 5.4 per cent.
 */
export const LEAST_SEAT_SHARE = 0.5;

export interface PconDemographicsResult {
  totalWeight: number;
  coverageCount: number;
  expectedCount: number;
  wbi2021: number | null;
  wbi2041: number | null;
  wbi2051: number | null;
  foreignBornPct2021: number | null;
  notes: string[];
}

/**
 * Returns null when no constituent LAs have UKD profiles (typically NI,
 * occasionally early-stage data gaps).
 */
export function getPconDemographics(pconCodeOrEntry: string | PconEntry, files: ProjectionFiles = LIVE_FILES): PconDemographicsResult | null {
  const pcon = typeof pconCodeOrEntry === "string" ? getPconByCode(pconCodeOrEntry) : pconCodeOrEntry;
  if (!pcon) return null;

  let totalWeight = 0;
  let wbi2021Acc = 0;
  let wbi2041Acc = 0;
  let wbi2051Acc = 0;
  let fb2021Acc = 0;
  let wbi2021Weight = 0;
  let wbi2041Weight = 0;
  let wbi2051Weight = 0;
  let fb2021Weight = 0;
  let coverageCount = 0;

  for (const la of pcon.constituentLas) {
    // The constituency crosswalk carries the codes ONS reissued for Barnsley
    // and Sheffield in 2025; area records are filed under the codes the Census
    // 2021 model uses. Nine constituencies lose their largest constituent
    // authority if this is not resolved, and the rollup says nothing about it.
    const ladCode = canonicalAreaCode(la.ladCode);
    const area = _publicAreaByCode.get(ladCode);
    if (!area) continue;
    const proj = projData.areas[ladCode];
    // Weight by the share of the constituency's postcodes that fall in this
    // authority, and nothing else. postcodeShare already sums to one across a
    // constituency's authorities, so it stands for the constituency's own
    // population split. Multiplying it by the whole authority's population, as
    // this did until 12 October 2026, weighted a constituency half in Birmingham
    // and half in a district of 100,000 about eleven to one towards Birmingham.
    const weight = la.postcodeShare;
    if (weight <= 0) continue;
    coverageCount++;
    totalWeight += weight;

    // A constituency rollup inherits whatever its constituent LAs carry, so an
    // LA whose projection has diverged would drag the aggregate with it.
    // figureFor gives nothing for a stopped year; because each metric keeps
    // its own weight, the LA simply drops out of that year's average rather
    // than counting as a zero.
    const wb2021 = area.wbiPct2021;
    const wb2041 = figureFor(ladCode, "published", "2041", files)?.white_british;
    const wb2051 = figureFor(ladCode, "published", "2051", files)?.white_british;
    const fb2021 = proj?.nativity?.["2021"]?.foreignBornPct;

    if (wb2021 != null) { wbi2021Acc += wb2021 * weight; wbi2021Weight += weight; }
    if (wb2041 != null) { wbi2041Acc += wb2041 * weight; wbi2041Weight += weight; }
    if (wb2051 != null) { wbi2051Acc += wb2051 * weight; wbi2051Weight += weight; }
    if (fb2021 != null) { fb2021Acc += fb2021 * weight; fb2021Weight += weight; }
  }

  if (coverageCount === 0 || totalWeight === 0) return null;

  const notes: string[] = [];
  const expectedCount = pcon.constituentLas.length;
  if (coverageCount < expectedCount) {
    notes.push(`${expectedCount - coverageCount} of ${expectedCount} constituent local authorities have no UKD profile and are excluded from the aggregate.`);
  }
  const enough = (weight: number) => weight > 0 && weight >= totalWeight * LEAST_SEAT_SHARE;
  if (ukReleaseOn(files) && enough(wbi2051Weight)) {
    notes.push(`2051 is labelled ${yearLabel("2051", files).toLowerCase()}. It is the published figure: what happens if each group keeps growing at the same rate.`);
  }
  if (ukReleaseOn(files) && wbi2051Weight < totalWeight * 0.999) {
    notes.push(enough(wbi2051Weight)
      ? "One or more of the local authorities here have no published figure for 2051, so the estimate rests on the others. Each authority's own page gives the reason."
      : "There is no estimate for 2051: the local authorities that make up more than half of this seat have no published figure for that year. Each authority's own page gives the reason.");
  } else if (enough(wbi2051Weight) && wbi2051Weight < totalWeight * 0.999) {
    notes.push("Some constituent local authorities are excluded from the 2051 figure because their projection diverged. See the methodology.");
  }

  return {
    totalWeight,
    coverageCount,
    expectedCount,
    wbi2021: wbi2021Weight > 0 ? wbi2021Acc / wbi2021Weight : null,
    wbi2041: enough(wbi2041Weight) ? wbi2041Acc / wbi2041Weight : null,
    wbi2051: enough(wbi2051Weight) ? wbi2051Acc / wbi2051Weight : null,
    foreignBornPct2021: fb2021Weight > 0 ? fb2021Acc / fb2021Weight : null,
    notes,
  };
}
