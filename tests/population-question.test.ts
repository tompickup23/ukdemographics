import fs from "node:fs";
import { describe, expect, it } from "vitest";
import rawMye from "../src/data/live/population-estimates.json";
import calendar from "../src/data/lookups/release-calendar.json";
import { DASHES } from "../src/lib/map";
import { MYE_LATEST_YEAR, MYE_PUBLISHED } from "../src/lib/population-headline";
import { ANSWER_YEAR, populationQuestion } from "../src/lib/population-question";
import { getPublicPlaceAreas } from "../src/lib/site";
import { plainPlaceName } from "../src/lib/place-names";

const mye = rawMye as unknown as { areas: Record<string, { series: Record<string, number> }> };
const next = (calendar as any).series["ons-mye"].next;

describe("the place page question (What is the population of X in <year>?)", () => {
  it("takes its year from the build, not from copy", () => {
    const epoch = Number(process.env.SOURCE_DATE_EPOCH);
    const expected = (Number.isFinite(epoch) && epoch > 0 ? new Date(epoch * 1000) : new Date()).getUTCFullYear();
    expect(ANSWER_YEAR).toBe(expected);
    // The page and the helper never type a year into the heading.
    const page = fs.readFileSync("src/pages/places/[slug].astro", "utf8");
    expect(page).toContain("populationQuestion(displayName, placeMye.population)");
    expect(fs.readFileSync("src/lib/population-question.ts", "utf8")).not.toMatch(/What is the population of [^?$\n]*\b20\d\d\b/);
  });

  it("asks about a year ONS has not yet estimated, so 'no estimate yet' is true", () => {
    expect(ANSWER_YEAR).toBeGreaterThan(MYE_LATEST_YEAR);
    expect(() => populationQuestion("Burnley", 1, MYE_LATEST_YEAR)).toThrow();
  });

  it("repeats ONS's figure, table and date for every council and no figure of its own (R634)", () => {
    for (const a of getPublicPlaceAreas()) {
      const pop = mye.areas[a.areaCode].series[String(MYE_LATEST_YEAR)];
      const name = plainPlaceName(a.areaCode, a.areaName);
      const q = populationQuestion(name, pop);
      expect(q.heading).toBe(`What is the population of ${name} in ${ANSWER_YEAR}?`);
      const text = q.sentences.join(" ");
      expect(text).toContain(`${pop.toLocaleString("en-GB")} residents (ONS, table MYE4, published ${MYE_PUBLISHED})`);
      // Every number in the answer is the ONS figure, a year, or a date from the calendar.
      const numbers = text.match(/\d+(?:,\d{3})*/g) ?? [];
      const allowed = new Set([pop.toLocaleString("en-GB"), String(ANSWER_YEAR), String(MYE_LATEST_YEAR), String(MYE_LATEST_YEAR + 1), ...(MYE_PUBLISHED ?? "").match(/\d+/g)!, ...(next?.stated ?? "").match(/\d+/g) ?? [], ...(next ? new Date(next.accessed).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).match(/\d+/g)! : []), "4"]);
      for (const n of numbers) expect(allowed.has(n), `${n} in ${text}`).toBe(true);
      expect(text).toMatch(/does not make an estimate of its own/);
      expect(DASHES.test(`${q.heading} ${text}`)).toBe(false);
    }
  });

  it("says only what the release calendar holds about the next estimate", () => {
    const text = populationQuestion("Burnley", 100).sentences.join(" ");
    if (next?.quote) {
      expect(text).toContain(next.quote.replace(/^The /, "the ").replace(/\.$/, ""));
      expect(text).toContain("has not given a date");
    } else {
      expect(text).toContain("has not announced when it will be published");
    }
  });
});
