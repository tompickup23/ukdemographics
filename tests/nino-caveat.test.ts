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
  DWP_STATXPLORE_CONFIDENTIALITY,
  NINO_CAVEAT_MARKER,
  NINO_TWO_COUNTS_MARKER,
  ninoDemographicCaveatText,
  ninoTwoCountsText,
  siteUkNinoDemographicTotal,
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
 * them, every page that draws a NINo total carries the caveat. Place pages were added on
 * 12 December 2026, after the search freeze: the caveat sits in the notes of #nino and
 * #nino-history, and #nino-demographic carries the same point for the table by age and
 * sex, with one sentence saying why its count differs from the nationality count.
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
    expect(frontmatter).toMatch(/^updated: "2026-12-13"$/m);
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
});

describe("NINo caveat on place pages", () => {
  const nh = ninoHistorical as any;
  const dash = (ninoDashboard as any).areas as Record<string, { totalRollingYear: number; periodEnd: string }>;
  const demog = (ninoDemographic as any).areas as Record<string, { rollingYearTotal: number }>;
  const i2025 = nh.years.indexOf(DWP_NINO_BULLETIN.year);
  // A large city, a small district, a Welsh council (no #nino section), and Burnley.
  const SAMPLE = [
    { slug: "birmingham", code: "E08000025" },
    { slug: "ribble-valley", code: "E07000124" },
    { slug: "cardiff", code: "W06000015" },
    { slug: "burnley", code: "E07000117" },
  ];

  it("reads the same caveat from nino-caveat.ts in all three NINo sections", () => {
    const src = read("src/pages/places/[slug].astro");
    expect(src).toMatch(/from "\.\.\/\.\.\/lib\/nino-caveat"/);
    const section = (id: string) => {
      const start = src.indexOf(`id="${id}"`);
      return src.slice(start, src.indexOf("</section>", start));
    };
    expect(section("nino")).toMatch(/class="section-note nino-caveat">\{ninoCaveatText\(/);
    expect(section("nino-history")).toMatch(/class="section-note nino-caveat">\{ninoCaveatText\(/);
    expect(section("nino-demographic")).toMatch(/ninoDemographicCaveatText\(/);
    expect(section("nino-demographic")).toMatch(/ninoTwoCounts/);
    // Inside each section, after the figures: never above the lead.
    for (const id of ["nino", "nino-history", "nino-demographic"]) {
      expect(section(id).indexOf("nino-caveat"), id).toBeGreaterThan(section(id).indexOf('class="section-desc"'));
    }
  });

  it("compares like with like: the #nino rolling year is the calendar year the history and age tables give", () => {
    // The two counts sentence says both count the same 2025 registrations.
    for (const [code, a] of Object.entries(dash)) {
      expect(a.periodEnd, code).toBe("Oct-25 to Dec-25");
      expect(a.totalRollingYear, code).toBe(nh.areas[code].totalByYear[i2025]);
    }
    expect((ninoDemographic as any).source).toContain("January 2025 to December 2025");
    expect(siteUkNinoDemographicTotal()).toBe(Object.values(demog).reduce((s, a) => s + a.rollingYearTotal, 0));
  });

  it("words the age and sex caveat and the two counts sentence from DWP, without dashes", () => {
    const c = ninoDemographicCaveatText("This total");
    expect(c).toContain(NINO_CAVEAT_MARKER);
    expect(c).toContain("by age and sex");
    expect(c).toContain("601,460");
    expect(c).toContain("610,000");
    const t = ninoTwoCountsText("Burnley", 498, 611, "under New arrivals");
    expect(t).toContain(NINO_TWO_COUNTS_MARKER);
    expect(t).toContain('"is minimised if the statistic required is found direct from a tabulation rather than from aggregating more finely classified data"');
    expect(DWP_STATXPLORE_CONFIDENTIALITY.quote).toMatch(/^The effect of the introduced random error is minimised/);
    for (const text of [c, t]) expect(text).not.toMatch(DASHES);
  });

  it("is in the built place pages when a build is present", () => {
    for (const p of SAMPLE) {
      const file = path.join(root, "dist/places", p.slug, "index.html");
      if (!fs.existsSync(file)) continue;
      const html = fs.readFileSync(file, "utf8").replaceAll("&#39;", "'").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
      const section = (id: string) => {
        const start = html.indexOf(`id="${id}"`);
        return start < 0 ? null : html.slice(start, html.indexOf("</section>", start));
      };
      const nat = dash[p.code]?.totalRollingYear ?? nh.areas[p.code].totalByYear[i2025];
      const age = demog[p.code].rollingYearTotal;
      if (dash[p.code]) expect(section("nino"), p.slug).toContain(NINO_CAVEAT_MARKER);
      else expect(section("nino"), p.slug).toBeNull();
      expect(section("nino-history"), p.slug).toContain(NINO_CAVEAT_MARKER);
      const demo = section("nino-demographic")!;
      expect(demo, p.slug).toContain(NINO_CAVEAT_MARKER);
      expect(nat).not.toBe(age);
      expect(demo, p.slug).toContain(NINO_TWO_COUNTS_MARKER);
      expect(demo, p.slug).toContain(`The ${age.toLocaleString("en-GB")} here and the ${nat.toLocaleString("en-GB")} ${dash[p.code] ? "under New arrivals" : "for 2025 under Arrivals over the last 24 years"}`);
    }
  });
});
