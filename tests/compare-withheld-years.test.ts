/**
 * /compare/ shows no projected figure for a year the place page withholds (31 December
 * 2026), with the switch off and on each fixture of the UK release. It had read ethnic-projections.json directly and showed 2051 for Barnet, Enfield,
 * Hackney and Haringey. Council codes and years are read from the data file, none typed.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";

import { FIXTURES, makeFixture } from "./fixtures/uk-projections/make.mjs";
import { COMPARE_PROJECTION_YEAR, compareProjection } from "../src/lib/compare-projection";
import { stoppedCouncils } from "../src/lib/stopped-years";
import type { ProjectionFiles } from "../src/lib/uk-projection-types";
import { LIVE_FILES } from "../src/lib/uk-projections";

const page = fs.readFileSync("src/pages/compare.astro", "utf8");
const live = JSON.parse(fs.readFileSync("src/data/live/ethnic-projections.json", "utf8"));
const sets: [string, any, ProjectionFiles][] = [["live", live.areas, LIVE_FILES], ...FIXTURES.map((n): [string, any, ProjectionFiles] => { const f = makeFixture(n) as any; return [n, f.published.areas, f]; })];

describe.each(sets)("/compare/ and withheld projection years, %s", (_name, areas, files) => {
  it("gives no 2051 figure exactly where the data file withholds 2051", () => {
    const year = Number(COMPARE_PROJECTION_YEAR), stopped: string[] = [];
    for (const [code, a] of Object.entries(areas) as [string, any][]) {
      const held = a.projections?.[COMPARE_PROJECTION_YEAR]?.white_british ?? null;
      const withheld = a.withheldYears.includes(year);
      const shown = compareProjection(code, files);
      expect(shown.wbi2051, a.areaName).toBe(withheld ? null : held);
      expect(shown.wbi2051Withheld, a.areaName).toBe(withheld && held != null);
      expect(shown.wbi2051ShownTo, a.areaName).toBe(shown.wbi2051Withheld ? a.withheldBecause.firstYear - 10 : null);
      if (withheld) stopped.push(a.areaName);
    }
    expect(stopped.length).toBeGreaterThan(0);
    const named = stoppedCouncils(COMPARE_PROJECTION_YEAR, Object.keys(areas), files);
    expect(named.map((c) => c.name)).toEqual(stopped.sort((x, y) => x.localeCompare(y)));
    for (const c of named) expect(c.reason, c.name).toMatch(/^At the same rate, .+\.$/);
  });
});

describe("/compare/", () => {
  it("takes its projected figure from that rule and reads none from the file itself", () => {
    expect(page).toContain("compareProjection(code)");
    expect(page).not.toMatch(/projections\??\.?\[/);
    expect(page).not.toContain("2061");
  });
});
