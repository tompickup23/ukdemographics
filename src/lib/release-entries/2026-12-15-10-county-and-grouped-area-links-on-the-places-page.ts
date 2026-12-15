import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-15",
  title: "County and grouped area links on the places page",
  summary: "The places page now lists every county council area by name, A to Z, and links the four indexes of population change pages for combined authorities, ceremonial counties, metropolitan counties and police force areas, which it did not link before. Six county pages (Derbyshire, Devon, East Sussex, Leicestershire, Nottinghamshire and Worcestershire) were three clicks from the homepage and are now two. The housing dashboard links the page of home ownership and renting by ethnic group from Census 2021, which only the data page linked. A check on every build now fails if a page in the sitemap has no link from another page, is more than two clicks from the homepage, or is not linked from its section index.",
  sourceUrl: "https://ukdemographics.co.uk/places/"
};

export default entry;
