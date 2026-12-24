#!/usr/bin/env python3
"""
Build a national-level NINo × Asylum × Returns bridge.

For each top-N NINo arriving nationality, surface:
  - Claims lodged in 2025 (Asy_D01)
  - Initial-decision grant rate (from asylum-grant-rates.json, lifted from
    asylumstats, Asy_D02-derived, recent-period substantive grant rate
    plus appeal uplift)
  - Returns from the UK in 2025, split into enforced / voluntary /
    refused-entry / port-refusal categories (Ret_D01)

Inputs:
  data/raw/uk_routes/asylum-claims-datasets-<mon>-<yyyy>.xlsx (sheet Data_Asy_D01)
  data/raw/uk_routes/returns-datasets-<mon>-<yyyy>.xlsx (sheet Data_Ret_D01)
  src/data/live/asylum-grant-rates.json (already lifted)
  src/data/live/nino-uk-by-nationality.json (NINo registrations by nationality for the UK,
    each one Stat-Xplore cell) and src/data/live/nino-totals.json (the UK total, one cell).
    Until 24 December 2026 both were summed from the held council by nationality cube.

Output:
  src/data/live/asylum-bridge.json

Dates: the Home Office period and publication dates are read from each workbook's
cover sheet (scripts/lib/source_dates.py), and the NINo period is the latest year ending in
nino-uk-by-nationality.json (the latest four quarters). lastUpdated is the newest of the inputs' dates.

Caveats encoded in the output:
  - The four numbers come from different concepts and should not be
    summed: NINo flow is registrations-to-work; asylum claims are
    protection applications; grant rate is on the SUBSTANTIVE decisions
    cohort (different timing); returns are people removed or departed.
    The bridge surfaces each independently.
  - Asylum claims are by nationality of CLAIMANT, but a single
    individual may also generate a NINo registration AFTER being
    granted leave. There is no per-individual link between datasets;
    the bridge presents aggregates only.
  - Returns include enforced removals AND voluntary departures AND
    port-refusal events. The bridge surfaces each separately so the
    type can be read at a glance.
  - 2025 data is provisional in the latest HO release; back revisions
    in subsequent quarters can move the totals slightly.
"""
import json
from collections import defaultdict
import sys
from pathlib import Path

import pandas as pd

# Release files carry their period in the filename, so the period is resolved rather
# than written here. See scripts/lib/newest_release.py: a pinned filename keeps working
# while reading an older release than the one published.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
from newest_release import newest_release  # noqa: E402
from source_dates import home_office_period, newest, published_date  # noqa: E402
import nino_uk_nationality as nino_uk  # noqa: E402
import nationality_names  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
ASY_XLSX = newest_release(ROOT / "data/raw/uk_routes", "asylum-claims-datasets")
RET_XLSX = newest_release(ROOT / "data/raw/uk_routes", "returns-datasets")
GRANT_RATES = ROOT / "src/data/live/asylum-grant-rates.json"
OUT = ROOT / "src/data/live/asylum-bridge.json"

YEAR = 2025


def load_claims_2025():
    """Total asylum claims by nationality, 2025, applicant type Main+Dep."""
    df = pd.read_excel(ASY_XLSX, engine="openpyxl", sheet_name="Data_Asy_D01", header=1)
    df = df[pd.to_numeric(df["Year"], errors="coerce") == YEAR]
    out = defaultdict(int)
    for _, row in df.iterrows():
        nat = row.get("Nationality")
        claims = row.get("Claims")
        if pd.isna(nat) or pd.isna(claims):
            continue
        try:
            out[str(nat)] += int(claims)
        except (TypeError, ValueError):
            continue
    return dict(out)


def load_returns_2025():
    """Returns 2025 by nationality, split by return-type group."""
    df = pd.read_excel(RET_XLSX, engine="openpyxl", sheet_name="Data_Ret_D01", header=1)
    df = df[pd.to_numeric(df["Year"], errors="coerce") == YEAR]
    out = defaultdict(lambda: defaultdict(int))
    for _, row in df.iterrows():
        nat = row.get("Nationality")
        rtype = row.get("Return type group")
        n = row.get("Number of returns")
        if pd.isna(nat) or pd.isna(rtype) or pd.isna(n):
            continue
        try:
            out[str(nat)][str(rtype)] += int(n)
        except (TypeError, ValueError):
            continue
    return {k: dict(v) for k, v in out.items()}


def load_grant_rates():
    """Look-up: nationality -> grant rate dict from the lifted JSON."""
    g = json.loads(GRANT_RATES.read_text())
    out = {}
    for entry in g.get("leagueTable", []):
        out[entry["nationality"]] = entry
    return out



# Home Office and DWP spell some nationalities differently: the pairs, and the Home
# Office names with no DWP match, are held by hand in
# src/data/lookups/home-office-dwp-nationality-names.json (scripts/lib/nationality_names.py),
# shared with transform_visa_routes.py.
DWP_UNKNOWN = "Other / unknown"


