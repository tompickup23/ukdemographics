#!/usr/bin/env python3
"""
Arrivals and departures by age and sex, from Tables 7a to 7d of the ONS
long-term international migration workbook.

Input:
  data/raw/ons_ltim/ltim-ye-jun-2026-nov2026publication.xlsx
  (gitignored; the same workbook transform_ons_ltim.py reads)

Output:
  src/data/live/migration-flows.json

Table 7a is British nationals, 7b EU+ visa holders, 7c EU settled status
holders and 7d non-EU+ nationals. Each gives immigration, emigration and net
migration for each half year, for all people, men and women, in seven age bands.
Irish nationals, the third part of EU+ in Table 8, have no age table, so the four
groups here do not add up to all nationalities.

Not read: Tables 3a to 3f, which are by individual nationality, and Tables 4a and
4b. Emigration of non-EU+ nationals by reason is already in ons-ltim.json from
Table 4b, so it is not repeated here.

The title, release date and bulletin link come from the cover sheet through
cover_facts() in transform_ons_ltim.py, and the next release date from that
script's RELEASE_NOTES, so the two files cannot disagree about which release they
hold. Each table's title and header row are checked by text before any value is
read by column position. Periods are written 'YE Jun 26 P' in the workbook; the
P (provisional) and R (revised) markers are kept as fields and the period is
stored without them.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
from source_dates import date_phrase  # noqa: E402
from transform_ons_ltim import (  # noqa: E402
    DATASET_URL,
    RELEASE_NOTES,
    XLSX,
    _expect_header,
    _rows,
    cover_facts,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/data/live/migration-flows.json"

# Output key, sheet, and the phrase its title must contain.
TABLES = [
    ("british", "7a", "of British nationals by age group and sex"),
    ("eu_plus_visa", "7b", "of EU+ visa holding nationals by age group and sex"),
    ("eu_settled", "7c", "of EU settled status nationals by age group and sex"),
    ("non_eu_plus", "7d", "of non-EU+ nationals by age group and sex"),
]

SEXES = [("all", "All"), ("male", "Male"), ("female", "Female")]
AGES = [
    ("all", "All Ages"),
    ("under_16", "Under 16"),
    ("16_24", "16 - 24"),
    ("25_34", "25 - 34"),
    ("35_44", "35 - 44"),
    ("45_54", "45 - 54"),
    ("55_64", "55 - 64"),
    ("65_plus", "65+"),
]
FLOWS = {"immigration", "emigration", "net_migration"}

# Notes on the Notes sheet that apply to these tables: net migration from unrounded
# figures (2), the P and R markers (10), what EU+ is made of (14), why first
# estimates are provisional (20), and the British periods still provisional (22).
NOTES = ["note 2", "note 10", "note 14", "note 20", "note 22"]

PERIOD_RX = re.compile(r"^(YE (?:Mar|Jun|Sep|Dec) \d{2})((?:\s+[PR])*)$")


def _clean(text):
    return " ".join(str(text).split())


def _cell(v, where):
    """A count. Blank or text is missing (None); a number must be whole."""
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    if isinstance(v, (int, float)):
        if float(v) != int(v):
            raise ValueError(f"{where}: {v!r} is not a whole number")
        return int(v)
    return None


def read_notes(wb):
    found = {}
    for row in _rows(wb, "Notes"):
        if row and row[0] and len(row) > 1 and row[1]:
            found[_clean(row[0]).lower()] = _clean(row[1])
    missing = [n for n in NOTES if n not in found]
    if missing:
        raise ValueError(f"Notes sheet: {missing} not found")
    return [found[n] for n in NOTES]


def read_table(wb, sheet, phrase):
    rows = _rows(wb, sheet)
    title = _clean(" ".join(str(rows[i][0]) for i in (0, 1) if rows[i][0]))
    if phrase not in title:
        raise ValueError(f"Table {sheet} is no longer {phrase!r}: {title!r}")
    expected = {0: "Flow", 1: "Period"}
    col = 2
    for _, sex_label in SEXES:
        for _, age_label in AGES:
            expected[col] = f"{sex_label} {age_label}"
            col += 1
    _expect_header(rows, sheet, 6, expected)
    if len(rows[5]) > col and any(c is not None for c in rows[5][col:]):
        raise ValueError(f"Table {sheet}: columns beyond {col} in the header; the layout has changed")

    out = []
    for n, row in enumerate(rows[6:], start=7):
        if not row[0] and not row[1]:
            continue
        flow = _clean(row[0]).lower().replace(" ", "_")
        if flow not in FLOWS:
            raise ValueError(f"Table {sheet} row {n}: unknown flow {row[0]!r}")
        m = PERIOD_RX.match(_clean(row[1]))
        if not m:
            raise ValueError(f"Table {sheet} row {n}: unreadable period {row[1]!r}")
        markers = m.group(2).split()
        col = 2
        for sex, _ in SEXES:
            ages = {}
            for age, _ in AGES:
                ages[age] = _cell(row[col], f"Table {sheet} row {n} column {col}")
                col += 1
            out.append({
                "period": m.group(1),
                "provisional": "P" in markers,
                "revised": "R" in markers,
                "flow": flow,
                "sex": sex,
                "ages": ages,
            })
    if not out:
        raise ValueError(f"Table {sheet}: no rows read")
    return title, out


def main():
    title, released, _, bulletin_url = cover_facts()
    key = released.isoformat()
    if key not in RELEASE_NOTES:
        raise SystemExit(
            f"{XLSX.name} was released {date_phrase(released)} and transform_ons_ltim.py "
            "has no RELEASE_NOTES entry for it. Refresh ons-ltim.json first."
        )

    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    notes = read_notes(wb)
    by_age_sex = {}
    tables = {}
    for group, sheet, phrase in TABLES:
        table_title, rows = read_table(wb, sheet, phrase)
        by_age_sex[group] = rows
        tables[group] = {"table": sheet, "title": table_title}

    out = {
        "source": (
            f"ONS {title} (released {date_phrase(released)}). Tables 7a, 7b, 7c, 7d."
        ),
        "source_title": title,
        "source_url": bulletin_url,
        "dataset_url": DATASET_URL,
        "source_file": {
            "name": XLSX.name,
            "sha256": hashlib.sha256(XLSX.read_bytes()).hexdigest(),
        },
        "release_date": key,
        "next_release": RELEASE_NOTES[key]["next_release"],
        "notes": notes,
        "tables": tables,
        "by_age_sex": by_age_sex,
    }
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {OUT}")
    for group, rows in by_age_sex.items():
        print(f"  {group:13s} {len(rows)} rows, {rows[0]['period']} to {rows[-1]['period']}")


if __name__ == "__main__":
    main()
