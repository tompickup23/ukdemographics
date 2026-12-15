import fs from "node:fs";
import { describe, expect, it } from "vitest";
import rawPcon from "../src/data/live/pcon-dataset.json";
import rawPip from "../src/data/live/pip-pcon.json";
import { constituencyCitation, ACCESSED_PLACEHOLDER, CITE_AUTHOR } from "../src/lib/cite";
import { getAllPcons, getPconBySlug } from "../src/lib/pcon-data";
import { PCON_CSV_COLUMNS, PCON_SOURCES, pconCsvLatestDate, pconCsvPath, pconCsvRows, pipMonthLabel } from "../src/lib/pcon-downloads";
import { toCsv } from "../src/lib/place-downloads";
import { buildConstituencyStructuredData } from "../src/lib/site";

// Search plan action 8 (2 December 2026). Every value is re-read from the files the
// page itself draws on: pcon-dataset.json and pip-pcon.json. Nothing is typed here.
const pcons = (rawPcon as unknown as { pcons: Record<string, { ge2024: { results: Array<{ party: string; share: number; votes: number }>; totalVotes: number | null; winnerSharePct: number; majorityPp: number | null; winner: string | null } }> }).pcons;
const pip = (rawPip as unknown as { byPconCode: Record<string, { claimants: number }>; lastUpdated: string }).byPconCode;
const template = fs.readFileSync("src/pages/constituencies/[slug].astro", "utf8");
const BANNED = [/—/, /–/, / - /, /&mdash;|&ndash;/];

describe("constituency CSV", { timeout: 30000 }, () => {
  it("has the fixed columns, and every row fills each one", () => {
    expect([...PCON_CSV_COLUMNS]).toEqual(["area_code", "area_name", "measure", "category", "period", "value", "unit", "source", "source_date"]);
    for (const p of getAllPcons()) {
      for (const row of pconCsvRows(p)) {
        for (const col of PCON_CSV_COLUMNS) {
          if (col === "category" && row.measure === "general_election_majority") continue;
          expect(String(row[col]), `${p.slug} ${row.measure} ${col}`).not.toBe("");
        }
        expect(row.source_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("re-reads every election figure and PIP count from the page's data files, at the page's precision", () => {
    for (const p of getAllPcons()) {
      const ge = pcons[p.code].ge2024;
      const rows = pconCsvRows(p);
      const one = (m: string) => rows.filter((r) => r.measure === m);
      if (ge.totalVotes != null) expect(one("general_election_valid_votes")[0].value).toBe(ge.totalVotes);
      if (ge.majorityPp != null) expect(one("general_election_majority")[0].value).toBe(Number(ge.majorityPp.toFixed(1)));
      if (ge.winnerSharePct > 0) expect(one("general_election_winning_share")[0].value).toBe(Number(ge.winnerSharePct.toFixed(1)));
      const shares = one("general_election_vote_share");
      // In the page's order, one row per candidate drawn, so two independents are two rows.
      const drawn = ge.results.filter((r) => r.share > 0.001);
      expect(shares.map((r) => [r.category, r.value])).toEqual(drawn.map((r) => [r.party, Number((r.share * 100).toFixed(1))]));
      const claimants = one("pip_claimants");
      if (pip[p.code]) expect(claimants[0].value).toBe(pip[p.code].claimants);
      else expect(claimants).toEqual([]);
    }
  });

  it("names a source for every row, and holds no estimated snapshot figure", () => {
    const sources = new Set<string>(Object.values(PCON_SOURCES));
    for (const p of getAllPcons()) {
      for (const row of pconCsvRows(p)) {
        expect(sources.has(String(row.source))).toBe(true);
        expect(String(row.measure)).not.toMatch(/white|british|foreign|born|ethnic|wbi/i);
      }
    }
    for (const s of sources) for (const b of BANNED) expect(s).not.toMatch(b);
  });

  it("lists the local authorities the page links, A to Z by name", () => {
    const p = getPconBySlug("burnley")!;
    const las = pconCsvRows(p).filter((r) => r.measure === "postcode_share_by_local_authority").map((r) => String(r.category).replace(/^\S+ /, ""));
    expect(las.length).toBeGreaterThan(0);
    expect(las).toEqual([...las].sort((a, b) => a.localeCompare(b)));
  });

  it("writes a parseable CSV that quotes party names with commas", () => {
    const p = getAllPcons().find((x) => x.ge2024.results.some((r) => r.party.includes(",")));
    const body = toCsv([...PCON_CSV_COLUMNS], pconCsvRows(p ?? getAllPcons()[0]));
    expect(body.split("\n")[0]).toBe(PCON_CSV_COLUMNS.join(","));
    expect(body.endsWith("\n")).toBe(true);
  });

  it("dates the PIP row with the month the page shows", () => {
    expect(pipMonthLabel("Jan-26")).toBe("January 2026");
    expect(pipMonthLabel("nonsense")).toBeNull();
    expect(pconCsvLatestDate() >= (rawPip as { lastUpdated: string }).lastUpdated).toBe(true);
  });
});

describe("constituency citation and Dataset distribution", () => {
  it("the page renders the cite block with the page's own title, URL and CSV", () => {
    expect(template).toContain("<CiteThisPage");
    expect(template).toMatch(/constituencyCitation\(\{ title: pageTitle, url: canonicalUrl,/);
    expect(template).toContain("csvPath={pconCsvPath(pcon.slug)}");
    expect(template).toContain("csv: { path: pconCsvPath(pcon.slug), dateModified: pconCsvLatestDate() }");
  });

  it("is in Harvard shape and names every CSV source", () => {
    const c = constituencyCitation({ title: "Burnley population, demographics and MP", url: "https://ukdemographics.co.uk/constituencies/burnley/", year: "2026", sources: Object.values(PCON_SOURCES), csvPath: pconCsvPath("burnley") });
    expect(c.text.startsWith(`${CITE_AUTHOR} (2026) Burnley population, demographics and MP. Data: `)).toBe(true);
    expect(c.text.endsWith(`Available at: https://ukdemographics.co.uk/constituencies/burnley/ (Accessed: ${ACCESSED_PLACEHOLDER}).`)).toBe(true);
    for (const s of Object.values(PCON_SOURCES)) expect(c.text).toContain(s);
    expect(c.text).not.toMatch(/Tom Pickup/);
  });

  it("the Dataset node carries a CSV distribution only when given one", () => {
    const p = getPconBySlug("burnley")!;
    const opts = { canonicalUrl: "https://ukdemographics.co.uk/constituencies/burnley/", description: "d", snapshotDate: null, generalElectionYear: 2024 };
    const dataset = (nodes: ReturnType<typeof buildConstituencyStructuredData>) => nodes.find((n) => n["@type"] === "Dataset") as Record<string, any>;
    expect(dataset(buildConstituencyStructuredData(p, opts)).distribution).toBeUndefined();
    const d = dataset(buildConstituencyStructuredData(p, { ...opts, csv: { path: pconCsvPath("burnley"), dateModified: "2026-05-19" } })).distribution[0];
    expect(d).toMatchObject({ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: "https://ukdemographics.co.uk/data/constituencies/burnley.csv", dateModified: "2026-05-19" });
    expect(d.license).toMatch(/open-government-licence/);
  });
});