def main():
    # NINo registrations for the latest four quarters (the latest year ending in the
    # extract): each nationality one Stat-Xplore cell (src/data/live/nino-uk-by-nationality.json),
    # the UK total one cell (nino-totals.json).
    nino_key = nino_uk.latest_year_ending()
    nino, nino_rec = nino_uk.uk_by_nationality(nino_key)
    nino_period = nino_uk.phrase(nino_rec)
    nino_retrieved = nino_uk.retrieved()
    claims = load_claims_2025()
    returns = load_returns_2025()
    grant_rates = load_grant_rates()

    # National totals
    total_claims_2025 = sum(claims.values())
    total_returns_2025 = sum(sum(v.values()) for v in returns.values())
    total_returns_by_type = defaultdict(int)
    for nat, types in returns.items():
        for t, n in types.items():
            total_returns_by_type[t] += n

    # Build bridge: top-30 NINo × asylum claims × grant rate × returns
    top_nino = sorted(nino.items(), key=lambda x: -x[1])[:30]
    bridge = []
    dwp_names = set(nino_uk.nationality_names())
    dwp_to_ho = nationality_names.dwp_to_ho_map(set(claims) | set(returns), dwp_names)
    for nino_name, nino_count in top_nino:
        if nino_name == DWP_UNKNOWN:
            continue
        ho_name = dwp_to_ho.get(nino_name, nino_name)
        c = claims.get(ho_name, 0)
        r = returns.get(ho_name, {})
        gr = grant_rates.get(ho_name, {})
        bridge.append({
            "country": nino_name,
            "ninoFlowRollingYear_UK": nino_count,
            "asylumClaims2025": c,
            "asylumGrantRatePctRecent": gr.get("grantRatePct"),
            "asylumGrantRateIncludingAppealsPct": gr.get("trueGrantRatePct"),
            "appealUpliftPp": gr.get("appealUpliftPp"),
            "asylumClaimsAllTime_total": gr.get("totalDecisions"),
            "returns2025_total": sum(r.values()),
            "returns2025_byType": r,
        })

    # Top-15 by claims and by returns for at-a-glance leaderboards
    top_claims = sorted(claims.items(), key=lambda x: -x[1])[:15]
    top_returns = sorted(
        ((nat, sum(v.values())) for nat, v in returns.items()),
        key=lambda x: -x[1],
    )[:15]

    out = {
        "source": (
            f"Home Office Immigration Statistics, {home_office_period(ASY_XLSX)}: "
            "Asy_D01 (claims), Ret_D01 (returns), and asylum-grant-rates.json "
            "(lifted from asylumstats, derived from Asy_D02 with appeal uplift "
            "from FT-IAC outcomes). Joined with DWP Stat-Xplore NINo registrations "
            f"by nationality for the UK, {nino_period}, each one cell "
            "(nino-uk-by-nationality.json), and the UK total from nino-totals.json."
        ),
        # Newest of: the two Home Office workbooks' cover-sheet publication dates, and
        # the retrieval date of the NINo extract (Stat-Xplore carries no release date).
        "lastUpdated": newest(published_date(ASY_XLSX), published_date(RET_XLSX), nino_retrieved),
        "caveat": (
            "Each metric comes from a different concept and they cannot be "
            "summed or netted. NINo flow is who registered to work or claim. "
            "Asylum claims are who applied for protection. Grant rate is on "
            "substantive initial decisions (the cohort being decided in the "
            "recent period, not the same individuals as 2025 claimants). "
            "Returns include enforced removals AND voluntary departures AND "
            "port refusals: three distinct flows, shown separately. The "
            "bridge does not produce a per-individual story; it shows the "
            "aggregate composition of each flow per nationality."
        ),
        "nationalTotals": {
            "asylumClaims2025": total_claims_2025,
            "returns2025": total_returns_2025,
            "returns2025_byType": dict(total_returns_by_type),
            "ninoUk_rollingYearTotal": nino_uk.uk_total(nino_key),
        },
        "topClaimNationalities2025": [
            {"country": n, "claims": c} for n, c in top_claims
        ],
        "topReturnNationalities2025": [
            {"country": n, "returns": c} for n, c in top_returns
        ],
        "bridge": bridge,
    }
    OUT.write_text(json.dumps(out, indent=2))
    print(f"Wrote {OUT}")
    print(f"\nNational totals 2025:")
    print(f"  Asylum claims:     {total_claims_2025:,}")
    print(f"  Returns:           {total_returns_2025:,}")
    for t, n in sorted(total_returns_by_type.items(), key=lambda x: -x[1]):
        print(f"    {t:30s} {n:>7,}")
    print(f"\nTop 10 claim nationalities 2025:")
    for n, c in top_claims[:10]:
        print(f"  {n:30s} {c:>7,}")
    print(f"\nTop 10 return nationalities 2025:")
    for n, c in top_returns[:10]:
        print(f"  {n:30s} {c:>7,}")
    print(f"\nBridge: top 12 NINo nationalities × asylum × returns:")
    print(f"  {'Country':<18s} {'NINo':>8s} {'Claims':>7s} {'Grant%':>7s} {'+Appeals%':>10s} {'Returns':>8s}")
    for r in bridge[:12]:
        gr_pct = r['asylumGrantRatePctRecent']
        gr_app = r['asylumGrantRateIncludingAppealsPct']
        gr_str = f"{gr_pct}%" if gr_pct is not None else "n/a"
        gr_app_str = f"{gr_app}%" if gr_app is not None else "n/a"
        print(
            f"  {r['country']:<18s} "
            f"{r['ninoFlowRollingYear_UK']:>8,} "
            f"{r['asylumClaims2025']:>7,} "
            f"{gr_str:>7s} "
            f"{gr_app_str:>10s} "
            f"{r['returns2025_total']:>8,}"
        )


if __name__ == "__main__":
    main()
