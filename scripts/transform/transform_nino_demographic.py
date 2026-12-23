#!/usr/bin/env python3
"""
Transform NINo demographic cube (LA × Age × Sex × Quarter, the rolling year
the cube holds) into a per-LA profile of new arrivals by age band and
sex share. The period is read from the cube's quarter labels.

Inputs:
  data/raw/supplementary/nino-demographic-cube.json

Output:
  src/data/live/nino-demographic-profile.json

Totals (23 December 2026): each council's total and the UK's are read from
src/data/live/nino-totals.json (one Stat-Xplore cell for the year ending in the cube's
last quarter). Age band and sex counts come from this cube and each share is a count
over that total; DWP's random error means the counts need not add up to it.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
from source_dates import held_copy_date, rolling_year  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data/raw/supplementary/nino-demographic-cube.json"
OUT = ROOT / "src/data/live/nino-demographic-profile.json"
TOTALS = ROOT / "src/data/live/nino-totals.json"

# Order from valueset; "Unknown" usually trivial
AGE_BAND_ORDER = [
    "Less than 18", "18-24", "25-29", "30-34", "35-39",
    "40-44", "45-49", "50-54", "55-59", "60 or over", "Unknown",
]


def main():
    cube = json.loads(SRC.read_text())
    fields = cube["fields"]
    # dim order: LA, Age, Sex, Quarter
    la_field, age_field, sex_field, qtr_field = fields
    values = cube["cubes"][list(cube["cubes"].keys())[0]]["values"]

    age_labels = [it["labels"][0] for it in age_field["items"]]
    sex_labels = [it["labels"][0] for it in sex_field["items"]]
    n_qtr = len(qtr_field["items"])
    # Every quarter in the cube is summed below, and the output calls that a rolling
    # year, so the cube must hold exactly four.
    if n_qtr != 4:
        sys.exit(f"ERROR: the cube holds {n_qtr} quarters; this transform sums a rolling year of 4")
    period = rolling_year(cube)
    totals = json.loads(TOTALS.read_text())
    ending = totals["yearEnding"][-1]
    if [it["labels"][0] for it in qtr_field["items"]] != ending["quarters"]:
        sys.exit(f"ERROR: the cube's quarters are not nino-totals.json's {ending['label']}")
    other_rows = {"XXZZZZZZZ": totals["abroad"], "ZZXXXXXXX": totals["unknown"]}

    areas = {}
    national_age = {a: 0 for a in age_labels}
    national_sex = {s: 0 for s in sex_labels}
    national_cell_sum = 0
    national_total = totals["uk"]["yearEnding"][ending["key"]]

    for li, la_item in enumerate(la_field["items"]):
        la_label = la_item["labels"][0]
        la_uri = la_item["uris"][0]
        la_code = la_uri.split(":")[-1]

        by_age = {a: 0 for a in age_labels}
        by_sex = {s: 0 for s in sex_labels}
        # Sum across quarters
        la_total = 0
        for ai, age in enumerate(age_labels):
            for si, sex in enumerate(sex_labels):
                cell = values[li][ai][si]
                cnt = sum((cell[qi] or 0) for qi in range(n_qtr))
                cnt = int(cnt)
                if cnt:
                    by_age[age] += cnt
                    by_sex[sex] += cnt
                    la_total += cnt

        if la_total == 0:
            continue
        t = totals["areas"].get(la_code) or other_rows.get(la_code)
        if t is None:
            sys.exit(f"ERROR: {la_code} {la_label} is not in nino-totals.json")
        cube_sum = la_total
        la_total = t["yearEnding"][ending["key"]]
        if la_total <= 0:
            sys.exit(f"ERROR: {la_code} has age and sex counts but a total of {la_total}")
        areas[la_code] = {
            "areaName": la_label,
            "rollingYearTotal": la_total,
            "ageSexCellSum": cube_sum,
            "byAgeBand": [
                {"band": a, "count": by_age[a],
                 "sharePct": round(by_age[a] / la_total * 100, 1)}
                for a in AGE_BAND_ORDER if by_age.get(a, 0) > 0
            ],
            "bySex": [
                {"sex": s, "count": by_sex[s],
                 "sharePct": round(by_sex[s] / la_total * 100, 1)}
                for s in sex_labels if by_sex[s] > 0
            ],
        }
        for a in age_labels:
            national_age[a] += by_age[a]
        for s in sex_labels:
            national_sex[s] += by_sex[s]
        national_cell_sum += cube_sum

    out = {
        "source": (
            f"DWP Stat-Xplore Ninos cube, LA × Age band × Sex, {period['phrase']} "
            f"({period['months']}). Counts are NEW NINo registrations to adult "
            "overseas nationals."
        ),
        "period": ending["label"],
        "totalsNote": (
            "Each total is one Stat-Xplore cell for the area and the period, read from nino-totals.json. "
            "Age band and sex counts are cells of the table by age band, sex and quarter, which DWP alters "
            "with random error, so they need not add up to the total; each share is a count over the total."
        ),
        # The cube JSON carries no release date, so this is the retrieval date of the
        # held copy (the date the file was written), not a DWP publication date.
        "lastUpdated": held_copy_date(SRC).isoformat(),
        "caveat": (
            "Age is age at NINo registration, not age at arrival. The "
            "registration may follow arrival by months. 'Less than 18' "
            "is rare in this dataset because the published Ninos series "
            "is filtered to adult overseas nationals; values reflect "
            "young workers/claimants close to 18. 'Unknown' age is a "
            "small residual."
        ),
        "ageBandsOrder": AGE_BAND_ORDER,
        "national": {
            "rollingYearTotal": national_total,
            "ageSexCellSum": national_cell_sum,
            "byAgeBand": [
                {"band": a, "count": national_age[a],
                 "sharePct": round(national_age[a] / national_total * 100, 1)}
                for a in AGE_BAND_ORDER if national_age.get(a, 0) > 0
            ],
            "bySex": [
                {"sex": s, "count": national_sex[s],
                 "sharePct": round(national_sex[s] / national_total * 100, 1)}
                for s in sex_labels if national_sex[s] > 0
            ],
        },
        "areas": areas,
    }
    OUT.write_text(json.dumps(out, indent=2))
    print(f"Wrote {OUT}")
    print(f"LAs: {len(areas)}; National total: {national_total:,}")
    print(f"\nNational age breakdown:")
    for entry in out["national"]["byAgeBand"]:
        print(f"  {entry['band']:15s} {entry['count']:>7,}  ({entry['sharePct']}%)")
    print(f"\nNational sex breakdown:")
    for entry in out["national"]["bySex"]:
        print(f"  {entry['sex']:10s} {entry['count']:>7,}  ({entry['sharePct']}%)")
    print(f"\nBurnley:")
    b = areas.get("E07000117")
    if b:
        print(json.dumps(b, indent=2))


if __name__ == "__main__":
    main()
