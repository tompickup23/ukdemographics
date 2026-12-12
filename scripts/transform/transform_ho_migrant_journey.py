#!/usr/bin/env python3
"""
Home Office Migrant journey detailed table MJ_D01 -> src/data/live/migrant-journey.json.

Reads the workbook named as `current` in data/raw/manifests/ho_migrant_journey.json, as
stored by scripts/fetch/fetch-ho-migrant-journey.mjs, and checks its sha256. The HTML
report's GOV.UK content record, stored beside it, supplies the definition of a journey.

MJ_D01 is published as a pivot table over a record table ("Data - MJ_D01 ", about 950,000
rows): journeys by year of initial leave, initial leave type, applicant type, region,
nationality, year, and immigration status at the end of that year. This transform streams
the record table once and sums journeys by route only:

  all       every route
  group     initial leave type group (Work, Study, Family, Asylum, Safe and Legal,
            Dependants joining or accompanying)
  type      initial leave type within the group
  subgroup  initial leave subgroup, only where it differs from the type (the Worker
            subgroups: Skilled Worker, Health and Care Worker, Tier 2 General, Worker Other)

Region and nationality are summed over and never held: the site works on route only.
Applicant types are summed too. For each route, cohort (year of initial leave) and end of
year, the three published statuses are kept as counts (valid leave to remain, indefinite
leave to remain, expired) with each as a share of the cohort's journeys in that year.

Checks before writing: every row has one of the three statuses and a whole number of
journeys; years into journey agrees with year minus cohort; and the "all" and "group"
counts equal the publisher's own pivot on the MJ_D01 sheet (its saved filter, 2020 cohort
at the end of 2025).

    uv run --with openpyxl python scripts/transform/transform_ho_migrant_journey.py
"""
from __future__ import annotations

import hashlib
import html
import json
import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data/raw/ho_migrant_journey"
MANIFEST = ROOT / "data/raw/manifests/ho_migrant_journey.json"
OUT = ROOT / "src/data/live/migrant-journey.json"

DATA_SHEET = re.compile(r"^Data - MJ_D01\s*$")
HEADERS = [
    "Year of initial leave", "Initial leave type group", "Initial leave type", "Initial leave subgroup",
    "Applicant type", "Region", "Nationality", "Year", "Immigration Status at end of year",
    "Leave type group at end of year", "Leave type at end of year", "Leave type at end of year subgroup",
    "Years into journey", "Journeys",
]
STATUS = {
    "Valid leave to remain": "valid_leave",
    "Indefinite leave to remain": "indefinite_leave",
    "Expired": "expired",
}
# Notes on the workbook's Notes sheet that apply to route-level counts. Notes 7 and 8
# (how Sudan, South Sudan, Serbia and Montenegro are recorded) concern nationality only.
NOTE_NUMBERS = [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15, 16, 17, 18]
REPORT_QUOTES = [
    ("journey_start", "a migrant ‘journey’ is defined as commencing when", 0),
    ("journey_end", "A journey is considered to end when an individual’s leave expires", 1),
    ("expired_meaning", "these individuals’ leave has expired", 0),
    ("leave_not_presence", "The length of a ‘journey’ relates to the time in which an individual had valid leave", 3),
]
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"


def fail(msg: str):
    raise SystemExit(f"transform_ho_migrant_journey: {msg}")


def clean(v) -> str:
    return "" if v is None else re.sub(r"\s+", " ", str(v)).strip()


