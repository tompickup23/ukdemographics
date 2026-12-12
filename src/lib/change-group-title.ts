/**
 * The <title> of a region, Wales or county council area population change page
 * (PopulationChangeGroup.astro). Kept to 85 characters with the site suffix for every
 * area, so search results show it whole: the longest, Yorkshire and The Humber, is 83.
 * The years are in the heading and description, not the title.
 */
export const changeGroupTitle = (name: string): string =>
  `${name} population change: births, deaths, moves | UK Demographics`;

export const CHANGE_GROUP_TITLE_MAX = 85;
