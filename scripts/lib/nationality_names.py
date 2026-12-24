"""Home Office nationality names joined to DWP's, by one hand-held list.

src/data/lookups/home-office-dwp-nationality-names.json holds the Home Office names
spelt differently from DWP's (one pair each, plainly the same country) and the Home
Office names that match no DWP name. to_dwp() stops on a name in neither list that is
not also a DWP name, so a new Home Office name cannot silently join to 0 registrations.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOOKUP = ROOT / "src/data/lookups/home-office-dwp-nationality-names.json"

_data = json.loads(LOOKUP.read_text())
HO_TO_DWP: dict = _data["homeOfficeToDwp"]
UNMATCHED: dict = _data["unmatched"]


def to_dwp(ho_name: str, dwp_names: set):
    """The DWP name for a Home Office name, or None for one on the unmatched list."""
    if ho_name in UNMATCHED:
        return None
    if ho_name in HO_TO_DWP:
        dwp = HO_TO_DWP[ho_name]
        if dwp not in dwp_names:
            raise RuntimeError(f"{LOOKUP.name}: {ho_name!r} maps to {dwp!r}, which is not a DWP nationality")
        return dwp
    if ho_name in dwp_names:
        return ho_name
    raise RuntimeError(
        f"Home Office nationality {ho_name!r} has no DWP match: add a pair or an unmatched entry to {LOOKUP.relative_to(ROOT)}"
    )


def dwp_to_ho_map(ho_names, dwp_names: set) -> dict:
    """{DWP name: Home Office name} for every Home Office name that matches one; stops on two Home Office names for one DWP name."""
    out = {}
    for ho in ho_names:
        dwp = to_dwp(ho, dwp_names)
        if dwp is None:
            continue
        if dwp in out:
            raise RuntimeError(f"Home Office names {out[dwp]!r} and {ho!r} both match DWP's {dwp!r}")
        out[dwp] = ho
    return out
