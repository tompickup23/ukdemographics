#!/usr/bin/env python3
"""
NINo registration totals with no nationality split, from the Stat-Xplore extract made by
scripts/fetch/fetch-nino-totals.mjs, into src/data/live/nino-totals.json.

Why: until 23 December 2026 every NINo total on the site was a sum of Stat-Xplore cells
by nationality and quarter. DWP alters each cell with random error, and summing hundreds
of small altered cells loses count (UK 2025: 569,659 against DWP's 610,000). Here each
total is one cell: the fetch asks for each calendar year, and each year ending March, as
one recode item, so DWP returns it perturbed once, as its own annual figures are.

Inputs (git-ignored, data/raw/supplementary/nino-totals/):
  nino-geography-by-period-<from>-<last quarter>.json   every council, Abroad, Unknown
  nino-uk-by-period-<from>-<last quarter>.json          the UK

Refuses to write unless:
  * every period item is the four quarters it should be, in order;
  * the UK is never zero or missing, and no council is zero or missing in every period;
  * in every period the geography rows (councils, Abroad, Unknown) sum to the UK cell
    within ROW_SUM_TOLERANCE, which is the random error of 363 cells, not a gap in
    coverage.

  uv run python scripts/transform/transform_nino_totals.py
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = ROOT / "data/raw/supplementary/nino-totals"
OUT = ROOT / "src/data/live/nino-totals.json"
MANIFEST = ROOT / "data/raw/manifests/dwp_nino_totals.json"

ROW_SUM_TOLERANCE = 100
NOT_COUNCILS = {"XXZZZZZZZ": "abroad", "ZZXXXXXXX": "unknown"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]


def newest(pattern: str) -> Path:
    files = sorted(SRC_DIR.glob(pattern))
    if not files:
        sys.exit(f"ERROR: no {pattern} in {SRC_DIR}; run scripts/fetch/fetch-nino-totals.mjs first")
    return files[-1]


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def quarter_code(label: str) -> str:
    """'Oct-25 to Dec-25' to '202512'."""
    m = re.fullmatch(r"([A-Z][a-z]{2})-(\d{2}) to ([A-Z][a-z]{2})-(\d{2})", label)
    if not m:
        sys.exit(f"ERROR: unrecognised quarter label {label!r}")
    return f"20{m.group(4)}{MONTHS.index(m.group(3)) + 1:02d}"


def periods_of(cube: dict) -> list[dict]:
    """Each recode item of the quarter field: its quarters, checked to run on in order."""
    field = next(f for f in cube["fields"] if "QTR_NAME" in f.get("uri", ""))
    out = []
    for item in field["items"]:
        qs = [quarter_code(l) for l in item["labels"]]
        if len(qs) != 4:
            sys.exit(f"ERROR: period {item['labels']} holds {len(qs)} quarters, not 4")
        for a, b in zip(qs, qs[1:]):
            ya, ma, yb, mb = int(a[:4]), int(a[4:]), int(b[:4]), int(b[4:])
            if (yb * 12 + mb) - (ya * 12 + ma) != 3:
                sys.exit(f"ERROR: period {item['labels']} is not four consecutive quarters")
        end = qs[-1]
        if end.endswith("12") and qs[0].endswith("03") and qs[0][:4] == end[:4]:
            out.append({"kind": "calendar", "key": int(end[:4]), "quarters": qs, "labels": item["labels"]})
        else:
            out.append({"kind": "yearEnding", "key": f"{end[:4]}-{end[4:]}", "quarters": qs, "labels": item["labels"]})
    return out


def values_of(cube: dict) -> list:
    return cube["cubes"][next(iter(cube["cubes"]))]["values"]


def as_count(v, where: str) -> int:
    if not isinstance(v, (int, float)) or v != v:
        sys.exit(f"ERROR: {where} is {v!r}, not a count")
    if v != int(v):
        sys.exit(f"ERROR: {where} is {v}, not a whole number")
    return int(v)


def main() -> int:
    geo_path = newest("nino-geography-by-period-*.json")
    uk_path = newest("nino-uk-by-period-*.json")
    if geo_path.name.replace("geography", "uk") != uk_path.name:
        sys.exit(f"ERROR: {geo_path.name} and {uk_path.name} are not the same extract")
    geo, uk = json.loads(geo_path.read_text()), json.loads(uk_path.read_text())

    periods = periods_of(geo)
    if [p["quarters"] for p in periods] != [p["quarters"] for p in periods_of(uk)]:
        sys.exit("ERROR: the geography and UK extracts hold different periods")
    calendar = [p for p in periods if p["kind"] == "calendar"]
    ending = [p for p in periods if p["kind"] == "yearEnding"]
    years = [p["key"] for p in calendar]
    if years != list(range(years[0], years[-1] + 1)):
        sys.exit(f"ERROR: calendar years are not consecutive: {years}")
    if not ending:
        sys.exit("ERROR: no year ending period in the extract")

    uk_vals = [as_count(v, f"UK {periods[i]['labels']}") for i, v in enumerate(values_of(uk))]
    if any(v <= 0 for v in uk_vals):
        sys.exit("ERROR: a UK total is zero")

    geo_field = next(f for f in geo["fields"] if "UK_COA" in f.get("uri", ""))
    geo_vals = values_of(geo)
    rows = []
    for gi, item in enumerate(geo_field["items"]):
        code = item["uris"][0].split(":")[-1]
        vals = [as_count(geo_vals[gi][pi], f"{code} {periods[pi]['labels']}") for pi in range(len(periods))]
        rows.append({"code": code, "name": item["labels"][0], "values": vals})

    councils = [r for r in rows if r["code"] not in NOT_COUNCILS]
    if len(rows) - len(councils) != len(NOT_COUNCILS):
        sys.exit("ERROR: the Abroad and Unknown rows are not both in the extract")
    for r in councils:
        if not re.fullmatch(r"[ENSW]\d{8}", r["code"]):
            sys.exit(f"ERROR: geography row {r['code']} {r['name']} is not a council code")
        if all(v == 0 for v in r["values"]):
            sys.exit(f"ERROR: {r['code']} {r['name']} is zero in every period")

    checks = []
    for pi, p in enumerate(periods):
        rows_sum = sum(r["values"][pi] for r in rows)
        councils_sum = sum(r["values"][pi] for r in councils)
        diff = rows_sum - uk_vals[pi]
        if abs(diff) > ROW_SUM_TOLERANCE:
            sys.exit(f"ERROR: {p['labels']}: geography rows sum to {rows_sum}, UK cell is {uk_vals[pi]} (gap {diff})")
        checks.append({
            "period": p["key"],
            "uk": uk_vals[pi],
            "councils": councils_sum,
            "abroad": next(r["values"][pi] for r in rows if NOT_COUNCILS.get(r["code"]) == "abroad"),
            "unknown": next(r["values"][pi] for r in rows if NOT_COUNCILS.get(r["code"]) == "unknown"),
            "rowsLessUk": diff,
        })

    def split(vals):
        return [vals[i] for i, p in enumerate(periods) if p["kind"] == "calendar"], {
            p["key"]: vals[i] for i, p in enumerate(periods) if p["kind"] == "yearEnding"
        }

    def ending_label(key: str) -> str:
        y, m = key.split("-")
        return f"year ending {MONTH_NAMES[int(m) - 1]} {y}"

    uk_by_year, uk_ending = split(uk_vals)
    areas = {}
    for r in sorted(councils, key=lambda r: r["code"]):
        by_year, by_ending = split(r["values"])
        areas[r["code"]] = {"areaName": r["name"], "totalByYear": by_year, "yearEnding": by_ending}
    other = {}
    for r in rows:
        if r["code"] in NOT_COUNCILS:
            by_year, by_ending = split(r["values"])
            other[NOT_COUNCILS[r["code"]]] = {"label": r["name"], "totalByYear": by_year, "yearEnding": by_ending}

    retrieved = None
    if MANIFEST.exists():
        attempts = json.loads(MANIFEST.read_text()).get("attempts", [])
        stored = [a for a in attempts if a.get("file_name") == geo_path.name and a.get("blob_sha256") == sha256(geo_path)]
        if stored:
            retrieved = stored[-1]["attempted_at"][:10]
    if retrieved is None:
        sys.exit(f"ERROR: {MANIFEST.name} records no retrieval of {geo_path.name} with its current sha256")

    latest_end = ending[-1]
    out = {
        "source": {
            "publisher": "Department for Work and Pensions",
            "title": "Stat-Xplore, National Insurance number registrations to adult overseas nationals entering the UK",
            "table": "NINo registrations by Local Authority (Geography, residence based, UK) and by quarter of registration, each period one recode item; and the same with no geography",
            "url": "https://stat-xplore.dwp.gov.uk/",
            "edition": f"to {MONTH_NAMES[int(latest_end['quarters'][-1][4:]) - 1]} {latest_end['quarters'][-1][:4]}",
            "retrieved": retrieved,
            "files": [
                {"file": f"data/raw/supplementary/nino-totals/{geo_path.name}", "sha256": sha256(geo_path)},
                {"file": f"data/raw/supplementary/nino-totals/{uk_path.name}", "sha256": sha256(uk_path)},
            ],
        },
        "method": (
            "Each figure is one Stat-Xplore cell: the four quarters of a period are grouped in the request, "
            "so DWP returns the period's registrations as one count, altered once by its random error. "
            "Nothing here is a sum of nationality, age or sex cells."
        ),
        "years": years,
        "yearEnding": [{"key": p["key"], "label": ending_label(p["key"]), "quarters": p["labels"]} for p in ending],
        "uk": {"totalByYear": uk_by_year, "yearEnding": uk_ending},
        "abroad": other["abroad"],
        "unknown": other["unknown"],
        "checks": {
            "rowSumTolerance": ROW_SUM_TOLERANCE,
            "note": "Councils, Abroad and Unknown against the UK cell, each period; the gap is DWP's random error on 363 cells.",
            "periods": checks,
        },
        "areas": areas,
    }
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(f"nino-totals.json: {len(areas)} councils, {years[0]} to {years[-1]} and {', '.join(p['key'] for p in ending)}")
    for c in checks:
        print(f"  {c['period']}: UK {c['uk']:,} councils {c['councils']:,} abroad {c['abroad']:,} unknown {c['unknown']:,} rows less UK {c['rowsLessUk']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
