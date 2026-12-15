import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-09-07",
  title: "Exposure index regenerated, with an observed language input",
  summary: "The exposure index published one component that scored zero for every area. It read a projected growth in non-English speaking that no script in the pipeline writes, so the field was null for all 318 areas, the component contributed nothing, and a score described as five components was in practice four. The site models ethnic group and nothing else, so no honest projection of language exists to put there. The component now reads an observation instead: the share of residents aged 3 and over whose main language is not English, ONS Census 2021 TS029 via NOMIS, multiplied by 1.0 and capped at 20 points, so 20 points is a 20% share. Like the asylum support rate, it is a level rather than a change, and the index page says so. The whole file was regenerated at the same time, because the published scores had been computed on the projection vintage that model v8.0 replaced on 13 August 2026 and on the 320-area map that the Barnsley and Sheffield duplicate-code fix cut to 318. Between the three causes, 98 of the 318 areas move band, all of them upward, and the high exposure band grows from 17 areas to 59. The 42 areas entering that band do so on the language component: it gives them between 7 and 20 points, a median of 17, and not one of them would reach 70 on the other four components alone. Barnsley and Sheffield pick up the asylum support rate they had been scoring zero on, because the Home Office file keys them on codes the model does not use. The place pages also drop an item labelled projected non-English growth, which was the fall in the White British share with its sign reversed and measured nothing about language. See pull request 65.",
  sourceUrl: "https://ukdemographics.co.uk/pressure/"
};

export default entry;
