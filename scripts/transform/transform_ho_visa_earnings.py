#!/usr/bin/env python3
"""
Home Office visa holder earnings, employment and Income Tax statistics
-> src/data/live/visa-holder-paye.json.

Reads the workbook named as `current` in data/raw/manifests/ho_visa_earnings.json, as
stored by scripts/fetch/fetch-ho-visa-earnings.mjs, and checks its sha256 against the
manifest. The user guide's GOV.UK content record, stored beside it, supplies the caveat
sentences that are not on the workbook's Notes sheet.

Tables read, by applicant type only, for entry clearance (block 1) and extensions of
stay (block 2):
  ME_EC01 / ME_EXT01    count found to have PAYE earnings, median annual adjusted earnings
  PROP_EC04 / PROP_EXT04 count eligible to earn, proportion found to have PAYE earnings
  IT_EC07 / IT_EXT07    count with a PAYE Income Tax liability, total and median liability

Dropped: the nationality tables (ME/PROP/IT 02, 05, 08) and the industry tables (03, 06,
09). The site works on route and broad nationality group only, and this publication has
no broad group breakdown.

Sheets are found by their table code and columns by header text with the year ending
label, never by position. "[c]" cells (fewer than 25 people, or would reveal such a count)
become null and are named in the record's suppressed_fields. Rows are written in a fixed
order (visa type group as the Notes list them, then subgroup and applicant type
alphabetically), never in the publisher's order, which ranks rows by count.

    uv run --with pandas --with odfpy python scripts/transform/transform_ho_visa_earnings.py
"""
from __future__ import annotations

import hashlib
import html
import json
import re
from datetime import datetime
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data/raw/ho_visa_earnings"
MANIFEST = ROOT / "data/raw/manifests/ho_visa_earnings.json"
OUT = ROOT / "src/data/live/visa-holder-paye.json"

GRANT_TYPES = {
    "entry_clearance": {"ME": "ME_EC01", "PROP": "PROP_EC04", "IT": "IT_EC07"},
    "extension_of_stay": {"ME": "ME_EXT01", "PROP": "PROP_EXT04", "IT": "IT_EXT07"},
}
# Header text (before the year ending label) -> output field, per table.
COLUMNS = {
    "ME": {
        "Count of those found to have PAYE earnings": "count_with_paye_earnings",
        "Median annual earnings": "median_annual_earnings_gbp",
    },
    "PROP": {
        "Count of those eligible to earn": "count_eligible_to_earn",
        "Proportion found to have PAYE earnings": "percent_with_paye_earnings",
    },
    "IT": {
        "Count of those found to have a PAYE Income Tax liability": "count_with_income_tax_liability",
        "Total Income Tax liability": "total_income_tax_liability_gbp_m",
        "Median Income Tax liability": "median_income_tax_liability_gbp",
    },
}
KEY_HEADERS = ["Visa type group", "Visa type subgroup", "Applicant type"]
GROUP_ORDER = ["Work", "Study", "Family"]
SUPPRESSED = "[c]"
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"

# Caveat sentences, each found by a phrase and quoted whole from the named document.
NOTES_CAVEATS = [
    ("paye_only", "do not capture an individual's total income from other sources"),
    ("matching_error", "These statistics are therefore prone to data matching error"),
    ("live_visa_only", "Only PAYE earnings and Income Tax liabilities recorded while the relevant visa"),
    ("unmatched_counted_as_no_earnings", "Individuals whose visa record could not be matched are treated as not having been found"),
    ("proportion_caution", "Statistics on proportions found to have PAYE earnings should be interpreted with caution"),
    ("not_final_liability", "They do not necessarily represent an individual’s final Income Tax liability"),
    ("comparisons_caution", "Comparisons across YE March periods and between visa type subgroups should be made with caution"),
    ("suppression", "The shorthand '[c]' is placed in all cells"),
    ("rounding", "All counts are unrounded"),
    ("not_inflation_adjusted", "are not inflation adjusted"),
    ("tax_not_annualised", "Income Tax liabilities deducted thorough PAYE have not been annually adjusted"),
]
GUIDE_CAVEATS = [
    ("match_rate", "yielded an accepted match to HMRC’s Migrant Worker Scan"),
    ("no_national_insurance", "The figures do not include National Insurance contributions"),
    ("no_self_assessment", "Self Assessment information is not included in the earnings, employment and Income Tax measures"),
    ("unmatched_excluded_from_medians", "Unmatched individuals are excluded from calculations of median earnings"),
    ("switch_detection", "The PAYE earnings and Income Tax liabilities deducted through PAYE of visa holders following a switch", 2),
    ("settlement_not_detected", "Records were not treated in this way to account for those granted indefinite leave to remain", 1),
    ("no_travel_history", "not currently matched to any reliable indicator of visa holder travel history"),
    ("next_release", "The exact date of the next release is to be confirmed"),
]
# From the release's work-related report: the whole paragraph that ends "lower bounds".
REPORT_CAVEATS = [
    ("lower_bound", "Employment figures show the proportion of visa holders found to have PAYE earnings", 3),
]


