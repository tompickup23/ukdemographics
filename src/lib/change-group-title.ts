/**
 * The <title> of a region, Wales or county council area population change page
 * (PopulationChangeGroup.astro). It leads with the plain name and the mid-year figure the
 * page opens with (src/lib/area-headline.ts), then "births, deaths, moves" where the whole
 * title still fits in 85 characters with the site suffix, so search results show it whole.
 */
import { AREA_TITLE_MAX, areaTitle, type AreaHeadline } from "./area-headline";

export const changeGroupTitle = (name: string, h: AreaHeadline): string =>
  areaTitle(name, h, ["births, deaths, moves"], `${name} population change: ${h.population.toLocaleString("en-GB")} at mid-${h.year}`);

export const CHANGE_GROUP_TITLE_MAX = AREA_TITLE_MAX;
