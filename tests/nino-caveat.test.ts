import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ninoHistorical from "../src/data/live/nino-historical.json";
import {
  DWP_NINO_BULLETIN,
  NINO_CAVEAT_MARKER,
  NINO_LATEST_YEAR,
  ninoCaveatText,
  siteUkNinoTotal
} from "../src/lib/nino-caveat";
import {
  GEOGRAPHY,
  MEASURE,
  NATIONALITY,
  QTR_FIELD,
  STATXPLORE_KEY_VAR,
  cellCount,
  councilByQuarterBody,
  requireStatXploreKey,
  ukByQuarterBody
} from "../scripts/lib/statxplore-nino-totals.mjs";

/**
 * NINo registration totals are sums of Stat-Xplore cells by nationality, which DWP
 * perturbs, so they fall short of DWP's own totals (audit: Reports repo,
 * Website_Audits/ukd_nino_live_check_2026-12-02.md). Until a fresh extract replaces
 * them, every page outside the place pages that draws a NINo total carries the caveat.
 * Place pages are frozen until the search read on or after 5 December 2026 and are
 * left out here on purpose.
 */

const root = path.resolve(".");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const DASHES = /[–—]|&mdash;|&ndash;|&#821[12];| - /;

const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });

describe("NINo total caveat", () => {
  it("pins the DWP bulletin year to the latest year the site holds", () => {
    // A refresh that adds 2026 breaks this, so the caveat cannot quietly compare
    // a new site year with last year's DWP figure.
    expect(NINO_LATEST_YEAR).toBe(DWP_NINO_BULLETIN.year);
  });

  it("reads the site's UK figure from the same file the national page draws", () => {
    const nh = ninoHistorical as { years: number[]; national: { totalByYear: number[] } };
    expect(siteUkNinoTotal()).toBe(nh.national.totalByYear[nh.years.indexOf(2025)]);
    expect(siteUkNinoTotal()).toBe(569659);
    expect(DWP_NINO_BULLETIN.ukTotal).toBe(610000);
  });

  it("names both figures, the bulletin and its date, without dashes", () => {
    const text = ninoCaveatText("Each yearly total here");
    expect(text).toContain(NINO_CAVEAT_MARKER);
    expect(text).toContain("569,659");
    expect(text).toContain("610,000");
    expect(text).toContain(DWP_NINO_BULLETIN.title);
    expect(text).toContain("26 February 2026");
    expect(text).toContain("Disclosure control");
    expect(text).not.toMatch(DASHES);
  });

  it("is on every page outside the place pages that reads a NINo total", () => {
    const readers = walk("src/pages")
      .filter((f) => !f.startsWith("src/pages/places/"))
      .filter((f) => /nino-(dashboard|historical)\.json/.test(read(f)));
    expect(readers.sort()).toEqual(["src/pages/compare.astro", "src/pages/national.astro"]);
    for (const f of readers) {
      const src = read(f);
      expect(src, f).toMatch(/from "\.\.\/lib\/nino-caveat"/);
      expect(src, f).toMatch(/class="[^"]*nino-caveat[^"]*">[^<]*\{ninoCaveatText\(/);
    }
  });

  it("is in the built pages when a build is present", () => {
    for (const page of ["dist/national/index.html", "dist/compare/index.html"]) {
      const file = path.join(root, page);
      if (!fs.existsSync(file)) continue;
      const html = fs.readFileSync(file, "utf8").replaceAll("&#39;", "'").replaceAll("&#x27;", "'");
      expect(html, page).toContain(NINO_CAVEAT_MARKER);
    }
  });
});

describe("finding nino-24-year-arc", () => {
  const file = "src/content/findings/nino-24-year-arc.md";
  const text = read(file);
  const [, frontmatter, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];

  it("keeps the collection's required fields and enum values", () => {
    for (const field of ["headline", "date", "stat_value", "stat_label", "source_url", "summary"]) {
      expect(frontmatter, field).toMatch(new RegExp(`^${field}: "`, "m"));
    }
    expect(frontmatter).toMatch(/^category: migration$/m);
    expect(frontmatter).toMatch(/^updated: "2026-12-03"$/m);
  });

  it("carries a dated correction and no longer claims the totals reconcile", () => {
    expect(body).toContain("> **Correction, 3 December 2026.**");
    const unquoted = body.split("\n").filter((l) => !l.startsWith(">")).join("\n");
    expect(unquoted).not.toMatch(/reconcile/i);
    expect(body).toContain("610,000");
    expect(body).toContain("680,000");
  });

  it("marks every share as a share of the summed total", () => {
    expect(body).toContain("| Share of summed total |");
    expect(body).toContain("| Share of summed 24-year total |");
    expect(frontmatter).toContain("22.8% of the summed total");
  });

  it("has no dashes in the prose", () => {
    expect(text).not.toMatch(DASHES);
  });
});

describe("added reader text has no dashes", () => {
  it("in the release entry", () => {
    const releases = read("src/lib/releases.ts");
    const entry = releases.slice(releases.indexOf('date: "2026-12-03"'), releases.indexOf('date: "2026-12-01"'));
    expect(entry).toContain("National Insurance number");
    expect(entry).not.toMatch(DASHES);
  });
});

describe("fetch-nino-totals guard and request bodies", () => {
  it("returns the key when set, and stops naming only the variable when not", () => {
    expect(requireStatXploreKey({ [STATXPLORE_KEY_VAR]: "x" }, () => {}, () => {})).toBe("x");
    const logs: string[] = [];
    let code: number | null = null;
    for (const env of [{}, { [STATXPLORE_KEY_VAR]: "  " }]) {
      requireStatXploreKey(env, (c: number) => { code = c; }, (m: string) => logs.push(m));
      expect(code).toBe(2);
    }
    expect(logs[0]).toContain(`${STATXPLORE_KEY_VAR} is not set, so nothing was requested from Stat-Xplore`);
  });

  it("exits before fetch() when the variable is absent", () => {
    const preload = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nino-guard-")), "trap.mjs");
    fs.writeFileSync(preload, 'globalThis.fetch = () => { process.stderr.write("FETCH CALLED\\n"); process.exit(99); };\n');
    const env = { ...process.env };
    delete env[STATXPLORE_KEY_VAR];
    const run = spawnSync(process.execPath, ["--import", preload, "scripts/fetch/fetch-nino-totals.mjs"], {
      cwd: root,
      encoding: "utf8",
      env
    });
    expect(run.stderr).not.toContain("FETCH CALLED");
    expect(run.status, run.stderr).toBe(2);
    expect(run.stderr).toContain(`${STATXPLORE_KEY_VAR} is not set`);
  });

  it("asks for geography by quarter and UK by quarter, never by nationality", () => {
    const geo = councilByQuarterBody(2002, 2025);
    const uk = ukByQuarterBody(2002, 2025);
    expect(geo).toEqual({
      database: "str:database:Ninos",
      measures: [MEASURE],
      dimensions: [[GEOGRAPHY], [QTR_FIELD]],
      recodes: { [QTR_FIELD]: { map: expect.any(Array), total: false } }
    });
    expect(uk.dimensions).toEqual([[QTR_FIELD]]);
    for (const body of [geo, uk]) {
      expect(JSON.stringify(body)).not.toContain(NATIONALITY);
      expect(JSON.stringify(body)).not.toContain("NEWNAT");
      const map = body.recodes[QTR_FIELD].map;
      expect(map).toHaveLength(96);
      expect(map[0]).toEqual(["str:value:Ninos:F_NINO_QTR:QTR_NAME:C_NINO_QTR:200203"]);
      expect(map[95]).toEqual(["str:value:Ninos:F_NINO_QTR:QTR_NAME:C_NINO_QTR:202512"]);
    }
    expect(cellCount(geo)).toBe(34848);
    expect(cellCount(geo)).toBeLessThan(1_000_000);
    expect(() => councilByQuarterBody(2001, 2025)).toThrow();
    expect(() => councilByQuarterBody(2025, 2024)).toThrow();
  });
});
