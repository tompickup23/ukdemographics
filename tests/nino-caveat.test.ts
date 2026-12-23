import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ninoHistorical from "../src/data/live/nino-historical.json";
import ninoDashboard from "../src/data/live/nino-dashboard.json";
import ninoDemographic from "../src/data/live/nino-demographic-profile.json";
import {
  DWP_NINO_BULLETIN,
  DWP_NINO_BULLETIN_DECEMBER,
  NINO_BREAKDOWN_MARKER,
  NINO_LATEST_PERIOD,
  NINO_LATEST_YEAR,
  NINO_TOTALS_MARKER,
  ninoBreakdownText,
  ninoPeriodTotalsText,
  ninoTotalsText,
  siteUkNinoTotal
} from "../src/lib/nino-caveat";
import {
  GEOGRAPHY,
  GEOGRAPHY_2011,
  MEASURE,
  NATIONALITY,
  QTR_FIELD,
  STATXPLORE_KEY_VAR,
  calendarYearGroups,
  cellCount,
  councilByPeriodBody,
  councilByQuarterBody,
  quarterCodes,
  requireStatXploreKey,
  ukByPeriodBody,
  ukByQuarterBody,
  yearEndingGroup
} from "../scripts/lib/statxplore-nino-totals.mjs";

/**
 * How every page that shows a NINo total says how it is counted. PR 194 (3 to 12 December
 * 2026) added a caveat that the totals were sums of perturbed nationality cells and fell
 * short of DWP's own. Since 23 December 2026 each total is one Stat-Xplore cell
 * (tests/nino-totals.test.ts checks them against DWP), and the note says so; the counts by
 * nationality, and by age band and sex, are cells of finer tables and need not add up to
 * the total, and the note says that too.
 */

const root = path.resolve(".");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const DASHES = /[–—]|&mdash;|&ndash;|&#821[12];| - /;

const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });

describe("NINo layout spec markers", () => {
  it("writes out the same markers as nino-caveat.ts", () => {
    const spec = fs.readFileSync(path.resolve("tests/nino-caveat-layout.spec.ts"), "utf8");
    expect(spec).toContain(`const NINO_TOTALS_MARKER = ${JSON.stringify(NINO_TOTALS_MARKER)};`);
    expect(spec).toContain(`const NINO_BREAKDOWN_MARKER = ${JSON.stringify(NINO_BREAKDOWN_MARKER)};`);
  });
});

