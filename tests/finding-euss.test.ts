import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fx from "./fixtures/euss-d02-jun-2026.json";

/**
 * The EU Settlement Scheme finding, rewritten on 13 December 2026, checked
 * against the cells it uses from the Home Office EUSS detailed datasets (year
 * ending June 2026, sha256 in the fixture) and against the Home Office's own
 * commentary text. The dated correction notice is left out of the figure checks:
 * it records the old figures on purpose.
 */

const text = readFileSync(join(process.cwd(), "src/content/findings/euss-7-3-million.md"), "utf8");
const [, frontmatter, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
const field = (name: string) => frontmatter.match(new RegExp(`^${name}: "(.*)"$`, "m"))?.[1] ?? "";
const unquoted = body.split("\n").filter((l) => !l.trimStart().startsWith(">")).join("\n");
const flat = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ");
const prose = flat(unquoted);
const fmt = (n: number) => n.toLocaleString("en-GB");
const DASHES = /[–—]|&[mn]dash;|&#821[12];| - /;

const piv = fx.EUSS_D02_pivot;
const years = fx.Data_EUSS_D02_by_outcome_year.years as Record<string, { settled: number; preSettled: number; concluded: number }>;
const top = fx.Data_EUSS_D02_2025_grants_by_nationality_top10;

describe("finding euss-7-3-million", () => {
  it("keeps the collection's fields and today's revision date", () => {
    for (const f of ["headline", "date", "stat_value", "stat_label", "source_url", "source_label", "summary"]) {
      expect(field(f), f).not.toBe("");
    }
    expect(frontmatter).toMatch(/^category: migration$/m);
    expect(field("updated")).toBe("2026-12-13");
    expect(field("source_label")).toContain("EUSS_D02");
    expect(field("source_label")).toContain("year ending June 2026");
  });

  it("has no dashes anywhere a reader sees", () => {
    expect(text).not.toMatch(DASHES);
  });

  it("replaces the under-review note with a dated correction", () => {
    expect(body).not.toMatch(/Under review/);
    expect(body).toContain("> **Correction, 13 December 2026.**");
  });

  it("states the grant totals from the grand total row of EUSS_D02", () => {
    const g = piv["Grand Total"];
    const grants = g.settled + g.preSettled;
    expect(grants).toBe(7_372_896);
    expect(field("stat_value")).toBe(`${(grants / 1e6).toFixed(2)}M`);
    for (const s of [field("summary"), prose]) {
      expect(s).toContain(fmt(g.settled));
      expect(s).toContain(fmt(g.preSettled));
    }
    expect(prose).toContain(fmt(grants));
    expect(prose).toContain(`| Refused | ${fmt(g.refused)} |`);
    expect(prose).toContain(`| Invalid | ${fmt(g.invalid)} |`);
    expect(prose).toContain(`| Withdrawn or void | ${fmt(g.withdrawnOrVoid)} |`);
    expect(prose).toContain(`| All concluded | ${fmt(g.total)} |`);
    expect(g.settled + g.preSettled + g.refused + g.invalid + g.withdrawnOrVoid).toBe(g.total);
  });

  it("gives the EU 27 and non-EEA grants as sums of their rows", () => {
    const eu = piv["EU 27"];
    const non = piv["Non-EEA"];
    expect(prose).toContain(`${fmt(eu.settled + eu.preSettled)} went to nationals of the 27 EU countries: ${fmt(eu.settled)} settled and ${fmt(eu.preSettled)} pre-settled.`);
    expect(prose).toContain(`${fmt(non.settled + non.preSettled)} went to non-EEA nationals: ${fmt(non.settled)} settled and ${fmt(non.preSettled)} pre-settled.`);
  });

  it("matches every row of the year table, and the years add to the grand total", () => {
    let s = 0, p = 0, c = 0;
    for (const [y, v] of Object.entries(years)) {
      const label = y === "2026" ? "2026 (January to June)" : y;
      expect(prose).toContain(`| ${label} | ${fmt(v.settled)} | ${fmt(v.preSettled)} | ${fmt(v.concluded)} |`);
      s += v.settled; p += v.preSettled; c += v.concluded;
    }
    expect([s, p, c]).toEqual([piv["Grand Total"].settled, piv["Grand Total"].preSettled, piv["Grand Total"].total]);
  });

  it("matches every row of the 2025 nationality table, in order", () => {
    let last = Infinity;
    for (const r of top.rows) {
      expect(r.settled + r.preSettled).toBe(r.grants);
      expect(r.grants).toBeLessThanOrEqual(last);
      last = r.grants;
      expect(prose).toContain(`| ${r.nationality} | ${fmt(r.settled)} | ${fmt(r.preSettled)} | ${fmt(r.grants)} |`);
    }
    const y = years["2025"];
    expect(y.settled + y.preSettled).toBe(top.allGrants2025);
    expect(prose).toContain(`| All nationalities | ${fmt(y.settled)} | ${fmt(y.preSettled)} | ${fmt(top.allGrants2025)} |`);
    expect(field("summary")).toContain(fmt(top.allGrants2025));
  });

  it("quotes the Home Office commentary word for word", () => {
    const all = [
      ...Object.values(fx.commentary.june2026.quotes),
      ...Object.values(fx.commentary.september2026.quotes),
      ...Object.values(fx.userGuide.quotes)
    ].join(" ").toLowerCase();
    const quoted = [...prose.matchAll(/"([^"]{25,})"/g)].map((m) => m[1].replace(/[.,]$/, "").toLowerCase());
    expect(quoted.length).toBeGreaterThan(8);
    for (const q of quoted) expect(all, q).toContain(q);
  });

  it("never presents grants as people", () => {
    const everything = flat([field("headline"), field("summary"), field("stat_label"), unquoted].join(" "));
    expect(everything).not.toMatch(/7\.3\d? million people/i);
    expect(everything).not.toMatch(/end EU migration/i);
    expect(field("headline")).toMatch(/not of people/);
    expect(field("stat_label")).toMatch(/not people/);
  });
});
