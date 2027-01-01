/**
 * The projected years on each map surface are a reviewed setting (R851): one value per
 * surface in src/lib/map/projection-surfaces.ts, read by that surface and nothing else.
 * Changing a value means changing this test too.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROJECTION_SURFACES, projectionsOn } from "../src/lib/map/projection-surfaces";
import { placeCardSpecs, isProjectedCard } from "../src/lib/map/cards";
import { TIMELINE_PROJECTED_YEARS, SHARE_YEARS } from "../src/lib/map/timeline";
import { placeMap } from "../src/lib/map/place";
import { groupProjection } from "../src/lib/map/group-projection";
import { countyFrame, countyCodes, regionFrame } from "../src/lib/map/geo";
import { PROJECTED_YEARS } from "../src/lib/map/indicators";

const read = (p: string) => fs.readFileSync(p, "utf8");

describe("projection surfaces", () => {
  it("pins every surface's setting", () => {
    expect(PROJECTION_SURFACES).toEqual({ timeline: true, county: true, region: true, place: true, cards: false });
    expect(Object.isFrozen(PROJECTION_SURFACES)).toBe(true);
  });

  it("has each surface read its own setting", () => {
    const readers: Record<string, [string, RegExp]> = {
      timeline: ["src/lib/map/timeline.ts", /projectionsOn\('timeline'\)/],
      place: ["src/lib/map/place.ts", /projectionsOn\("place"\)/],
      cards: ["src/lib/map/cards.ts", /projectionsOn\("cards"\)/],
      county: ["src/pages/places/counties/[county].astro", /<GroupMaps frame=\{frame\} surface="county" \/>/],
      region: ["src/pages/places/regions/[region].astro", /<GroupMaps [^>]*surface="region" \/>/]
    };
    expect(Object.keys(readers).sort()).toEqual(Object.keys(PROJECTION_SURFACES).sort());
    for (const [surface, [file, re]] of Object.entries(readers)) expect(read(file), surface).toMatch(re);
    expect(read("src/components/GroupMaps.astro")).toContain("projectionsOn(surface)");
  });

  it("leaves no other switch: no environment flag, and no literal projections: true outside the gated module", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== "data") walk(p); continue; }
        if (!/\.(ts|astro|mjs|js)$/.test(p)) continue;
        // Code only: comments may describe the option.
        const s = read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
        if (/MAPS_PROJECTIONS/.test(s)) hits.push(`${p}: MAPS_PROJECTIONS`);
        // group-projection.ts builds the projected-only indicator; GroupMaps calls it only where its surface is on.
        if (/projections:\s*true/.test(s) && p !== path.join("src", "lib", "map", "group-projection.ts")) hits.push(`${p}: projections: true`);
      }
    };
    walk("src"); walk("scripts"); walk("public/scripts");
    expect(read(".github/workflows/deploy.yml")).not.toMatch(/MAPS_PROJECTIONS/);
    expect(hits).toEqual([]);
  });

  it("gives each surface the projected years exactly when it is on", { timeout: 120_000 }, () => {
    expect(TIMELINE_PROJECTED_YEARS).toEqual(projectionsOn("timeline") ? PROJECTED_YEARS : []);
    expect(SHARE_YEARS).toEqual([2011, 2021, ...TIMELINE_PROJECTED_YEARS]);
    const eth = placeMap("E07000117").measures.find((m) => m.key === "e")!;
    expect(eth.years).toEqual(projectionsOn("place") ? [2011, 2021, ...PROJECTED_YEARS] : [2011, 2021]);
    const projected = placeCardSpecs("E07000117").filter(isProjectedCard);
    expect(projected.map((c) => `${c.name}.${c.format}`)).toEqual(projectionsOn("cards")
      ? ["white-british-share-2031-portrait.png", "white-british-share-2031-portrait.webp", "white-british-share-2041-portrait.png", "white-british-share-2041-portrait.webp"]
      : []);
    // The Open Graph card is population change whatever the setting (decision P2).
    expect(placeCardSpecs("E07000117")[0]).toMatchObject({ indicator: "population_change", template: "og" });
  });
});

describe("projected county and region maps", () => {
  const frames = [regionFrame("london"), regionFrame("wales"), countyFrame(countyCodes()[0].code)].filter(Boolean);

  it("holds both projected years in one map, and states projection, model and year", { timeout: 120_000 }, () => {
    for (const f of frames) {
      const g = groupProjection(f);
      expect(g.svg).toContain('data-j-years="2031 2041"');
      expect(g.svg).toContain("PROJECTION · MODEL 8.2");
      expect(g.svg).toMatch(/data-j-t-2041="2041 projection"|2031 projection/);
      expect(g.notes[0]).toBe("2031 and 2041 figures are projections from model 8.2: central figures, not counts. No range is drawn on the map; the range for each council is in the table.");
    }
  });

  it("gives every council A to Z with a range beside each shown figure, and none beside n/a", { timeout: 120_000 }, () => {
    const proj = JSON.parse(read("src/data/live/ethnic-projections.json"));
    for (const f of frames) {
      const g = groupProjection(f);
      expect(g.rows.map((r) => r.code)).toEqual(f.members);
      expect(g.rows.map((r) => r.name)).toEqual([...g.rows.map((r) => r.name)].sort((a, b) => a.localeCompare(b)));
      for (const r of g.rows) for (const c of r.years) {
        if (c.value === "n/a") { expect(c.range).toBe(proj.areas[r.code].withheldYears.includes(c.year) ? "Stopped: see the note under the table" : ""); continue; }
        expect(c.value).toBe(`${proj.areas[r.code].projections[String(c.year)].white_british.toFixed(1)}%`);
        const b = proj.areas[r.code].ranges.years[String(c.year)].white_british;
        expect(c.range).toBe(b.low <= 0 ? `up to ${b.high.toFixed(1)}% (low end at the 0% floor)` : `${b.low.toFixed(1)}% to ${b.high.toFixed(1)}%`);
      }
    }
  });

  it("states a level only for 2031 and never for London", { timeout: 120_000 }, () => {
    const london = groupProjection(regionFrame("london")).notes.join(" ");
    expect(london).not.toMatch(/\d+ per cent/);
    for (const f of frames) for (const n of groupProjection(f).notes) if (/per cent/.test(n)) {
      expect(n).not.toMatch(/2041/);
      expect(n).toMatch(/2031/);
    }
  });
});
