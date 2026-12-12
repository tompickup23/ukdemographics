#!/usr/bin/env python3
"""
DWP Universal Credit immigration status and nationality statistics
-> src/data/live/uc-immigration-status.json.

Reads the workbook named as `current` in data/raw/manifests/dwp_uc_immigration_status.json,
as stored by scripts/fetch/fetch-dwp-uc-immigration-status.mjs, and checks its sha256.

Tables read, both Great Britain, people on Universal Credit on the reference day of each
month (the second Thursday):
  Table 1  by immigration status
  Table 2  by immigration status, nationality group and employment state

Nationality in Table 2 is published only in DWP's three groups (CTA: UK, Ireland, Right
of Abode; EEA excluding Ireland; Non-EEA) plus "No nationality recorded on digital
systems". These are kept exactly as published. They are not the site's British, EU+ and
non-EU+ groups and no mapping between them is made. No total across nationality groups or
employment states is computed: DWP perturbs every cell and notes that totals may not be
the sum of the cells.

Publication, next publication and coverage come from the Contents sheet; definitions from
the Guidance sheet; the notes under each table are carried whole. DWP marks the three most
recent months of each table provisional (note 5), which is kept as a field per month.
A cell of "[u]" is kept as null with its marker; the workbook does not define it.

    uv run --with pandas --with odfpy python scripts/transform/transform_dwp_uc_immigration_status.py
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data/raw/dwp_uc_immigration_status"
MANIFEST = ROOT / "data/raw/manifests/dwp_uc_immigration_status.json"
OUT = ROOT / "src/data/live/uc-immigration-status.json"

EMPLOYMENT = {
    "Not in employment (PAYE) or self-employment": "not_in_paye_or_self_employment",
    "In employment (PAYE) only": "paye_only",
    "In self-employment only": "self_employment_only",
    "In both employment (PAYE) and self-employment": "paye_and_self_employment",
}
NATIONALITY_GROUPS = {
    "CTA - UK, Ireland, Right of Abode",
    "EEA (Excluding Ireland)",
    "Non-EEA",
    "No nationality recorded on digital systems",
}
PROVISIONAL_MONTHS = 3
MONTH_NAMES = "January|February|March|April|May|June|July|August|September|October|November|December"


def fail(msg: str):
    raise SystemExit(f"transform_dwp_uc_immigration_status: {msg}")


def blank(v) -> bool:
    return v is None or (isinstance(v, float) and pd.isna(v)) or (isinstance(v, str) and not v.strip())


def clean(v) -> str:
    return "" if blank(v) else re.sub(r"\s+", " ", str(v)).strip()


def month(v) -> str:
    if isinstance(v, (pd.Timestamp, datetime)):
        return f"{v.year:04d}-{v.month:02d}"
    s = clean(v)
    for fmt in ("%b-%y", "%B %Y", "%b %Y"):
        try:
            d = datetime.strptime(s, fmt)
            return f"{d.year:04d}-{d.month:02d}"
        except ValueError:
            pass
    fail(f"unreadable month header {v!r}")


def count(v):
    """(value, marker): an integer, or None with the publisher's bracketed marker."""
    if isinstance(v, (int, float)) and not pd.isna(v):
        if float(v) != int(v):
            fail(f"count {v!r} is not whole")
        return int(v), None
    s = clean(v).replace(",", "")
    if re.fullmatch(r"\d+", s):
        return int(s), None
    if re.fullmatch(r"\[[a-z]\]", s):
        return None, s
    fail(f"unexpected cell {v!r}")


def table_notes(df) -> list[str]:
    start = next((i for i in range(len(df)) if clean(df.iat[i, 0]) == "Notes"), None)
    if start is None:
        fail("no Notes block under a table")
    notes = []
    for i in range(start + 1, len(df)):
        parts = [clean(v) for v in df.iloc[i, :3] if not blank(v)]
        if not parts:
            continue
        text = " ".join(parts)
        if not re.match(r"^\d+\.", text):
            fail(f"note line without a number: {text[:60]!r}")
        notes.append(text)
    return notes


