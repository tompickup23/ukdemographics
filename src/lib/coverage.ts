/**
 * One source of truth for how much of the country this site covers.
 *
 * The counts were hard-coded in seven places and four of them were wrong. The
 * nav claimed 320 authorities and the full complement of 650 Commons seats,
 * /compare/ claimed 320 as councils, the site description said 318, and the
 * homepage and constituency index computed 318 and 631 from the data and
 * disagreed with the nav on the same screen. 320 was pre-deduplication: Barnsley and
 * Sheffield each sat under two ONS codes until 29 August 2026 (see
 * src/lib/area-codes.ts), so every copy written before that date is stale by
 * exactly two. Nothing kept the copy and the data in step, so this module
 * derives both counts from the datasets the pages themselves render, and
 * tests/coverage.test.ts fails the build if a hard-coded count comes back.
 *
 * 650 is the size of the House of Commons, not a count of anything in the data,
 * so it stays a literal here. Every one of the 650 has a page since 23 December
 * 2026: Great Britain's 632 from pcon-dataset.json, built from the seats the GE 2024
 * join resolves against DWP's list, and Northern Ireland's 18 from
 * ni-pcon-dataset.json, which DWP's list does not hold (PIP there is run by the
 * Department for Communities). PCON_COUNT counts both files, so a seat lost from
 * either shows here. It was 631 until 27 November 2026, when Ynys Môn was found to
 * have been dropped by a slug rule that turned its ô into a hyphen, and 632 until
 * the Northern Ireland seats were added.
 *
 * This module reads ethnic-projections.json rather than calling
 * getPublicPlaceAreas() from src/lib/site.ts, because site.ts imports this
 * module for DEFAULT_DESCRIPTION and the resulting cycle does not survive
 * Vite's SSR transform: an imported binding read during module evaluation
 * throws "Cannot access '__vite_ssr_import_0__' before initialization",
 * whichever module is entered first. Both counts are over the same object
 * getPublicPlaceAreas() enumerates, and tests/coverage.test.ts asserts the two
 * agree, so the equivalence is enforced rather than assumed.
 */
import rawProjections from "../data/live/ethnic-projections.json";
import rawUk from "../data/live/age-pyramids-uk.json";
import { allCouncils, countyCouncilAreas } from "./areas/registry";
import { getAllPcons, getNiPconEntries, getUkPcons } from "./pcon-data";

/** County council areas (E10), from the area registry. */
export const COUNTY_COUNT = countyCouncilAreas().length;

/** Seats in the House of Commons. Not derived: this is the universe, not the coverage. */
export const PCON_UNIVERSE = 650;

/** Local authorities with a /places/ page, counted from the projections dataset. */
export const PLACE_COUNT = Object.keys(
  (rawProjections as unknown as { areas: Record<string, unknown> }).areas
).length;

/** The Scottish and Northern Irish councils with a short page (population, age and the nation's census ethnic group count), from age-pyramids-uk.json. */
export const UK_ONLY_COUNCIL_COUNT = Object.keys((rawUk as unknown as { areas: Record<string, unknown> }).areas).length;

/**
 * Every council in the UK with observed ONS estimates on this site: the 318 profiles in
 * England and Wales and the short pages for Scotland and Northern Ireland. It must equal
 * the councils in the area registry, or the build stops: a council with no page would
 * make "every council in the UK" untrue.
 */
export const OBSERVED_COUNCIL_COUNT = PLACE_COUNT + UK_ONLY_COUNCIL_COUNT;
if (OBSERVED_COUNCIL_COUNT !== allCouncils().length) {
  throw new Error(`coverage: ${OBSERVED_COUNCIL_COUNT} councils have pages, the area registry holds ${allCouncils().length}`);
}

/** Constituencies with a /constituencies/ page: both nations' files. */
export const PCON_COUNT = getUkPcons().length;

/** Great Britain's seats (pcon-dataset.json) and Northern Ireland's (ni-pcon-dataset.json), counted apart. */
export const GB_PCON_COUNT = getAllPcons().length;
export const NI_PCON_COUNT = getNiPconEntries().length;

/**
 * "318 local authorities". Pass a different noun where the surrounding copy
 * needs one ("councils", "areas"); the number is always the same number.
 */
export function formatPlaceCount(noun = "local authorities"): string {
  return `${PLACE_COUNT} ${noun}`;
}

/** "361 councils": every council in the UK, with the population estimates and pyramid. */
export function formatObservedCouncilCount(noun = "councils"): string {
  return `${OBSERVED_COUNCIL_COUNT} ${noun}`;
}

/**
 * The menu line under "Places": the full profiles for England and Wales and the
 * shorter population and age pages for Scotland and Northern Ireland, kept apart so
 * the 43 are not read as full profiles. One line in the desktop menu at 1280 px
 * (tests/menu-desktop-layout.spec.ts) and short enough for the mobile menu. `released`
 * is ukReleaseOn(), passed in: this module may not read the UK projection files, because
 * every page that imports it would take their date (src/lib/static-page-sources.ts).
 */
export function formatPlacesMenuLine(released = false): string {
  if (released) return `${PLACE_COUNT} full profiles; ${UK_ONLY_COUNCIL_COUNT} shorter, Scotland and NI`;
  return `${PLACE_COUNT} full profiles; ${UK_ONLY_COUNCIL_COUNT} in Scotland and NI: population, age`;
}

/**
 * The count against the Commons: "all" and the size of the Commons when every seat
 * has a page, as since 23 December 2026, and "<count> of <size>" if any is ever
 * missing again, so a short count can never read as a claim to cover every seat.
 */
export function formatPconCount(noun = "seats"): string {
  return PCON_COUNT === PCON_UNIVERSE ? `all ${PCON_UNIVERSE} ${noun}` : `${PCON_COUNT} of ${PCON_UNIVERSE} ${noun}`;
}

/** The menu line under "Constituencies": the count, capitalised, and what each page holds. */
export function formatPconMenuLine(): string {
  const count = formatPconCount();
  return `${count[0].toUpperCase()}${count.slice(1)}: 2024 result and MP`;
}
