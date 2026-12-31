import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { UK_PUBLISH_TOKEN, UK_RELEASE_DATE, fillUkPublishDate, ukReleaseDate, ukReleaseDay } from "../src/lib/uk-release";
import { V81_PUBLISH_TOKEN } from "../src/lib/v81-publish";

describe("the UK release date (src/lib/uk-release.ts)", () => {
  it("is an ISO date once set, and reads as the copy writes dates", () => {
    if (UK_RELEASE_DATE !== null) expect(UK_RELEASE_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ukReleaseDate("2027-01-07")).toBe("2027-01-07");
    expect(ukReleaseDay("2027-01-07")).toBe("7 January 2027");
    expect(fillUkPublishDate(`Correction, ${UK_PUBLISH_TOKEN}.`, "2027-01-07")).toBe("Correction, 7 January 2027.");
    expect(() => ukReleaseDay("7 January 2027")).toThrow(/not an ISO date/);
  });
  it("stops a token from being published undated, and leaves other text alone", () => {
    expect(() => fillUkPublishDate(UK_PUBLISH_TOKEN, null)).toThrow(/is not set/);
    expect(fillUkPublishDate(`No date. ${V81_PUBLISH_TOKEN}`, null)).toBe(`No date. ${V81_PUBLISH_TOKEN}`);
  });
  it("is set before any finding carries its token", () => {
    const used = readdirSync("src/content/findings").filter((f) => readFileSync(`src/content/findings/${f}`, "utf8").includes(UK_PUBLISH_TOKEN));
    if (UK_RELEASE_DATE === null) expect(used).toEqual([]);
  });
});
