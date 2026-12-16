"""Find a data sheet's header row by its first cell, never by a fixed row number.

Home Office data sheets held their header on row 3 until the year ending September
2026 edition of the EU Settlement Scheme datasets, which added a "Link to Contents"
line above it and moved it to row 4. A fixed row then read the link line as the header
and wrote a file with every total at zero.
"""


def header_row(rows, first_header, where="the sheet", within=12):
    """Index of the row whose first cell is `first_header`; stops if there is none."""
    for i, r in enumerate(rows[:within]):
        if r and r[0] is not None and str(r[0]).strip() == first_header:
            return i
    raise SystemExit(f"No header row starting with {first_header!r} in the first {within} rows of {where}.")