def sentences(text: str) -> list[str]:
    out = []
    for para in text.split("\n"):
        para = re.sub(r"\s+", " ", para).strip()
        out += [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z‘'“(])", para) if s.strip()]
    return out


def quote(text: str, phrase: str, following: int) -> str:
    all_s = sentences(text)
    hits = [i for i, s in enumerate(all_s) if phrase in s]
    if len(hits) != 1:
        fail(f"{len(hits)} sentences in the report contain {phrase!r}; expected one")
    return " ".join(all_s[hits[0]: hits[0] + 1 + following])


def undash(text: str) -> tuple[str, bool]:
    """The site carries no dashes; a quoted dash becomes a comma and is flagged."""
    new = re.sub(r"\s+[–—-]\s+", ", ", text)
    new = re.sub(r"(\w)[–—](\w)", r"\1 \2", new)
    return new, new != text


def main() -> None:
    manifest = json.loads(MANIFEST.read_text())
    cur, rep = manifest.get("current"), manifest.get("report_current")
    if not cur or not rep:
        fail("the manifest names no current workbook or report; run scripts/fetch/fetch-ho-migrant-journey.mjs")
    src = RAW_DIR / cur["fileName"]
    h = hashlib.sha256()
    with src.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    sha = h.hexdigest()
    if sha != cur["fileSha256"]:
        fail(f"{src.name} sha256 {sha} is not the manifest's {cur['fileSha256']}")
    rep_raw = (RAW_DIR / rep["fileName"]).read_bytes()
    if hashlib.sha256(rep_raw).hexdigest() != rep["fileSha256"]:
        fail(f"{rep['fileName']} sha256 is not the manifest's")

    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)

    cover = [clean(c) for row in wb["Cover_sheet"].iter_rows(values_only=True) for c in row if clean(c)]
    def after(label):
        """The value on a cover line, whether in the same cell as its label or the next."""
        for k, c in enumerate(cover):
            if c.startswith(label):
                rest = c[len(label):].strip()
                return rest or (cover[k + 1] if k + 1 < len(cover) else None)
        return None
    pub, nxt = after("Published:"), after("Next update:")
    if not pub or not re.fullmatch(rf"\d{{1,2}} (?:{MONTHS}) \d{{4}}", pub):
        fail(f"cover sheet Published line unreadable: {pub!r}")
    release_date = datetime.strptime(pub, "%d %B %Y").date().isoformat()
    next_release = datetime.strptime(nxt, "%d %B %Y").date().isoformat() if nxt and re.fullmatch(rf"\d{{1,2}} (?:{MONTHS}) \d{{4}}", nxt) else None

    notes = {}
    for row in wb["Notes"].iter_rows(values_only=True):
        cells = [c for c in row if c is not None]
        if len(cells) >= 2 and isinstance(cells[0], (int, float)) and "MJ_D01" in clean(cells[-1]):
            notes[int(cells[0])] = clean(cells[1])
    missing = [n for n in NOTE_NUMBERS if n not in notes]
    if missing:
        fail(f"Notes sheet lacks notes {missing} for MJ_D01; the numbering has changed, read it again")

    # The publisher's own pivot: filters, then a status by group block.
    pivot_rows = [[clean(c) for c in row] for row in wb["MJ_D01"].iter_rows(values_only=True)]
    filters = {r[0]: r[1] for r in pivot_rows if len(r) > 1 and r[0] in ("Year of initial leave", "Year", "Region", "Nationality", "Applicant type", "Years into journey")}
    if any(filters.get(k) != "(All)" for k in ("Region", "Nationality", "Applicant type", "Years into journey")):
        fail(f"the MJ_D01 pivot is saved with a filter this check does not handle: {filters}")
    head = next(i for i, r in enumerate(pivot_rows) if r and r[0] == "Row Labels")
    pcols = pivot_rows[head]
    pivot = {}
    for r in pivot_rows[head + 1:]:
        if not r or not r[0]:
            break
        pivot[r[0]] = {pcols[j]: int(float(r[j])) for j in range(1, len(r)) if r[j]}
    p_cohort, p_year = int(filters["Year of initial leave"]), int(filters["Year"])

    title = next((r[0] for r in pivot_rows if r and r[0]), "")
    sheets = [n for n in wb.sheetnames if DATA_SHEET.match(n)]
    if len(sheets) != 1:
        fail(f"{len(sheets)} sheets look like the MJ_D01 record table: {wb.sheetnames}")
    ws = wb[sheets[0]]
    it = ws.iter_rows(values_only=True)
    header = None
    for _ in range(5):
        row = [clean(c) for c in next(it)]
        if row[: len(HEADERS)] == HEADERS:
            header = row
            break
    if not header:
        fail(f"{sheets[0]}: header row {HEADERS} not found in the first five rows")

    counts = defaultdict(lambda: {"valid_leave": 0, "indefinite_leave": 0, "expired": 0})
    labels = {}
    n = 0
    ended = False
    for row in it:
        if ended:
            if any(c is not None for c in row[:14]):
                fail(f"{sheets[0]}: data after the End of table marker: {row[:14]}")
            continue
        if row[0] is None and clean(row[1]) == "End of table":
            ended = True
            continue
        if row[0] is None:
            if any(c is not None for c in row[:14]):
                fail(f"{sheets[0]}: a row with no year of initial leave: {row[:14]}")
            continue
        cohort, group, ltype, sub = int(row[0]), clean(row[1]), clean(row[2]), clean(row[3])
        year, status, yij, journeys = int(row[7]), clean(row[8]), clean(row[12]), row[13]
        if status not in STATUS:
            fail(f"unknown status {status!r}")
        if not isinstance(journeys, (int, float)) or journeys != int(journeys) or journeys < 0:
            fail(f"journeys {journeys!r} is not a whole count")
        k = year - cohort
        if yij != f"{k} to {k + 1} years":
            fail(f"years into journey {yij!r} disagrees with {year} minus {cohort}")
        labels[k] = yij
        field = STATUS[status]
        keys = [("all", "", "", ""), ("group", group, "", ""), ("type", group, ltype, "")]
        if sub != ltype:
            keys.append(("subgroup", group, ltype, sub))
        for key in keys:
            counts[(key, cohort, year)][field] += int(journeys)
        n += 1
    if not ended:
        fail(f"{sheets[0]}: no End of table marker; the table may be cut short")
    if n < 100_000:
        fail(f"only {n} rows read from {sheets[0]}")

    # The publisher's pivot must equal our sums for its saved cohort and year.
    pivot_check = {}
    for label, row in pivot.items():
        key = ("all", "", "", "") if label == "Grand Total" else ("group", label, "", "")
        got = counts.get((key, p_cohort, p_year))
        if got is None:
            fail(f"pivot row {label!r} has no matching route")
        want = {STATUS[s]: v for s, v in row.items() if s in STATUS}
        if any(got[f] != want.get(f, 0) for f in STATUS.values()) or sum(got.values()) != row.get("Grand Total"):
            fail(f"pivot check failed for {label}: pivot {row}, summed {got}")
        pivot_check[label] = row.get("Grand Total")

    series = defaultdict(list)
    for (key, cohort, year), c in counts.items():
        series[(key, cohort)].append((year, c))
    level_order = {"all": 0, "group": 1, "type": 2, "subgroup": 3}
    out = []
    for (key, cohort), points in sorted(series.items(), key=lambda kv: (level_order[kv[0][0][0]], kv[0][0][1:], kv[0][1])):
        level, group, ltype, sub = key
        years = []
        for year, c in sorted(points):
            total = sum(c.values())
            years.append({
                "year": year,
                "years_into_journey": labels[year - cohort],
                "journeys": total,
                **c,
                "share_valid_leave": round(c["valid_leave"] / total, 4) if total else None,
                "share_indefinite_leave": round(c["indefinite_leave"] / total, 4) if total else None,
                "share_expired": round(c["expired"] / total, 4) if total else None,
            })
        rec = {"level": level}
        if group:
            rec["initial_leave_type_group"] = group
        if ltype:
            rec["initial_leave_type"] = ltype
        if sub:
            rec["initial_leave_subgroup"] = sub
        rec["cohort"] = cohort
        rec["by_year"] = years
        out.append(rec)

    report = json.loads(rep_raw)
    body = re.sub(r"</(p|li|h[1-6]|td|th|div)>|<br\s*/?>", "\n", report["details"]["body"])
    report_text = html.unescape(re.sub(r"<[^>]+>", "", body))
    quotes = []
    for key, phrase, following in REPORT_QUOTES:
        text = quote(report_text, phrase, following)
        q = {"key": key, "source": f"{report['title']} (GOV.UK)"}
        # A definition list item reads "Expired - these individuals' leave ..."; the label
        # is kept apart so the quoted sentence needs no dash.
        m = re.match(r"^([A-Z][A-Za-z ]{0,40}?)\s+[–—-]\s+(.*)$", text)
        if m:
            q["label"], text = m.group(1), m.group(2)
            text = text[0].upper() + text[1:]
            q["capitalised"] = True
        text, changed = undash(text)
        q["text"] = text
        if changed:
            q["dash_replaced"] = True
        quotes.append(q)
    # Notes are carried verbatim. Note 13 lists visa names that contain dashes
    # ("Tier 2 - Dependant"); they are names, and rewording them would change the list.
    note_list = [{"number": num, "text": notes[num]} for num in NOTE_NUMBERS]

    data = {
        "source": "Home Office",
        "source_title": cur.get("edition"),
        "source_url": cur.get("landingPage"),
        "source_file": {"name": cur["fileName"], "published_name": cur["sourceUrl"].rsplit("/", 1)[-1], "url": cur["sourceUrl"], "sha256": sha, "bytes": cur.get("sizeBytes")},
        "report": {"title": report["title"], "url": rep["landingPage"], "sha256": rep["fileSha256"]},
        "table": {"code": "MJ_D01", "title": title, "record_sheet": sheets[0].strip(), "rows_read": n},
        "release_date": release_date,
        "next_release": next_release,
        "geography": "United Kingdom",
        "cohorts": sorted({k[1] for k in series}),
        "statuses": {v: k for k, v in STATUS.items()},
        "summed_over": "Applicant type, world region and nationality are summed over. No nationality or region figure is held.",
        "share_note": "Each share is that status's journeys divided by all the cohort's journeys at the end of that year, computed here from the published counts and rounded to four decimal places.",
        "pivot_check": {"cohort": p_cohort, "year": p_year, "journeys_by_group": pivot_check, "result": "The summed record table equals the publisher's MJ_D01 pivot for this cohort and year."},
        "notes": note_list,
        "definitions": quotes,
        "series": out,
    }
    with OUT.open("w") as f:
        f.write("{\n")
        items = list(data.items())
        for i, (k, v) in enumerate(items):
            if k == "series":
                f.write(f'  "series": [\n')
                f.write(",\n".join("    " + json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in v))
                f.write("\n  ]")
            else:
                f.write(f"  {json.dumps(k)}: " + json.dumps(v, ensure_ascii=False, indent=2).replace("\n", "\n  "))
            f.write(",\n" if i < len(items) - 1 else "\n")
        f.write("}\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out)} series from {n} rows; pivot check {p_cohort} at end {p_year} passed")


if __name__ == "__main__":
    main()
