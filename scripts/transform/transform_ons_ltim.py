#!/usr/bin/env python3
"""
Parse the ONS Long-Term International Migration (LTIM) publication
spreadsheet and emit a clean JSON file holding the time series, the
revisions history, the uncertainty intervals, and the LTIM vs Home
Office visas vs DWP NINo triangulation.

Input:
  data/raw/ons_ltim/ltim-ye-jun-2026-nov2026publication.xlsx
  (gitignored; download it from DATASET_URL below, the newest edition)

Output:
  src/data/live/ons-ltim.json

Table 1 is the trend by nationality. Table 2 holds the uncertainty
intervals. Table 4b is non-EU+ nationals by reason for migration (Table 4a
is EU+ visa holders and is not read). Table 5 is the revisions history
showing how each period's estimate has changed across successive
publications. Tables 6a and 6b are the ONS / Home Office / DWP
triangulation. Table 8 splits EU+ nationals by status.

Nothing about the release is typed here that the workbook can say for itself:
the title, release date and span come from the cover sheet
(scripts/lib/source_dates.py), the latest period and the peak from Table 1,
and the level of the uncertainty intervals from note 3. Every table read by
column position has its header row checked by text first, so a moved column
stops the run.

What the workbook cannot say (the date of the next release, and what is
unusual about this one) sits in RELEASE_NOTES, keyed by release date. A new
workbook has no entry, so the run stops until somebody has read the new
bulletin and written one. To refresh: download the new edition, point XLSX at
it, add its RELEASE_NOTES entry, run, and read the diff.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
from source_dates import cover_match, date_phrase, published_date  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
XLSX = ROOT / "data/raw/ons_ltim/ltim-ye-jun-2026-nov2026publication.xlsx"
OUT = ROOT / "src/data/live/ons-ltim.json"

ONS_MIGRATION = (
    "https://www.ons.gov.uk/peoplepopulationandcommunity/populationandmigration/"
    "internationalmigration/"
)
DATASET_URL = (
    ONS_MIGRATION
    + "datasets/longterminternationalimmigrationemigrationandnetmigrationflowsprovisional"
)
BULLETIN_BASE = ONS_MIGRATION + "bulletins/longterminternationalmigrationprovisional/"

# Facts about one release that are in the bulletin or on the dataset page, not in the
# workbook. Keyed by the release date on the cover sheet, so they cannot be carried
# over to a later workbook by accident.
RELEASE_NOTES = {
    "2026-11-26": {
        # ONS dataset page, "Next release: 27 May 2027", read 1 December 2026.
        "next_release": "2027-05-27",
        "notes": [
            # Bulletin, sections 1 and 6.
            "British figures in this release rest on a projection. The latest "
            "Registration and Population Interaction Database (RAPID) data were not "
            "available, so ONS carried its British estimates forward with a 15-month "
            "projection, longer than it would normally use, and says they are subject "
            "to greater uncertainty than usual.",
            # Bulletin, sections 2 and 6; workbook note 3.
            "The uncertainty intervals changed with this release. For the total, EU+ "
            "and non-EU+ estimates they are now revision-based: the range within which "
            "ONS expects its own later revisions to fall. ONS says they cannot be "
            "compared with the intervals it published up to May 2026.",
            # Workbook cover sheet, "Updates to estimates".
            "ONS revised its EU+ and non-EU+ estimates for the years ending March 2025 "
            "to December 2025. The British estimates for those periods were not revised "
            "and are due their revisions in the next release.",
        ],
    },
}

MONTHS = {"Mar": "March", "Jun": "June", "Sep": "September", "Dec": "December"}


def _int(v):
    """Parse an integer from a cell value; return None for blanks and for text
    such as 'Not published' or 'Not available'."""
    if v is None or v == "":
        return None
    try:
        return int(float(str(v).replace(",", "")))
    except (TypeError, ValueError):
        return None


def _period(v):
    """Canonical 'YE Mmm YY' string, with any P / R suffix kept."""
    if v is None:
        return None
    return str(v).strip()


def _stem(period):
    """'YE Jun 26 P' -> 'YE Jun 26'. P is provisional, R is revised."""
    if not period:
        return period
    return re.sub(r"(\s+[PR])+$", "", period.strip())


def _parts(period):
    """'YE Jun 26 P' -> ('Jun', 2026)."""
    m = re.match(r"^YE (Mar|Jun|Sep|Dec) (\d{2})$", _stem(period))
    if not m:
        raise ValueError(f"unreadable period {period!r}")
    return m.group(1), 2000 + int(m.group(2))


def _long(period):
    """'YE Jun 26 P' -> 'year ending June 2026'."""
    mon, year = _parts(period)
    return f"year ending {MONTHS[mon]} {year}"


def _flow(v):
    return str(v).strip().lower().replace(" ", "_")


def _rows(wb, sheet):
    return [list(r) for r in wb[sheet].iter_rows(values_only=True)]


def _expect_header(rows, sheet, header_row, expected):
    """Stop unless each column of the 1-based header row contains its expected text."""
    header = rows[header_row - 1]
    for col, want in expected.items():
        got = "" if col >= len(header) or header[col] is None else str(header[col])
        if want.lower() not in " ".join(got.split()).lower():
            raise ValueError(
                f"Table {sheet}: column {col} of row {header_row} reads {got!r}, expected "
                f"text containing {want!r}. The layout has changed; check the mapping."
            )


def read_table_1(wb):
    """Table 1: Long-term international migration by flow and nationality."""
    rows = _rows(wb, "1")
    _expect_header(rows, "1", 6, {
        0: "Flow", 1: "Period", 2: "All Nationalities", 3: "British", 4: "EU+", 5: "Non-EU+",
    })
    by_nationality = {"all": [], "british": [], "eu_plus": [], "non_eu_plus": []}
    for row in rows[6:]:
        flow = row[0]
        period = _period(row[1])
        if not flow or not period:
            continue
        rec = {
            "all": _int(row[2]),
            "british": _int(row[3]),
            "eu_plus": _int(row[4]),
            "non_eu_plus": _int(row[5]),
        }
        name = _flow(flow)
        if name not in ("immigration", "emigration", "net_migration"):
            raise ValueError(f"Table 1: unknown flow {flow!r}")
        for k in by_nationality:
            by_nationality[k].append({"period": period, "flow": name, "value": rec[k]})
    return by_nationality


def read_table_2(wb):
    """Table 2: uncertainty intervals, for all nationalities and for each group."""
    rows = _rows(wb, "2")
    _expect_header(rows, "2", 6, {
        0: "Flow", 1: "Period",
        2: "All Nationalities", 3: "All Lower bound", 4: "All Upper bound",
        5: "British", 6: "British Lower bound", 7: "British Upper bound",
        8: "EU+", 9: "EU+ Lower bound", 10: "EU+ Upper bound",
        11: "Non-EU+", 12: "Non-EU+ Lower bound", 13: "Non-EU+ Upper bound",
    })

    def triple(row, start):
        return {
            "estimate": _int(row[start]),
            "lower": _int(row[start + 1]),
            "upper": _int(row[start + 2]),
        }

    out = []
    for row in rows[6:]:
        flow = row[0]
        period = _period(row[1])
        if not flow or not period:
            continue
        out.append({
            "flow": _flow(flow),
            "period": period,
            **triple(row, 2),
            "british": triple(row, 5),
            "eu_plus": triple(row, 8),
            "non_eu_plus": triple(row, 11),
        })
    return out


def read_interval_level(wb):
    """The level of the Table 2 intervals and ONS's own description, from note 3.

    Note 3 gives the level as a percentage in more than one sentence. They must all
    agree: two different levels in one note is a question for a person.
    """
    for row in _rows(wb, "Notes"):
        if row and row[0] and str(row[0]).strip().lower() == "note 3":
            text = " ".join(str(row[1]).split())
            levels = {int(p) for p in re.findall(r"(\d+)%", text)}
            if len(levels) != 1:
                raise ValueError(f"Notes, note 3: expected one interval level, found {sorted(levels)}")
            return levels.pop(), text
    raise ValueError("Notes: note 3 (uncertainty intervals) not found")


def read_table_4b(wb):
    """Table 4b: non-EU+ nationals by reason for migration."""
    rows = _rows(wb, "4b")
    title = " ".join(str(rows[0][0]).split())
    if "non-EU+ nationals by reason" not in title:
        raise ValueError(f"Table 4b is no longer non-EU+ nationals by reason: {title!r}")
    _expect_header(rows, "4b", 6, {
        0: "Flow", 1: "Period", 2: "All reasons",
        3: "All Work Related", 4: "Work: Main applicant", 5: "Work: Dependant",
        6: "All Study Related", 7: "Study: Main applicant", 8: "Study: Dependant",
        9: "Family", 10: "All Humanitarian", 11: "BNO", 12: "Resettlement",
        13: "Ukraine", 14: "Asylum", 15: "Other",
    })
    out = []
    for row in rows[6:]:
        flow = row[0]
        period = _period(row[1])
        if not flow or not period:
            continue
        out.append({
            "flow": _flow(flow),
            "period": period,
            "all_reasons": _int(row[2]),
            "work_all": _int(row[3]),
            "work_main": _int(row[4]),
            "work_dependant": _int(row[5]),
            "study_all": _int(row[6]),
            "study_main": _int(row[7]),
            "study_dependant": _int(row[8]),
            "family": _int(row[9]),
            "humanitarian_all": _int(row[10]),
            "humanitarian_bno": _int(row[11]),
            "humanitarian_resettlement": _int(row[12]),
            "humanitarian_ukraine": _int(row[13]),
            "asylum": _int(row[14]),
            "other": _int(row[15]),
        })
    return out


def read_table_5(wb):
    """Table 5: Revisions to official LTIM estimates across publications."""
    rows = _rows(wb, "5")
    _expect_header(rows, "5", 5, {
        0: "Period", 1: "Publication", 2: "Estimate History",
        3: "Immigration: All", 4: "Immigration: British", 5: "Immigration: EU+",
        6: "Immigration: Non-EU+",
        7: "Emigration: All", 8: "Emigration: British", 9: "Emigration: EU+",
        10: "Emigration: Non-EU+",
        11: "Net migration: All", 12: "Net migration: British", 13: "Net migration: EU+",
        14: "Net migration: Non-EU+",
    })
    out = []
    for row in rows[5:]:
        period = _period(row[0])
        publication = _period(row[1])
        history = row[2]
        if not period or not publication:
            continue
        out.append({
            "period": period,
            "publication": publication,
            "estimate_stage": str(history).split("\n")[0].strip() if history else None,
            "immigration_all": _int(row[3]),
            "immigration_british": _int(row[4]),
            "immigration_eu_plus": _int(row[5]),
            "immigration_non_eu_plus": _int(row[6]),
            "emigration_all": _int(row[7]),
            "emigration_british": _int(row[8]),
            "emigration_eu_plus": _int(row[9]),
            "emigration_non_eu_plus": _int(row[10]),
            "net_migration_all": _int(row[11]),
            "net_migration_british": _int(row[12]),
            "net_migration_eu_plus": _int(row[13]),
            "net_migration_non_eu_plus": _int(row[14]),
        })
    return out


def read_table_6a(wb):
    """Table 6a: EU+ triangulation - LTIM vs Home Office visas vs DWP NINo."""
    rows = _rows(wb, "6a")
    _expect_header(rows, "6a", 5, {
        0: "Period", 1: "EU+ visa holder", 2: "EU+ visas granted",
        3: "National Insurance number", 4: "All EU+",
    })
    out = []
    for row in rows[5:]:
        period = _period(row[0])
        if not period:
            continue
        out.append({
            "period": period,
            "eu_plus_visa_holder_ltim": _int(row[1]),
            "eu_plus_visas_granted_ho": _int(row[2]),
            "eu_plus_nino_allocations": _int(row[3]),
            "all_eu_plus_ltim": _int(row[4]),
        })
    return out


def read_table_6b(wb):
    """Table 6b: Non-EU+ triangulation - LTIM vs Home Office visas vs DWP NINo."""
    rows = _rows(wb, "6b")
    _expect_header(rows, "6b", 5, {
        0: "Period", 1: "Non-EU+ visa holder", 2: "Non-EU+ visas granted",
        3: "National Insurance number",
    })
    out = []
    for row in rows[5:]:
        period = _period(row[0])
        if not period:
            continue
        out.append({
            "period": period,
            "non_eu_plus_visa_holder_ltim": _int(row[1]),
            "non_eu_plus_visas_granted_ho": _int(row[2]),
            "non_eu_plus_nino_allocations": _int(row[3]),
        })
    return out


def read_table_8(wb):
    """Table 8: EU+ nationals by status (Settled Status / Visa Holder / Irish)."""
    rows = _rows(wb, "8")
    _expect_header(rows, "8", 6, {
        0: "Flow", 1: "Period", 2: "All EU+", 3: "EU Settled Status",
        4: "EU+ Visa Holder", 5: "Irish Nationals",
    })
    out = []
    for row in rows[6:]:
        flow = row[0]
        period = _period(row[1])
        if not flow or not period:
            continue
        out.append({
            "flow": _flow(flow),
            "period": period,
            "all_eu_plus": _int(row[2]),
            "eu_settled_status": _int(row[3]),
            "eu_plus_visa_holder": _int(row[4]),
            "irish_nationals": _int(row[5]),
        })
    return out


def compute_headline(by_nationality, uncertainty):
    """The latest period, the same period a year earlier and the peak, all found in
    Table 1 instead of being named here.

    Periods carry suffixes ('YE Jun 26 P', 'YE Jun 25 P R'); matching is on the stem.
    """
    net_all = [r for r in by_nationality["all"] if r["flow"] == "net_migration"]
    latest_period = net_all[-1]["period"]
    mon, year = _parts(latest_period)
    earlier_stem = f"YE {mon} {str(year - 1)[2:]}"
    peak_period = max(net_all, key=lambda r: r["value"] if r["value"] is not None else -1)["period"]

    def value(group, period, flow):
        hits = [
            r["value"] for r in by_nationality[group]
            if _stem(r["period"]) == _stem(period) and r["flow"] == flow
        ]
        if len(hits) != 1:
            raise ValueError(f"Table 1: {len(hits)} rows for {group} {flow} {period}")
        return hits[0]

    def interval(period, flow):
        hits = [
            r for r in uncertainty
            if _stem(r["period"]) == _stem(period) and r["flow"] == flow
        ]
        if len(hits) != 1:
            return None
        r = hits[0]
        if r["estimate"] != value("all", period, flow):
            raise ValueError(f"Table 2 and Table 1 disagree on {flow} {period}")
        return {
            "estimate": r["estimate"], "lower": r["lower"], "upper": r["upper"],
            "british": r["british"], "eu_plus": r["eu_plus"], "non_eu_plus": r["non_eu_plus"],
        }

    def block(period_as_written):
        stem = _stem(period_as_written)
        out = {
            "label": stem,
            "period": period_as_written,
            "period_long": _long(stem),
            "provisional": bool(re.search(r"\sP(\s|$)", period_as_written)),
            "immigration_all": value("all", stem, "immigration"),
            "emigration_all": value("all", stem, "emigration"),
            "net_migration_all": value("all", stem, "net_migration"),
        }
        for group in ("british", "eu_plus", "non_eu_plus"):
            out[group] = {
                flow: value(group, stem, flow)
                for flow in ("immigration", "emigration", "net_migration")
            }
        out["uncertainty"] = {
            flow: interval(stem, flow)
            for flow in ("immigration", "emigration", "net_migration")
        }
        return out

    def as_written(stem):
        hits = [r["period"] for r in net_all if _stem(r["period"]) == stem]
        if len(hits) != 1:
            raise ValueError(f"Table 1: {len(hits)} net migration rows for {stem}")
        return hits[0]

    return {
        "latest": block(latest_period),
        "year_earlier": block(as_written(earlier_stem)),
        "peak": block(peak_period),
    }


_MONTH = "(January|February|March|April|May|June|July|August|September|October|November|December)"


def cover_facts():
    """Publication title, release date and series span, from the cover sheet.

    The cover reads: "Long-term international migration: Year Ending June 2012 to
    Year Ending June 2026", "The data tables in this spreadsheet were originally
    published at 9:30 a.m. on 26 November 2026", and "This spreadsheet is published
    alongside the Office for National Statistics' publication "Long-term
    international migration, provisional: year ending June 2026"".
    """
    title_match = cover_match(
        XLSX,
        r"publication \W?(Long-term international migration, provisional: year ending "
        + _MONTH + r" (\d{4}))",
        "publication title",
    )
    span = cover_match(
        XLSX,
        r"^Long-term international migration: Year Ending " + _MONTH + r" (\d{4}) to Year Ending "
        + _MONTH + r" (\d{4})$",
        "series span in the cover title",
    )
    period_covered = f"YE {span.group(1)[:3]} {span.group(2)} through YE {span.group(3)[:3]} {span.group(4)}"
    # ONS files each bulletin under yearending<month><year>.
    bulletin_url = BULLETIN_BASE + f"yearending{title_match.group(2).lower()}{title_match.group(3)}"
    return title_match.group(1), published_date(XLSX), period_covered, bulletin_url


def main():
    title, released, period_covered, bulletin_url = cover_facts()
    release_key = released.isoformat()
    if release_key not in RELEASE_NOTES:
        raise SystemExit(
            f"{XLSX.name} was released {date_phrase(released)} and RELEASE_NOTES has no entry "
            "for that date. Read the new bulletin and the dataset page, then write one: the "
            "date of the next release, and what is unusual about this release."
        )
    release = RELEASE_NOTES[release_key]

    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)

    by_nationality = read_table_1(wb)
    uncertainty = read_table_2(wb)
    level, level_note = read_interval_level(wb)
    non_eu_by_reason = read_table_4b(wb)
    revisions = read_table_5(wb)
    triangulation_eu = read_table_6a(wb)
    triangulation_non_eu = read_table_6b(wb)
    eu_breakdown = read_table_8(wb)
    headline = compute_headline(by_nationality, uncertainty)

    latest = headline["latest"]
    if _long(latest["label"]) not in title:
        raise SystemExit(
            f"The cover says {title!r} but the last period in Table 1 is {latest['label']}."
        )
    net_interval = latest["uncertainty"]["net_migration"]
    if net_interval is None:
        raise SystemExit(f"Table 2 has no net migration interval for {latest['label']}.")

    out = {
        "source": (
            f"ONS {title} (released {date_phrase(released)}). "
            "Tables 1, 2, 4b, 5, 6a, 6b, 8."
        ),
        "source_title": title,
        "source_url": bulletin_url,
        "dataset_url": DATASET_URL,
        "source_file": {
            "name": XLSX.name,
            "sha256": hashlib.sha256(XLSX.read_bytes()).hexdigest(),
        },
        # Both read from the cover sheet's "originally published at ... on <date>".
        "lastUpdated": release_key,
        "release_date": release_key,
        "next_release": release["next_release"],
        "period_covered": period_covered,
        "release_notes": release["notes"],
        "uncertainty": {
            # Read from note 3 of the workbook.
            "level_percent": level,
            "ons_note": level_note,
        },
        "methodology": (
            "ONS no longer uses the International Passenger Survey (IPS) for current "
            "estimates. Non-EU+ nationals, EU+ visa holders and EU settled status "
            "holders are estimated from Home Office Borders and Immigration data, and "
            "British nationals from the Registration and Population Interaction "
            "Database (RAPID), both from YE June 2021 onwards. Estimates before YE "
            "June 2021 use older methods and are NOT directly comparable to current "
            "figures. British emigration estimates for YE December 2024 moved "
            "from 77,000 (old IPS estimate) to 257,000 (new RAPID estimate), "
            "a 180,000 upward revision driven by the methodology change. "
            "Migration Observatory: the 2024 revision 'results from a change "
            "of methodology, not a change in the underlying trend.'"
        ),
        "caveats": [
            f"The {level} percent interval around the {latest['period_long']} net "
            f"migration estimate of {latest['net_migration_all']:,} is "
            f"{net_interval['lower']:,} to {net_interval['upper']:,}. It is the range "
            "within which ONS expects its own later revisions to fall.",
            "Visa overstayers who do not claim asylum are assumed to have "
            "emigrated in the current method. Irregular migrants who do not "
            "claim asylum are not counted at all.",
            "Provisional estimates are routinely revised; YE Dec 2024 was "
            "revised down by 100,000 (-23 percent) versus its initial estimate "
            "(ONS year ending December 2025 edition, Table 5).",
            "The YE Mar 2023 peak figure (944,000) was itself revised upward "
            "from previously published 906,000. Even historical reference "
            "points are not stable across publications.",
        ],
        "headline": headline,
        "time_series_by_nationality": by_nationality,
        "uncertainty_intervals": uncertainty,
        "non_eu_plus_by_reason": non_eu_by_reason,
        "revisions": revisions,
        "triangulation_eu_plus": triangulation_eu,
        "triangulation_non_eu_plus": triangulation_non_eu,
        "eu_plus_breakdown": eu_breakdown,
    }
    OUT.write_text(json.dumps(out, indent=2) + "\n")
    print(f"Wrote {OUT}")

    def _fmt(v):
        return f"{v:,}" if v is not None else "None"

    print(f"\nHeadline ({latest['label']}, {latest['period_long']}):")
    print(f"  Net migration:  {_fmt(latest['net_migration_all'])}")
    print(f"  Immigration:    {_fmt(latest['immigration_all'])}")
    print(f"  Emigration:     {_fmt(latest['emigration_all'])}")
    print(f"  Non-EU+ net:    {_fmt(latest['non_eu_plus']['net_migration'])}")
    print(f"  British net:    {_fmt(latest['british']['net_migration'])}")
    print(f"  {level} percent interval: {_fmt(net_interval['lower'])} to {_fmt(net_interval['upper'])}")

    y = headline["year_earlier"]
    print(f"\nYear earlier ({y['label']}): net {_fmt(y['net_migration_all'])}")
    p = headline["peak"]
    print(f"Peak ({p['label']}): net {_fmt(p['net_migration_all'])}, immigration {_fmt(p['immigration_all'])}")

    print(f"\nLength of series:")
    for k, rows in by_nationality.items():
        n_periods = len({r["period"] for r in rows})
        print(f"  {k:15s}: {len(rows)} rows, {n_periods} periods")

    print(f"\nRevisions covered ({len(revisions)} entries):")
    for r in revisions:
        print(f"  {r['period']:10s} {r['publication']:8s}  net={_fmt(r['net_migration_all']):>10}  {r['estimate_stage']}")


if __name__ == "__main__":
    main()