describe("NINo totals note", () => {
  it("pins the bulletins to the periods the site holds", () => {
    // A refresh that adds 2026 or a later year ending breaks this, so the note cannot
    // set a new site figure beside an old DWP one.
    expect(String(NINO_LATEST_YEAR) in DWP_NINO_BULLETIN_DECEMBER.ukTotals).toBe(true);
    expect(NINO_LATEST_PERIOD.key in DWP_NINO_BULLETIN.ukTotals).toBe(true);
  });

  it("reads the site's UK figure from the same file the national page draws", () => {
    const nh = ninoHistorical as { years: number[]; national: { totalByYear: number[] } };
    expect(siteUkNinoTotal()).toBe(nh.national.totalByYear[nh.years.indexOf(2025)]);
    expect(siteUkNinoTotal()).toBe(606228);
  });

  it("names the count, DWP's rounded figure, the bulletin and its date, without dashes", () => {
    const text = ninoTotalsText("Each yearly total here");
    expect(text).toContain(NINO_TOTALS_MARKER);
    expect(text).toContain("606,228");
    expect(text).toContain("610,000");
    expect(text).toContain(DWP_NINO_BULLETIN_DECEMBER.title);
    expect(text).toContain("26 February 2026");
    expect(text).not.toMatch(/so it is not DWP's own total/);
    const period = ninoPeriodTotalsText("Burnley's total");
    expect(period).toContain(NINO_TOTALS_MARKER);
    expect(period).toContain("year ending March 2026");
    expect(period).toContain("561,508");
    expect(period).toContain("560,000");
    expect(period).toContain("21 May 2026");
    const breakdown = ninoBreakdownText("by nationality");
    expect(breakdown).toContain(NINO_BREAKDOWN_MARKER);
    expect(breakdown).toContain("Disclosure control");
    for (const t of [text, period, breakdown]) expect(t).not.toMatch(DASHES);
  });

  it("is on every page outside the place pages that reads a NINo total", () => {
    const readers = walk("src/pages")
      .filter((f) => !f.startsWith("src/pages/places/"))
      .filter((f) => /nino-(dashboard|historical)\.json/.test(read(f)));
    expect(readers.sort()).toEqual(["src/pages/compare.astro", "src/pages/national.astro"]);
    for (const f of readers) {
      const src = read(f);
      expect(src, f).toMatch(/from "\.\.\/lib\/nino-caveat"/);
      expect(src, f).toMatch(/class="[^"]*nino-caveat[^"]*">[^<]*\{nino(Period)?TotalsText\(/);
    }
  });

  it("is in the built pages when a build is present", () => {
    for (const page of ["dist/national/index.html", "dist/compare/index.html"]) {
      const file = path.join(root, page);
      if (!fs.existsSync(file)) continue;
      const html = fs.readFileSync(file, "utf8").replaceAll("&#39;", "'").replaceAll("&#x27;", "'");
      expect(html, page).toContain(NINO_TOTALS_MARKER);
      expect(html, page).not.toContain("so it is not DWP's own total");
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
    expect(frontmatter).toMatch(/^updated: "2026-12-23"$/m);
  });

  it("carries the dated corrections and no longer claims the totals reconcile", () => {
    expect(body).toContain("> **Correction, 23 December 2026.**");
    expect(body).toContain("> **Correction, 3 December 2026.**");
    const unquoted = body.split("\n").filter((l) => !l.startsWith(">")).join("\n");
    expect(unquoted).not.toMatch(/reconcile/i);
    expect(body).toContain("610,000");
    expect(body).toContain("680,000");
  });

  it("gives every share as a share of the one-cell total", () => {
    const unquoted = body.split("\n").filter((l) => !l.startsWith(">")).join("\n");
    expect(unquoted).toContain("| Share of total |");
    expect(unquoted).toContain("| Share of 24-year total |");
    expect(unquoted).not.toMatch(/summed/i);
    expect(frontmatter).toContain("21.4% of the total");
    expect(frontmatter).not.toMatch(/summed/);
  });

  it("has no dashes in the prose", () => {
    expect(text).not.toMatch(DASHES);
  });
});

describe("added reader text has no dashes", () => {
  it("in the release entry", () => {
    // Each release entry is a module of its own under src/lib/release-entries/.
    const releases = read("src/lib/release-entries/2026-12-12-02-national-insurance-number-totals-are-sums-of-nationality.ts");
    const start = releases.indexOf("National Insurance number totals are sums of nationality counts");
    expect(start).toBeGreaterThan(-1);
    const entry = releases.slice(releases.lastIndexOf("date:", start), releases.indexOf("sourceUrl:", start));
    expect(entry).toMatch(/^date: "2026-12-12"/);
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

  it("asks for each year as one recode item, so DWP returns it as one cell", () => {
    expect(GEOGRAPHY).toContain("MASTERGEOG21_LA_TO_REGION_NI");
    expect(GEOGRAPHY_2011).not.toBe(GEOGRAPHY);
    expect(quarterCodes(2026, 2026, "202603")).toEqual(["202603"]);
    expect(() => quarterCodes(2026, 2026, "202604")).toThrow();
    const years = calendarYearGroups(2002, 2025);
    expect(years).toHaveLength(24);
    expect(years[23]).toEqual(["202503", "202506", "202509", "202512"]);
    expect(yearEndingGroup("202603")).toEqual(["202506", "202509", "202512", "202603"]);
    const groups = [...years, yearEndingGroup("202503"), yearEndingGroup("202603")];
    const geo = councilByPeriodBody(groups);
    const uk = ukByPeriodBody(groups);
    for (const body of [geo, uk]) {
      expect(JSON.stringify(body)).not.toContain("NEWNAT");
      expect(body.recodes[QTR_FIELD].map).toHaveLength(26);
      expect(body.recodes[QTR_FIELD].map[25]).toEqual(
        ["202506", "202509", "202512", "202603"].map((q) => `str:value:Ninos:F_NINO_QTR:QTR_NAME:C_NINO_QTR:${q}`)
      );
    }
    expect(geo.dimensions).toEqual([[GEOGRAPHY], [QTR_FIELD]]);
    expect(uk.dimensions).toEqual([[QTR_FIELD]]);
  });
});

describe("NINo notes on place pages", () => {
  const nh = ninoHistorical as any;
  const dash = (ninoDashboard as any).areas as Record<string, { totalRollingYear: number }>;
  const demog = (ninoDemographic as any).areas as Record<string, { rollingYearTotal: number }>;
  const i2025 = nh.years.indexOf(2025);
  // A large city, a small district, a Welsh council (no #nino section), and Burnley.
  const SAMPLE = [
    { slug: "birmingham", code: "E08000025" },
    { slug: "ribble-valley", code: "E07000124" },
    { slug: "cardiff", code: "W06000015" },
    { slug: "burnley", code: "E07000117" },
  ];

  it("reads the notes from nino-caveat.ts in all three NINo sections", () => {
    const src = read("src/pages/places/[slug].astro");
    expect(src).toMatch(/from "\.\.\/\.\.\/lib\/nino-caveat"/);
    const section = (id: string) => {
      const start = src.indexOf(`id="${id}"`);
      return src.slice(start, src.indexOf("</section>", start));
    };
    expect(section("nino")).toMatch(/class="section-note nino-caveat">\{ninoPeriodTotalsText\(/);
    expect(section("nino")).toMatch(/ninoBreakdownText\("by nationality"\)/);
    expect(section("nino-history")).toMatch(/class="section-note nino-caveat">\{ninoTotalsText\(/);
    expect(section("nino-demographic")).toMatch(/ninoPeriodTotalsText\(/);
    expect(section("nino-demographic")).toMatch(/ninoBreakdownText\("by age band and sex"\)/);
    expect(src).not.toMatch(/ninoTwoCounts|ninoCaveatText|ninoDemographicCaveatText/);
    // Inside each section, after the figures: never above the lead.
    for (const id of ["nino", "nino-history", "nino-demographic"]) {
      expect(section(id).indexOf("nino-caveat"), id).toBeGreaterThan(section(id).indexOf('class="section-desc"'));
    }
  });

  it("shows one count for the year ending March in #nino and #nino-demographic", () => {
    for (const [code, a] of Object.entries(dash)) if (demog[code]) expect(a.totalRollingYear, code).toBe(demog[code].rollingYearTotal);
  });

  it("is in the built place pages when a build is present, with no second count for the same months", () => {
    for (const p of SAMPLE) {
      const file = path.join(root, "dist/places", p.slug, "index.html");
      if (!fs.existsSync(file)) continue;
      const html = fs.readFileSync(file, "utf8").replaceAll("&#39;", "'").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
      const section = (id: string) => {
        const start = html.indexOf(`id="${id}"`);
        return start < 0 ? null : html.slice(start, html.indexOf("</section>", start));
      };
      const ye = demog[p.code].rollingYearTotal.toLocaleString("en-GB");
      if (dash[p.code]) {
        expect(section("nino"), p.slug).toContain(NINO_TOTALS_MARKER);
        expect(section("nino"), p.slug).toContain(NINO_BREAKDOWN_MARKER);
        expect(section("nino"), p.slug).toContain(ye);
      } else expect(section("nino"), p.slug).toBeNull();
      const hist = section("nino-history")!;
      expect(hist, p.slug).toContain(NINO_TOTALS_MARKER);
      expect(hist, p.slug).toContain("a different 12 months");
      const demo = section("nino-demographic")!;
      expect(demo, p.slug).toContain(NINO_TOTALS_MARKER);
      expect(demo, p.slug).toContain(NINO_BREAKDOWN_MARKER);
      expect(demo, p.slug).toContain(`${ye} NINo registrations`);
      expect(demo, p.slug).toContain("year ending March 2026");
      expect(demo, p.slug).not.toContain("from two DWP tables");
      expect(nh.areas[p.code].totalByYear[i2025]).toBeGreaterThan(0);
    }
  });
});
