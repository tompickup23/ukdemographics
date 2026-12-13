import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fx from "./fixtures/india-measures-jun-2026.json";

/**
 * The India finding, rewritten on 13 December 2026, checked against the cells it
 * uses: Home Office detailed datasets for the year ending June 2026 (sha256 for
 * each workbook in the fixture), the DWP bulletin, ONS Census 2021 and the
 * government's trade agreement explainer. The dated correction notice is left out
 * of the figure checks: it records the old figures on purpose.
 */

const text = readFileSync(join(process.cwd(), "src/content/findings/india-tops-every-table-2025.md"), "utf8");
const [, frontmatter, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
const field = (name: string) => frontmatter.match(new RegExp(`^${name}: "(.*)"$`, "m"))?.[1] ?? "";
const unquoted = body.split("\n").filter((l) => !l.trimStart().startsWith(">")).join("\n");
const flat = (s: string) => s.replace(/\*\*/g, "").replace(/[‘’]/g, "'").replace(/\s+/g, " ");
const prose = flat(unquoted);
const fmt = (n: number) => n.toLocaleString("en-GB");
const ord = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const DASHES = /[–—]|&[mn]dash;|&#821[12];| - /;

type Measure = (typeof fx.measures)[number];
const byId = Object.fromEntries(fx.measures.map((m) => [m.id, m])) as Record<string, Measure>;
const tableRow = (label: string) => prose.split("|").length && unquoted.split("\n").find((l) => l.startsWith(`| ${label} |`));

/** Rows of the rank table that come from a Home Office workbook, by label. */
const HO_ROWS: Array<[string, string]> = [
  ["Visitor visas", "visitor"],
  ["Skilled Worker visas", "skilledWorker"],
  ["Senior or Specialist Worker visas", "seniorSpecialist"],
  ["Health and Care Worker visas", "healthCare"],
  ["All sponsored work visas", "sponsoredWork"],
  ["Sponsored study visas", "study"],
  ["Graduate route extensions", "graduate"],
  ["Settlement", "settlement"],
  ["British citizenship", "citizenship"],
  ["EU Settlement Scheme", "euss"],
  ["Asylum claims", "asylum"],
  ["Returns from the UK", "returns"],
  ["Enforced returns", "enforcedReturns"]
];

describe("finding india-tops-every-table-2025", () => {
  it("keeps the collection's fields and today's revision date", () => {
    for (const f of ["headline", "date", "stat_value", "stat_label", "source_url", "source_label", "summary"]) {
      expect(field(f), f).not.toBe("");
    }
    expect(frontmatter).toMatch(/^category: migration$/m);
    expect(field("updated")).toBe("2026-12-13");
  });

  it("has no dashes anywhere a reader sees", () => {
    expect(text).not.toMatch(DASHES);
  });

  it("replaces the under-review note with a dated correction", () => {
    expect(body).not.toMatch(/Under review/);
    expect(body).toContain("> **Correction, 13 December 2026.**");
  });

  it("no longer claims India is first on every measure", () => {
    const everything = flat([field("headline"), field("summary"), unquoted].join(" "));
    expect(everything).not.toMatch(/tops every|first on every|every (published )?measure/i);
    expect(field("headline")).toMatch(/does not top every/);
  });

  it.each(HO_ROWS)("rank table row %s matches the workbook", (label, id) => {
    const m = byId[id];
    const row = tableRow(label);
    expect(row, label).toBeTruthy();
    const cells = row!.split("|").map((c) => c.trim());
    expect(cells[3]).toBe(fmt(m.india));
    expect(cells[4]).toBe(ord(m.rank));
    if (m.rank === 1) {
      expect(m.top[0].nationality).toBe("India");
      expect(cells[5]).toBe("");
    } else if (id === "enforcedReturns") {
      // Left blank on purpose: the piece names no other nationality for enforcement.
      expect(cells[5]).toBe("");
      expect(m.top[m.rank - 1]).toEqual({ nationality: "India", value: m.india });
    } else {
      expect(cells[5]).toBe(`${m.top[0].nationality}, ${fmt(m.top[0].value)}`);
      expect(m.top[m.rank - 1]).toEqual({ nationality: "India", value: m.india });
    }
  });

  it("puts the census and DWP rows to their sources", () => {
    const c = fx.census2021;
    expect(tableRow("National Insurance numbers")).toContain(`| ${fmt(fx.dwpNino.India)} | 1st |`);
    expect(tableRow("Country of birth")).toContain(`| ${fmt(c.countryOfBirth.India)} | 1st outside the UK |`);
    expect(tableRow("Passports held")).toContain(`| ${fmt(c.passports.India)} | 3rd | Poland, ${fmt(c.passports.Poland)} |`);
    expect(tableRow("Ethnic group")).toContain(`| ${fmt(c.ethnicGroup.Indian)} | 3rd of 19 groups |`);
    expect(c.ethnicGroup.Indian).toBeGreaterThan(c.ethnicGroup.Pakistani);
    expect(prose).toContain(`${fmt(c.ethnicGroup.Pakistani)} gave Pakistani`);
    expect(prose).toContain(`behind Polish (${fmt(c.passports.Poland)}) and Romanian (${fmt(c.passports.Romania)})`);
    expect(prose).toMatch(/England and Wales/);
  });

  it("counts the firsts it claims", () => {
    const rows = unquoted.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Measure") && !l.startsWith("|---"));
    const tableStart = unquoted.indexOf("| Measure |");
    const rankRows = rows.filter((l) => unquoted.indexOf(l) > tableStart).slice(0, 17);
    expect(rankRows).toHaveLength(17);
    const firsts = rankRows.filter((l) => l.split("|")[4].trim().startsWith("1st")).length;
    expect(firsts).toBe(10);
    expect(field("headline")).toContain("first on 10 of 17 measures");
    expect(field("summary")).toContain("first on 10 of 17 measures");
  });

  it("puts the card on the settlement figure", () => {
    expect(field("stat_value")).toBe(fmt(byId.settlement.india));
    expect(byId.settlement.rank).toBe(1);
    for (const id of ["settlement", "citizenship", "visitor", "skilledWorker"]) {
      expect(field("summary")).toContain(fmt(byId[id].india));
    }
  });

  it("states totals and named figures from the fixture", () => {
    expect(prose).toContain(`${fmt(byId.asylum.allNationalities)} people claimed asylum`);
    expect(prose).toContain(`Of ${fmt(byId.returns.allNationalities)} returns`);
    expect(prose).toContain(`${fmt(byId.enforcedReturns.india)} of ${fmt(byId.enforcedReturns.allNationalities)}`);
    expect(prose).toContain(`Pakistani nationals made the most claims, ${fmt(byId.asylum.top[0].value)}`);
    expect(prose).toContain(`${fmt(fx.dwpNino.corroboration.siteSummed2025)}, a sum of DWP's Stat-Xplore cells`);
    expect(prose).toContain(`14,026 Seasonal Worker visas`);
  });

  it("quotes Home Office, DWP, ONS and the trade explainer word for word", () => {
    const sources = flat(
      [
        ...fx.measures.map((m) => JSON.stringify(m.corroboration)),
        JSON.stringify(fx.dwpNino),
        JSON.stringify(fx.census2021),
        ...fx.fta.explainer.quotes
      ].join(" ")
    ).toLowerCase();
    const quoted = [...prose.matchAll(/"([^"]{25,})"/g)].map((m) => m[1].replace(/[.,]$/, "").toLowerCase());
    expect(quoted.length).toBeGreaterThan(9);
    for (const q of quoted) expect(sources, q).toContain(q);
  });

  it("names no individual", () => {
    expect(text).not.toMatch(/Modi|Starmer|Reynolds|Goyal/);
  });
});
