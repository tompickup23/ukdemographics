/**
 * The invented files the pages of the UK release are built on (tests/fixtures/uk-projections/make.mjs).
 * That each is valid and adds up is held by tests/uk-projections.test.ts, which runs on every one.
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FIXTURES, FIXTURE_FILES, MARKER, makeFixture, writeFixture } from "./fixtures/uk-projections/make.mjs";
import { projectionFileErrors } from "../src/lib/uk-projections";

const LIVE = "src/data/live";
const dir = mkdtempSync(path.join(tmpdir(), "uk-fixture-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.each(FIXTURES)("fixture %s", (name) => {
  const files = makeFixture(name);

  it("is valid and carries the marker at the top of every file", () => {
    expect(projectionFileErrors(files)).toEqual([]);
    for (const file of Object.values(files)) expect(Object.entries(file)[0]).toEqual(["fixture", MARKER]);
  });

  it("is written as the three files a build swaps in", () => {
    const written = writeFixture(name, path.join(dir, name));
    for (const [part, file] of Object.entries(FIXTURE_FILES)) {
      expect(path.basename((written as any)[part])).toBe(file);
      expect(JSON.parse(readFileSync((written as any)[part], "utf8"))).toEqual((files as any)[part]);
    }
  });

  it("reuses the live records of England and Wales, adds a year in longer only, and changes no figure of theirs", () => {
    const live = JSON.parse(readFileSync(`${LIVE}/${FIXTURE_FILES.published}`, "utf8"));
    for (const [code, a] of Object.entries<any>(live.areas)) {
      const { withheldYears: _a, withheldBecause: _b, ...before } = a;
      const { withheldYears: _c, withheldBecause: _d, ...after } = files.published.areas[code];
      const extra = Object.keys(after.projections).filter((y) => !(y in a.projections));
      expect(extra).toHaveLength(name === "longer" ? 1 : 0);
      after.projections = Object.fromEntries(Object.entries(after.projections).filter(([y]) => !extra.includes(y)));
      expect(after, code).toEqual(before);
    }
  });
});

describe("fixtures stay out of the site", () => {
  it("no live data file carries the marker", () => {
    for (const f of readdirSync(LIVE)) if (f.endsWith(".json")) expect(readFileSync(path.join(LIVE, f), "utf8").includes(MARKER), f).toBe(false);
  });
  it("no workflow and no package script sets the fixture variable", () => {
    for (const f of [...readdirSync(".github/workflows").map((x) => `.github/workflows/${x}`), "package.json"]) expect(readFileSync(f, "utf8"), f).not.toContain("UKD_UK_FIXTURE");
  });
  it("refuses a name it does not have", () => expect(() => makeFixture("real")).toThrow(/no UK projection fixture/));
});
