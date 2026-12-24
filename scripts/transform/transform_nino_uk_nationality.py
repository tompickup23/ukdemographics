#!/usr/bin/env python3
"""
NINo registrations for the UK by nationality, each nationality and period one Stat-Xplore
cell, from the extract made by scripts/fetch/fetch-nino-uk-nationality.mjs, into
src/data/live/nino-uk-by-nationality.json.

Why: the UK figures by nationality used to be sums of cells by council, nationality and
quarter (the held nationality cube). DWP alters each cell with random error, so the sums
lost count. Here the request has no geography and groups each period's four quarters into
one recode item, so each count is one cell, altered once.

Input (git-ignored, data/raw/supplementary/nino-totals/):
  nino-uk-nationality-by-period-<from>-<last quarter>.json
and src/data/live/nino-totals.json, for the UK cell of each period.

Refuses to write unless:
  * every period item is four consecutive quarters, and the periods are those of
    nino-totals.json (the same calendar years and years ending);
  * every count is a whole number;
  * in every period the nationalities sum to the UK cell in nino-totals.json within
    ROW_SUM_TOLERANCE (the random error of 235 cells, not a gap in coverage).

  uv run python scripts/transform/transform_nino_uk_nationality.py
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = ROOT / "data/raw/supplementary/nino-totals"
TOTALS = ROOT / "src/data/live/nino-totals.json"
OUT = ROOT / "src/data/live/nino-uk-by-nationality.json"
MANIFEST = ROOT / "data/raw/manifests/dwp_nino_totals.json"

ROW_SUM_TOLERANCE = 100
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August",
               "September", "October", "November", "December"]


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def quarter_code(label: str) -> str:
    m = re.fullmatch(r"([A-Z][a-z]{2})-(\d{2}) to ([A-Z][a-z]{2})-(\d{2})", label)
    if not m:
        sys.exit(f"ERROR: unrecognised quarter label {label!r}")
    return f"20{m.group(4)}{MONTHS.index(m.group(3)) + 1:02d}"


def periods_of(field: dict) -> list[dict]:
    out = []
    for item in field["items"]:
        qs = [quarter_code(l) for l in item["labels"]]
        if len(qs) != 4:
            sys.exit(f"ERROR: period {item['labels']} holds {len(qs)} quarters, not 4")
        for a, b in zip(qs, qs[1:]):
            if (int(b[:4]) * 12 + int(b[4:])) - (int(a[:4]) * 12 + int(a[4:])) != 3:
                sys.exit(f"ERROR: period {item['labels']} is not four consecutive quarters")
        end = qs[-1]
        if end.endswith("12") and qs[0].endswith("03") and qs[0][:4] == end[:4]:
            out.append({"kind": "calendar", "key": end[:4], "label": end[:4], "quarters": item["labels"]})
        else:
            y, m = end[:4], end[4:]
            out.append({"kind": "yearEnding", "key": f"{y}-{m}",
                        "label": f"year ending {MONTH_NAMES[int(m) - 1]} {y}", "quarters": item["labels"]})
    return out


def as_count(v, where: str) -> int:
    if not isinstance(v, (int, float)) or v != v or v != int(v):
        sys.exit(f"ERROR: {where} is {v!r}, not a whole count")
    return int(v)


def main() -> int:
    files = sorted(SRC_DIR.glob("nino-uk-nationality-by-period-*.json"))
    if not files:
        sys.exit(f"ERROR: no extract in {SRC_DIR}; run scripts/fetch/fetch-nino-uk-nationality.mjs first")
    src = files[-1]
    cube = json.loads(src.read_text())
    if any("UK_COA" in f.get("uri", "") for f in cube["fields"]):
        sys.exit("ERROR: the extract has a geography dimension; it must be the UK only")
    nat_field = next(f for f in cube["fields"] if "NEWNAT" in f.get("uri", ""))
    qtr_field = next(f for f in cube["fields"] if "QTR_NAME" in f.get("uri", ""))
    if cube["fields"].index(nat_field) != 0 or cube["fields"].index(qtr_field) != 1:
        sys.exit("ERROR: field order has changed; values are indexed [nationality][period]")
    periods = periods_of(qtr_field)
    values = cube["cubes"][next(iter(cube["cubes"]))]["values"]

    totals = json.loads(TOTALS.read_text())
    uk_cells = {str(y): v for y, v in zip(totals["years"], totals["uk"]["totalByYear"])}
    uk_cells.update(totals["uk"]["yearEnding"])
    if sorted(p["key"] for p in periods) != sorted(uk_cells):
        sys.exit(f"ERROR: periods {[p['key'] for p in periods]} are not those of nino-totals.json {sorted(uk_cells)}")

    nationalities = []
    for ni, item in enumerate(nat_field["items"]):
        code = item["uris"][0].split(":")[-1]
        counts = {p["key"]: as_count(values[ni][pi], f"{item['labels'][0]} {p['key']}") for pi, p in enumerate(periods)}
        nationalities.append({"nationality": item["labels"][0], "code": code, "counts": counts})

    checks = []
    for p in periods:
        s = sum(n["counts"][p["key"]] for n in nationalities)
        gap = s - uk_cells[p["key"]]
        if abs(gap) > ROW_SUM_TOLERANCE:
            sys.exit(f"ERROR: {p['key']}: nationalities sum to {s}, UK cell is {uk_cells[p['key']]} (gap {gap})")
        checks.append({"period": p["key"], "uk": uk_cells[p["key"]], "nationalitiesSum": s, "sumLessUk": gap})

    attempts = json.loads(MANIFEST.read_text()).get("attempts", []) if MANIFEST.exists() else []
    stored = [a for a in attempts if a.get("file_name") == src.name and a.get("blob_sha256") == sha256(src)]
    if not stored:
        sys.exit(f"ERROR: {MANIFEST.name} records no retrieval of {src.name} with its current sha256")
    retrieved = stored[-1]["attempted_at"][:10]

    notes = cube.get("annotationMap", {})
    latest = [p for p in periods if p["kind"] == "yearEnding"][-1]
    out = {
        "source": {
            "publisher": "Department for Work and Pensions",
            "title": "Stat-Xplore, National Insurance number registrations to adult overseas nationals entering the UK",
            "table": "NINo registrations by Nationality and by quarter of registration, each period one recode item, with no geography",
            "url": "https://stat-xplore.dwp.gov.uk/",
            "edition": f"to {latest['label'].replace('year ending ', '')}",
            "retrieved": retrieved,
            "files": [{"file": f"data/raw/supplementary/nino-totals/{src.name}", "sha256": sha256(src)}],
        },
        "method": (
            "Each figure is one Stat-Xplore cell: the UK with no geography, one nationality, and the four "
            "quarters of a period grouped in the request, so DWP returns the count altered once by its random "
            "error. The nationalities of a period need not add up to the UK total in nino-totals.json; the "
            "difference is in checks and is within the random error of the cells."
        ),
        "caveat": (
            "Nationality is the nationality a person gave when they registered for a National Insurance number. "
            "A registration counts a person once, when they first register to work or claim; it is not a count "
            "of arrivals, residents or people in work."
        ),
        "publisherNotes": {k: v for k, v in notes.items() if isinstance(v, str)},
        "periods": periods,
        "checks": checks,
        "nationalities": sorted(nationalities, key=lambda n: n["nationality"]),
    }
    text = json.dumps(out, indent=2, ensure_ascii=False) + "\n"
    if re.search("[\u2013\u2014]", text):
        sys.exit("ERROR: the output holds an en or em dash")
    OUT.write_text(text)
    worst = max(abs(c["sumLessUk"]) for c in checks)
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(nationalities)} nationalities, {len(periods)} periods; largest gap to the UK cell {worst}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