def guidance(df) -> dict:
    """Definition paragraphs from the Guidance sheet, by section and category label."""
    out, section, label, buf = {}, None, None, []

    def flush():
        if section and label and buf:
            out.setdefault(section, []).append({"label": label.rstrip(":").strip(), "text": " ".join(buf)})

    for i in range(len(df)):
        first, rest = clean(df.iat[i, 0]), " ".join(clean(v) for v in df.iloc[i, 1:] if not blank(v))
        if first in ("Definitions", "Nationality Categories", "Immigration Status Categories"):
            flush()
            section, label, buf = first, None, []
            continue
        if not first and not rest:
            continue
        if section == "Definitions":
            if first:
                flush()
                m = re.match(r"^(.+?) - (.*)$", first)
                label, buf = (m.group(1), [m.group(2)]) if m else (first, [])
                if rest:
                    buf.append(rest)
            elif rest:
                buf.append(rest)
        elif section:
            if first:
                flush()
                label, buf = first, ([rest] if rest else [])
            elif rest:
                buf.append(rest)
    flush()
    return out


def main() -> None:
    manifest = json.loads(MANIFEST.read_text())
    cur = manifest.get("current")
    if not cur:
        fail("the manifest names no current workbook; run scripts/fetch/fetch-dwp-uc-immigration-status.mjs")
    src = RAW_DIR / cur["fileName"]
    raw = src.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    if sha != cur["fileSha256"]:
        fail(f"{src.name} sha256 {sha} is not the manifest's {cur['fileSha256']}")

    book = pd.read_excel(src, sheet_name=None, header=None, engine="odf", dtype=object)
    for name in ("Contents", "Guidance", "Table_1", "Table_2"):
        if name not in book:
            fail(f"no {name} sheet; sheets are {list(book)}")

    contents = book["Contents"]
    meta = {clean(contents.iat[i, 0]).rstrip(":"): clean(contents.iat[i, 1]) for i in range(len(contents)) if clean(contents.iat[i, 0]).endswith(":")}
    for k in ("Published", "Next Publication", "Coverage", "Frequency"):
        if not meta.get(k):
            fail(f"Contents sheet has no {k} line")
    iso = lambda s: datetime.strptime(s, "%d %B %Y").date().isoformat()  # noqa: E731
    contents_text = [clean(v) for v in contents.iloc[:, 0] if clean(v)]
    development = next((t for t in contents_text if "statistics in development" in t), None)
    if not development:
        fail("Contents sheet no longer says which part is statistics in development; read it before publishing")
    def table_no(v) -> str:
        return f"{float(v):.1f}" if isinstance(v, (int, float)) and not pd.isna(v) else clean(v)

    tables_list = {table_no(contents.iat[i, 0]): clean(contents.iat[i, 1]) for i in range(len(contents)) if re.fullmatch(r"\d\.0", table_no(contents.iat[i, 0]))}
    for n in ("1.0", "2.0"):
        if not tables_list.get(n):
            fail(f"Contents sheet does not list table {n}")

    # Table 1: status by month.
    t1 = book["Table_1"]
    h1 = next(i for i in range(len(t1)) if clean(t1.iat[i, 0]) == "Immigration status")
    cols1 = {j: month(t1.iat[h1, j]) for j in range(2, t1.shape[1]) if not blank(t1.iat[h1, j])}
    months1 = sorted(set(cols1.values()))
    if len(months1) != len(cols1):
        fail("Table 1 repeats a month")
    prov1 = set(months1[-PROVISIONAL_MONTHS:])
    by_status = []
    for i in range(h1 + 1, len(t1)):
        label = clean(t1.iat[i, 0])
        if not label:
            if by_status:
                break
            continue
        series = []
        for j, m in sorted(cols1.items(), key=lambda kv: kv[1]):
            v, marker = count(t1.iat[i, j])
            rec = {"month": m, "people": v, "provisional": m in prov1}
            if marker:
                rec["marker"] = marker
            series.append(rec)
        by_status.append({"immigration_status": label, "months": series})

    # Table 2: status by nationality group by employment, by month.
    t2 = book["Table_2"]
    h2 = next(i for i in range(len(t2)) if clean(t2.iat[i, 0]) == "Immigration status")
    if clean(t2.iat[h2, 3]) != "Nationality":
        fail("Table 2 has no Nationality column where expected")
    month_row, emp_row = t2.iloc[h2 - 1], t2.iloc[h2 + 1]
    cols2, current_month = {}, None
    for j in range(4, t2.shape[1]):
        if not blank(month_row.iloc[j]):
            current_month = month(month_row.iloc[j])
        e = clean(emp_row.iloc[j])
        if not e:
            continue
        if e not in EMPLOYMENT:
            fail(f"Table 2 employment label {e!r} is new")
        if current_month is None:
            fail("Table 2 employment column before any month")
        cols2[j] = (current_month, EMPLOYMENT[e])
    months2 = sorted({m for m, _ in cols2.values()})
    for m in months2:
        got = sorted(f for mm, f in cols2.values() if mm == m)
        if got != sorted(EMPLOYMENT.values()):
            fail(f"Table 2 month {m} does not have the four employment states")
    prov2 = set(months2[-PROVISIONAL_MONTHS:])
    by_status_nationality = []
    status = None
    started = False
    for i in range(h2 + 2, len(t2)):
        s_label, n_label = clean(t2.iat[i, 0]), clean(t2.iat[i, 3])
        if not s_label and not n_label:
            if started:
                break
            continue
        started = True
        if s_label:
            status = s_label
        if n_label not in NATIONALITY_GROUPS:
            fail(f"Table 2 nationality {n_label!r} is not one of DWP's published groups; the table may now be by individual nationality")
        per_month = {m: {"month": m, "provisional": m in prov2} for m in months2}
        for j, (m, field) in cols2.items():
            v, marker = count(t2.iat[i, j])
            per_month[m][field] = v
            if marker:
                per_month[m].setdefault("markers", {})[field] = marker
        by_status_nationality.append({"immigration_status": status, "nationality_group": n_label, "months": [per_month[m] for m in months2]})

    statuses1 = [r["immigration_status"] for r in by_status]
    statuses2 = list(dict.fromkeys(r["immigration_status"] for r in by_status_nationality))
    if statuses1 != statuses2:
        fail(f"status lists differ between tables: {statuses1} v {statuses2}")

    notes1, notes2 = table_notes(t1), table_notes(t2)
    title1 = clean(t1.iat[h1 - 4, 0]) if h1 >= 4 else None
    data = {
        "source": "Department for Work and Pensions",
        "source_title": cur.get("edition"),
        "release_title": next((a.get("release_title") for a in reversed(manifest["attempts"]) if a.get("blob_sha256") == sha), None),
        "source_url": cur.get("landingPage"),
        "source_file": {"name": cur["fileName"], "published_name": cur["sourceUrl"].rsplit("/", 1)[-1], "url": cur["sourceUrl"], "sha256": sha, "bytes": len(raw)},
        "release_date": iso(meta["Published"]),
        "next_release": iso(meta["Next Publication"]),
        "frequency": meta["Frequency"],
        "geography": meta["Coverage"],
        "statistics_status": development,
        "reference_day": next((g["text"] for g in guidance(book["Guidance"]).get("Definitions", []) if g["label"] == "Reference Month"), None),
        "tables": {
            "by_status": {"number": "1.0", "title": tables_list.get("1.0"), "first_month": months1[0], "last_month": months1[-1], "notes": notes1},
            "by_status_nationality_employment": {"number": "2.0", "title": tables_list.get("2.0"), "first_month": months2[0], "last_month": months2[-1], "notes": notes2},
        },
        "definitions": guidance(book["Guidance"]),
        "nationality_note": "Nationality groups are DWP's own (CTA: UK, Ireland, Right of Abode; EEA excluding Ireland; Non-EEA; not recorded). They are not the site's British, EU+ and non-EU+ groups and are not mapped to them.",
        "totals_note": "No totals are computed here. DWP applies disclosure control to every cell and notes that totals may not be the sum of the cells and may not match across tables.",
        "markers": {"[u]": "Kept as null. The workbook does not define this marker."},
        "employment_states": {v: k for k, v in EMPLOYMENT.items()},
        "by_status": by_status,
        "by_status_nationality_employment": by_status_nationality,
    }
    if title1 is None:
        fail("Table 1 title not found")
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(by_status)} statuses {months1[0]} to {months1[-1]}; {len(by_status_nationality)} status and nationality rows {months2[0]} to {months2[-1]}; from {src.name} {sha[:12]}")


if __name__ == "__main__":
    main()
