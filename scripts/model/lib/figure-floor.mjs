/**
 * The floor of 1,000 people for Scotland and Northern Ireland
 * (docs/model/UK_BACKTEST_CRITERIA.md, "The floor").
 *
 * A group with fewer than 1,000 people in an area at the latest census gets no
 * projected figure there. Its people go into one line, all other groups, so the
 * area still adds up to its total and its shares to 100. England and Wales does
 * not call this: its published output is not changed by it.
 */
export const FLOOR = 1000;
export const ALL_OTHER = "all_other";

/** The groups with no figure, from persons by group at the latest census. */
export function belowFloor(persons) {
  return Object.entries(persons).filter(([g, n]) => {
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) throw new Error(`the floor needs a count for ${g} at the latest census, not ${n}`);
    return n < FLOOR;
  }).map(([g]) => g).sort();
}

/** Persons, shares or errors by group with the groups that have no figure added into one line. */
export function applyFloor(values, persons) {
  const out = {}, none = new Set(belowFloor(persons));
  for (const [g, v] of Object.entries(values)) {
    if (!Object.hasOwn(persons, g)) throw new Error(`the floor has no census count for ${g}`);
    if (none.has(g)) out[ALL_OTHER] = (out[ALL_OTHER] ?? 0) + v;
    else out[g] = v;
  }
  return out;
}
