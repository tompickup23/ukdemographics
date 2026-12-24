"""
UK NINo registrations by nationality, each one Stat-Xplore cell, from the committed
src/data/live/nino-uk-by-nationality.json (scripts/transform/transform_nino_uk_nationality.py),
and the UK total for the same period from src/data/live/nino-totals.json.

The transforms that join NINo flow by nationality to other sources read these instead of
summing the held council by nationality by quarter cube, whose sums lose count (DWP alters
every cell with random error).
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BY_NATIONALITY = ROOT / "src/data/live/nino-uk-by-nationality.json"
TOTALS = ROOT / "src/data/live/nino-totals.json"


def _load():
    return json.loads(BY_NATIONALITY.read_text()), json.loads(TOTALS.read_text())


def latest_year_ending() -> str:
    data, _ = _load()
    return [p for p in data["periods"] if p["kind"] == "yearEnding"][-1]["key"]


def latest_calendar_year() -> str:
    data, _ = _load()
    return [p for p in data["periods"] if p["kind"] == "calendar"][-1]["key"]


def retrieved():
    import datetime as dt
    data, _ = _load()
    return dt.date.fromisoformat(data["source"]["retrieved"])


def nationality_names() -> list[str]:
    """Every DWP nationality name in the file, Other / unknown included."""
    data, _ = _load()
    return [n["nationality"] for n in data["nationalities"]]


def uk_by_nationality(period: str) -> tuple[dict[str, int], dict]:
    """({nationality: count}, period record) for a period key: '2025' or '2026-03'."""
    data, _ = _load()
    rec = next((p for p in data["periods"] if p["key"] == str(period)), None)
    if rec is None:
        raise RuntimeError(f"no period {period} in {BY_NATIONALITY.name}")
    return {n["nationality"]: n["counts"][rec["key"]] for n in data["nationalities"]}, rec


def uk_total(period: str) -> int:
    """The UK total for the period: one cell, from nino-totals.json."""
    _, totals = _load()
    if "-" in str(period):
        return totals["uk"]["yearEnding"][str(period)]
    return totals["uk"]["totalByYear"][totals["years"].index(int(period))]


def phrase(rec: dict) -> str:
    """'calendar year 2025' or 'year ending March 2026'."""
    return f"calendar year {rec['key']}" if rec["kind"] == "calendar" else rec["label"]


def source_line(rec: dict) -> str:
    data, _ = _load()
    s = data["source"]
    return (f"{s['publisher']}, {s['title']}, {s['table']}, {phrase(rec)}, "
            f"edition {s['edition']}, retrieved {s['retrieved']}")
