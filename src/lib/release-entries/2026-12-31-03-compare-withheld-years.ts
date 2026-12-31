import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-31",
  title: "Correction: the compare page showed 2051 figures that are withheld",
  summary: "The compare page showed a projected White British share for 2051 for Barnet, Enfield, Hackney and Haringey. This site withholds that year for those four councils, because past 2041 the model puts one group above a quarter of the population and several times its 2021 share, and their own pages do not show it. The compare page now follows the same rule: it says the figure is withheld, gives the reason, and works out no difference from it. No projected figure, range or date changes.",
  sourceUrl: "https://ukdemographics.co.uk/compare/"
};

export default entry;
