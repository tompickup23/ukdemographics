/**
 * What the UK observed layer can and cannot show for births, deaths and migration
 * (scripts/build/build-uk-observed.mjs). population-change-uk.json holds ONS's own
 * country rows, table MYEB5, only where the parts add up to the change in population in
 * every year, and records the rows refused. The pyramid pages read this to say, from the
 * data, why a country has no population change page.
 */
import raw from "../data/live/population-change-uk.json";

const data = raw as unknown as {
  countries: Record<string, { name: string }>;
  refused: Record<string, { name: string; failures: Array<{ year: number; problems: string[] }> }>;
  councilsRefused: Record<string, { councils: number; of: number; councilYears: number }>;
};

/** Whether ONS's own components for this country or union add up in every year. */
export const ukChangeAddsUp = (code: string): boolean => code in data.countries;

/** The years, for the twelve months to 30 June, in which the published parts do not give the change. */
export function ukChangeFailingYears(code: string): number[] {
  return (data.refused[code]?.failures ?? []).filter((f) => f.problems.some((p) => p.startsWith("the parts give"))).map((f) => f.year);
}

export const ukCouncilsRefused = data.councilsRefused;

/** "mid-2012, mid-2017 and mid-2020". */
export function listYears(yearsIn: number[]): string {
  const years = yearsIn.map((y) => `mid-${y}`);
  return years.length <= 1 ? years.join("") : `${years.slice(0, -1).join(", ")} and ${years[years.length - 1]}`;
}
