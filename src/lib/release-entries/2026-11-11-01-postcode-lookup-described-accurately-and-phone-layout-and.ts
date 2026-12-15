import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-11-11",
  title: "Postcode lookup described accurately, and phone layout and contrast fixes",
  summary: "The page at /your-area/ said that nothing typed into the search box is sent anywhere. That was wrong. When what you type looks like a postcode, your browser sends it to Postcodes.io to find the council it belongs to, from the search box there and the one on the homepage. The page now says so, and the privacy page has a section on the lookup. This site does not record what is typed, and the lookup itself is unchanged. Separately, the housing and migration pages no longer scroll sideways on a phone, and party names, bar labels and notes that fell below the 4.5 to 1 contrast minimum were corrected.",
  sourceUrl: "https://ukdemographics.co.uk/privacy/#postcode-lookup"
};

export default entry;
