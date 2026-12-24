import type { ReleaseEntry } from "../site";

const entry: ReleaseEntry = {
  date: "2026-12-24",
  title: "Correction: UK totals by nationality in the visa routes section of place pages",
  summary: "The visa routes section of each place page gives, for each of the council's five largest nationalities among new National Insurance number registrations, the UK total for that nationality. That total was the sum of DWP's Stat-Xplore counts by council, nationality and quarter. DWP alters each count with small random error to protect confidentiality, and the many small counts summed to less than DWP's own, as the UK totals did before the correction of 23 December 2026. Each UK total by nationality is now one Stat-Xplore count for the UK with no geography, for the year ending March 2026. India was 119,158 and is 119,186; Pakistan 44,145 and 44,342; Nigeria 43,276 and 43,485; China 27,408 and 27,769; Ukraine 12,693 and 12,843; Romania 6,341 and 6,729; France 4,950 and 5,316; Spain 3,868 and 4,313. The new counts round to the figures in DWP's bulletin for the year ending March 2026 (India 120,000, Pakistan 44,000, Nigeria 43,000, China 28,000, Romania 6,700, France 5,300, Spain 4,300); the old sums for Romania, France and Spain did not. The nationality counts add up to DWP's UK count of 561,508 within 17. The visa figures beside them do not change. Sources: DWP, Stat-Xplore, National Insurance Number Allocations to Adult Overseas Nationals, nationality by quarter of registration with no geography, read 24 December 2026; DWP, National Insurance numbers allocated to adult overseas nationals to March 2026, sections 1, 5 and 6 (21 May 2026).",
  sourceUrl: "https://ukdemographics.co.uk/places/"
};

export default entry;
