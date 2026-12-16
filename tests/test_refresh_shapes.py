"""Shapes two publishers changed in late 2026, each of which a transform once read wrongly.

Run with: python3 -m unittest discover -s tests -p "test_*.py"
"""
import sys
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS / "lib"))
sys.path.insert(0, str(SCRIPTS / "transform"))

import sheet_header as euss  # noqa: E402
import transform_pip_pcon as pip  # noqa: E402


class EussHeaderRow(unittest.TestCase):
    def test_header_on_row_three(self):
        rows = [("Title",), ("Link to Notes and Definitions",), ("Outcome year", "Outcome date")]
        self.assertEqual(euss.header_row(rows, "Outcome year"), 2)

    def test_header_on_row_four_from_september_2026(self):
        rows = [
            ("Title",),
            ("Link to Contents",),
            ("Link to Notes and Definitions",),
            ("Outcome year", "Outcome date"),
        ]
        self.assertEqual(euss.header_row(rows, "Outcome year"), 3)

    def test_stops_when_there_is_no_header(self):
        with self.assertRaises(SystemExit):
            euss.header_row([("Title",), ("Something else",)], "Outcome year")


def cube(fields, values):
    return {"fields": fields, "cubes": {"count": {"values": [values]}}}


MONTH = {"label": "Month", "items": [{"labels": ["Oct-26"]}]}
PCON = {
    "label": "Westminster Parliamentary Constituency",
    "items": [{"labels": ["Burnley"]}, {"labels": ["Aberdeen North"]}],
}
OWNERSHIP = {
    "label": "Ownership",
    "items": [{"labels": ["DWP Ownership"]}, {"labels": ["Devolved to Scotland"]}, {"labels": ["Total"]}],
}


class PipCube(unittest.TestCase):
    def test_two_dimensions_as_held_to_january_2026(self):
        month, pcon, values = pip.read_cube(cube([MONTH, PCON], [11014, 30]))
        self.assertEqual((month, values), ("Oct-26", [11014, 30]))
        self.assertEqual(len(pcon["items"]), 2)

    def test_ownership_dimension_reads_the_total_row(self):
        month, _, values = pip.read_cube(cube([MONTH, OWNERSHIP, PCON], [[11014, 0], [0, 22], [11014, 22]]))
        self.assertEqual(values, [11014, 22])

    def test_stops_without_a_total_row(self):
        fields = [MONTH, {"label": "Ownership", "items": OWNERSHIP["items"][:2]}, PCON]
        with self.assertRaises(SystemExit):
            pip.read_cube(cube(fields, [[11014, 0], [0, 22]]))

    def test_stops_when_values_do_not_line_up(self):
        with self.assertRaises(SystemExit):
            pip.read_cube(cube([MONTH, PCON], [11014]))


if __name__ == "__main__":
    unittest.main()