def fail(msg: str):
    raise SystemExit(f"transform_ho_visa_earnings: {msg}")


def clean(v) -> str:
    return re.sub(r"\s+", " ", str(v)).strip() if v is not None and not (isinstance(v, float) and pd.isna(v)) else ""


def sentences(text: str) -> list[str]:
    """Sentences within each paragraph; paragraphs are separated by newlines."""
    out = []
    for para in text.split("\n"):
        para = re.sub(r"\s+", " ", para).strip()
        out += [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z‘'“(])", para) if s.strip()]
    return out


def quote(text: str, phrase: str, where: str, following: int = 0) -> str:
    """The one sentence containing `phrase`, with `following` sentences after it."""
    all_s = sentences(text)
    hits = [i for i, s in enumerate(all_s) if phrase in s]
    if len(hits) != 1:
        fail(f"{len(hits)} sentences in {where} contain {phrase!r}; expected one")
    return " ".join(all_s[hits[0]: hits[0] + 1 + following])


def value(cell, field: str):
    """Number from one cell, or None for a suppressed cell. Anything else stops the run."""
    if isinstance(cell, str):
        s = cell.strip()
        if s == SUPPRESSED:
            return None
        if field == "percent_with_paye_earnings" and re.fullmatch(r"\d{1,3}%", s):
            return int(s[:-1])
        fail(f"unexpected text {cell!r} in a {field} cell")
    if cell is None or (isinstance(cell, float) and pd.isna(cell)):
        fail(f"empty {field} cell; the publisher marks missing cells [c]")
    if field == "percent_with_paye_earnings":
        # A numeric percentage cell holds a fraction; the publisher presents whole points.
        return int(round(float(cell) * 100)) if float(cell) <= 1 else int(round(float(cell)))
    if field == "total_income_tax_liability_gbp_m":
        return round(float(cell), 2)
    if float(cell) != int(float(cell)):
        fail(f"{field} {cell!r} is not a whole number")
    return int(float(cell))


def read_table(book: dict, code: str, kind: str):
    names = [n for n in book if n.endswith("_" + code)]
    if len(names) != 1:
        fail(f"{len(names)} sheets end in {code}; expected one")
    df = book[names[0]]
    title = clean(df.iat[0, 0])
    head_rows = [i for i in range(min(15, len(df))) if [clean(v) for v in df.iloc[i, :3]] == KEY_HEADERS]
    if len(head_rows) != 1:
        fail(f"{names[0]}: header row with {KEY_HEADERS} not found")
    h = head_rows[0]
    cols = {}
    for j, label in enumerate(df.iloc[h]):
        text = clean(label)
        m = re.match(r"^(.*?) YE (Mar) (\d{4})\b", text)
        if not m:
            continue
        stem, year = m.group(1).strip(), int(m.group(3))
        field = COLUMNS[kind].get(stem)
        if field is None:
            fail(f"{names[0]}: unrecognised column {text!r}")
        cols[(field, year)] = j
    years = sorted({y for _, y in cols})
    for f in COLUMNS[kind].values():
        for y in years:
            if (f, y) not in cols:
                fail(f"{names[0]}: no {f} column for YE March {y}")
    rows = {}
    for i in range(h + 1, len(df)):
        key = tuple(clean(v) for v in df.iloc[i, :3])
        if not all(key):
            if any(key):
                fail(f"{names[0]} row {i + 1}: partly blank key {key}")
            continue
        if key in rows:
            fail(f"{names[0]}: duplicate row {key}")
        rows[key] = {(f, y): df.iat[i, j] for (f, y), j in cols.items()}
    if not rows:
        fail(f"{names[0]}: no data rows")
    return {"sheet": names[0], "title": title, "years": years, "rows": rows}


def main() -> None:
    manifest = json.loads(MANIFEST.read_text())
    cur, guide_cur = manifest.get("current"), manifest.get("guide_current")
    if not cur or not guide_cur:
        fail("the manifest names no current workbook or user guide; run scripts/fetch/fetch-ho-visa-earnings.mjs")
    src = RAW_DIR / cur["fileName"]
    raw = src.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    if sha != cur["fileSha256"]:
        fail(f"{src.name} sha256 {sha} is not the manifest's {cur['fileSha256']}")
    report_cur = manifest.get("report_current")
    if not report_cur:
        fail("the manifest names no work-related report; run scripts/fetch/fetch-ho-visa-earnings.mjs")
    report_raw = (RAW_DIR / report_cur["fileName"]).read_bytes()
    if hashlib.sha256(report_raw).hexdigest() != report_cur["fileSha256"]:
        fail(f"{report_cur['fileName']} sha256 is not the manifest's")
    guide_path = RAW_DIR / guide_cur["fileName"]
    guide_raw = guide_path.read_bytes()
    if hashlib.sha256(guide_raw).hexdigest() != guide_cur["fileSha256"]:
        fail(f"{guide_path.name} sha256 is not the manifest's")

    book = pd.read_excel(src, sheet_name=None, header=None, engine="odf", dtype=object)

    cover = [clean(v) for v in book["Cover"].iloc[:, 0] if clean(v)]
    pub = next((re.match(rf"^Published: (\d{{1,2}} (?:{MONTHS}) \d{{4}})$", c) for c in cover if c.startswith("Published:")), None)
    nxt = next((c.split(":", 1)[1].strip() for c in cover if c.startswith("Next update:")), None)
    if not pub or nxt is None:
        fail("cover sheet has no Published or Next update line")
    release_date = datetime.strptime(pub.group(1), "%d %B %Y").date().isoformat()
    next_release = None
    if not re.fullmatch(r"to be confirmed", nxt, flags=re.I):
        next_release = datetime.strptime(nxt, "%d %B %Y").date().isoformat()

    notes_text = "\n".join(clean(v) for v in book["Notes"].iloc[:, 0] if clean(v))
    guide = json.loads(guide_raw)
    body = re.sub(r"</(p|li|h[1-6]|td|th|div)>|<br\s*/?>", "\n", guide["details"]["body"])
    guide_text = html.unescape(re.sub(r"<[^>]+>", "", body))

    caveats = [{"key": c[0], "source": "Notes sheet of the data tables", "text": quote(notes_text, c[1], "the Notes sheet", *c[2:])} for c in NOTES_CAVEATS]
    caveats += [{"key": c[0], "source": f"{guide['title']} (GOV.UK)", "text": quote(guide_text, c[1], "the user guide", *c[2:])} for c in GUIDE_CAVEATS]
    report = json.loads(report_raw)
    report_body = re.sub(r"</(p|li|h[1-6]|td|th|div)>|<br\s*/?>", "\n", report["details"]["body"])
    report_text = html.unescape(re.sub(r"<[^>]+>", "", report_body))
    lower = [{"key": c[0], "source": f"{report['title']} (GOV.UK)", "text": quote(report_text, c[1], "the work-related report", *c[2:])} for c in REPORT_CAVEATS]
    if not lower[0]["text"].endswith("best interpreted as lower bounds."):
        fail("the work-related report's employment paragraph no longer ends on lower bounds")
    caveats += lower
    for c in caveats:
        if re.search(r"[–—]| - ", c["text"]):
            c["text"] = re.sub(r"\s*[–—]\s*", ", ", c["text"]).replace(" - ", ", ")
            c["dash_replaced"] = True

    out_rows, tables, all_years = [], {}, None
    for grant_type, codes in GRANT_TYPES.items():
        parts = {kind: read_table(book, code, kind) for kind, code in codes.items()}
        keys = set(parts["ME"]["rows"])
        for kind in ("PROP", "IT"):
            if set(parts[kind]["rows"]) != keys:
                fail(f"{grant_type}: {parts[kind]['sheet']} rows differ from {parts['ME']['sheet']}")
            if parts[kind]["years"] != parts["ME"]["years"]:
                fail(f"{grant_type}: year columns differ between tables")
        years = parts["ME"]["years"]
        all_years = all_years or years
        if years != all_years:
            fail("entry clearance and extension tables cover different years")
        tables[grant_type] = [{"sheet": p["sheet"], "title": p["title"]} for p in parts.values()]
        for key in keys:
            group, subgroup, applicant = key
            if group not in GROUP_ORDER:
                fail(f"unknown visa type group {group!r}")
            by_year = []
            for y in years:
                rec = {"year_ending": f"March {y}"}
                suppressed = []
                for kind in ("ME", "PROP", "IT"):
                    for field in COLUMNS[kind].values():
                        v = value(parts[kind]["rows"][key][(field, y)], field)
                        rec[field] = v
                        if v is None:
                            suppressed.append(field)
                rec["suppressed"] = bool(suppressed)
                rec["suppressed_fields"] = suppressed
                by_year.append(rec)
            out_rows.append({
                "grant_type": grant_type,
                "visa_type_group": group,
                "visa_type_subgroup": subgroup,
                "applicant_type": applicant,
                "by_year": by_year,
            })
    out_rows.sort(key=lambda r: (r["grant_type"] != "entry_clearance", GROUP_ORDER.index(r["visa_type_group"]), r["visa_type_subgroup"], r["applicant_type"]))

    landing = cur.get("landingPage")
    data = {
        "source": "Home Office",
        "source_title": cur.get("edition"),
        "source_url": landing,
        "source_file": {"name": cur["fileName"], "published_name": src.name if not cur.get("sourceUrl") else cur["sourceUrl"].rsplit("/", 1)[-1], "url": cur["sourceUrl"], "sha256": sha, "bytes": len(raw)},
        "user_guide": {"title": guide["title"], "url": guide_cur["landingPage"], "sha256": guide_cur["fileSha256"]},
        "release_date": release_date,
        "next_release": next_release,
        "next_release_note": None if next_release else f"The cover sheet gives the next update as \"{nxt}\".",
        "geography": "United Kingdom",
        "years": [f"March {y}" for y in all_years],
        "tables": tables,
        "dropped": "Nationality tables (02, 05, 08 in each block) and industry tables (03, 06, 09) are not read: the site works on route and broad nationality group only, and this publication gives no broad group breakdown.",
        "units": {
            "count_with_paye_earnings": "people, unrounded",
            "median_annual_earnings_gbp": "pounds a year, annualised from months with PAYE earnings, rounded by the publisher to the nearest 100",
            "count_eligible_to_earn": "people, unrounded",
            "percent_with_paye_earnings": "whole percentage points as published",
            "count_with_income_tax_liability": "people, unrounded",
            "total_income_tax_liability_gbp_m": "pounds million deducted through PAYE in the year, rounded by the publisher to the nearest 10,000 pounds",
            "median_income_tax_liability_gbp": "pounds deducted through PAYE in the year, not annualised, rounded by the publisher to the nearest 100",
        },
        "caveats": caveats,
        "row_order": "Fixed: grant type, visa type group (Work, Study, Family), then subgroup and applicant type alphabetically. Not ranked by any value.",
        "rows": out_rows,
    }
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out_rows)} rows, years {all_years[0]} to {all_years[-1]}, from {src.name} {sha[:12]}")


if __name__ == "__main__":
    main()
