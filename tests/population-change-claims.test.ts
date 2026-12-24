import fs from "node:fs";
import { describe, expect, it } from "vitest";
import ledger from "../src/data/lookups/population-change-claims.json";
import estimates from "../src/data/live/population-estimates.json";
import successors from "../src/data/live/census-2011-successors.json";
import {
  CHANGE_BASE_YEAR,
  CHANGE_LATEST_YEAR,
  ENGLAND_AND_WALES,
  changeCodes,
  changeFor,
  changeOnsName,
  changePath,
  partsBetween,
  type Parts
} from "../src/lib/population-change";

/**
 * The claims ledger for the finding "Why the population changed"
 * (src/data/lookups/population-change-claims.json). The ledger was written by
 * scripts/build/build-population-change-claims.py, which reads the JSON directly; this
 * test is the second, separate path: every figure is derived again through
 * src/lib/population-change.ts (whose partsBetween refuses parts that do not add up),
 * every quote must be in the finding, and every number in the finding must sit inside
 * a quote whose claim prints it. No claim is skipped.
 */

interface Claim { id: string; quote: string; printed: string; value: number; of: string; rule: string; params: Record<string, any>; format: string }
const claims = (ledger as { claims: Claim[]; file: string }).claims;
const file = (ledger as { file: string }).file;
const raw = fs.readFileSync(file, "utf8");

type Part = keyof Pick<Parts, "births" | "deaths" | "natural" | "internalNet" | "internationalNet" | "other" | "change">;
const ew = changeFor(ENGLAND_AND_WALES)!;
const councils = changeCodes().map((c) => changeFor(c)!);
const TESTS: Record<string, (p: Parts) => boolean> = {
  naturalNegative: (p) => p.births < p.deaths,
  internalNegative: (p) => p.internalIn < p.internalOut,
  internationalPositive: (p) => p.internationalIn > p.internationalOut,
  internationalNegative: (p) => p.internationalIn < p.internationalOut,
  grew: (p) => p.end > p.start,
  fell: (p) => p.end < p.start,
  internationalExceedsGrowth: (p) => p.end > p.start && p.internationalNet > p.end - p.start,
  otherExceedsFall: (p) => p.end < p.start && p.other < p.end - p.start,
};

function derive(c: Claim): number {
  const q = c.params;
  switch (c.rule) {
    case "ew.population": return ew.population[ew.years.indexOf(q.year)];
    case "ew.part": return partsBetween(ew, q.from, q.to)[q.part as Part];
    case "ew.share": {
      const p = partsBetween(ew, q.from, q.to);
      return (100 * p[q.part as Part]) / p.change;
    }
    case "council.part": return partsBetween(changeFor(q.code)!, q.from, q.to)[q.part as Part];
    case "councils.count": return councils.filter((a) => TESTS[q.test](partsBetween(a, q.from, q.to))).length;
    case "councils.total": return councils.length;
    case "successors.count": return Object.keys((successors as { areas: Record<string, unknown> }).areas).length;
    default: throw new Error(`${c.id}: unknown rule ${c.rule}`);
  }
}
const en = (v: number) => v.toLocaleString("en-GB");
function format(v: number, form: string): string {
  switch (form) {
    case "count": return en(v);
    case "abs": return en(Math.abs(v));
    case "signed": return v < 0 ? `−${en(-v)}` : en(v);
    case "pct1": return (Math.round(v * 10) / 10).toFixed(1);
    case "millions1": return (Math.round(v / 1e5) / 10).toFixed(1);
    default: throw new Error(`unknown format ${form}`);
  }
}

describe("population change finding: claims ledger", () => {
  it("has unique ids and covers the finding file", () => {
    expect(new Set(claims.map((c) => c.id)).size).toBe(claims.length);
    expect(fs.existsSync(file)).toBe(true);
  });

  for (const c of claims) {
    it(`${c.id}: ${c.of}`, () => {
      expect(raw.includes(c.quote), `quote not in the finding: ${c.quote}`).toBe(true);
      expect(c.quote.includes(c.printed), `${c.printed} not in its quote`).toBe(true);
      const v = derive(c);
      expect(format(v, c.format)).toBe(c.printed);
      if (Number.isInteger(c.value)) expect(v).toBe(c.value);
      else expect(v).toBeCloseTo(c.value, 9);
    });
  }

  it("leaves no number in the finding outside a claim", () => {
    // Years ("mid-2011", "2021 Census", "April 2023", the year column), and "30 June", are dates, not figures.
    const covered = new Array(raw.length).fill(false);
    for (const c of claims) {
      for (let at = raw.indexOf(c.quote); at >= 0; at = raw.indexOf(c.quote, at + 1)) {
        const inner = c.quote.indexOf(c.printed);
        // Mark every occurrence of the printed figure inside the quote.
        for (let k = inner; k >= 0; k = c.quote.indexOf(c.printed, k + 1)) for (let j = 0; j < c.printed.length; j++) covered[at + k + j] = true;
      }
    }
    const misses: string[] = [];
    // Dates, table names and HTML tags are not figures: blank them out, keeping every position.
    const blank = (t: string) => " ".repeat(t.length);
    const scan = raw
      .replace(/^date: "[^"]*"$/m, blank)
      .replace(/<[^>]+>/g, blank)
      .replace(/\bMYE[A-Z]*\d+\b/g, blank)
      .replace(/\b(\d{1,2} )?(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}\b/g, blank)
      .replace(/\bsince (19|20)\d\d\b/g, blank);
    for (const m of scan.matchAll(/−?\d+(?:,\d{3})*(?:\.\d+)?/g)) {
      const token = m[0];
      const start = m.index!;
      const before = raw.slice(Math.max(0, start - 8), start);
      const isYear = /^(19|20)\d\d$/.test(token) && (/(mid-|April |to |\| |for |in |the )$/.test(before) || /^ (Census|to|\|)/.test(raw.slice(start + 4, start + 12)));
      if (isYear || raw.slice(start, start + 7) === "30 June") continue;
      const digits = token.replace(/^−/, "");
      const s = start + (token.length - digits.length);
      if (![...digits].every((_, j) => covered[s + j])) misses.push(`${token} at "${raw.slice(Math.max(0, start - 30), start + 20).replace(/\n/g, " ")}"`);
    }
    expect(misses).toEqual([]);
  });
});

describe("population change finding: a third check against ONS's own rows", () => {
  const country = (estimates as any).countries[ENGLAND_AND_WALES];

  it("matches ONS's England and Wales row in table MYE3 for the latest year", () => {
    const p = partsBetween(ew, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR);
    expect({ births: p.births, deaths: p.deaths, internal: p.internalNet, international: p.internationalNet, other: p.other }).toEqual({
      births: country.components.births,
      deaths: country.components.deaths,
      internal: country.components.internalMigrationNet,
      international: country.components.internationalMigrationNet,
      other: country.components.other,
    });
  });

  it("matches ONS's England and Wales row in table MYE4 for every year", () => {
    for (const y of ew.years) expect(ew.population[ew.years.indexOf(y)], String(y)).toBe(country.series[String(y)]);
  });

  it("matches each council's MYE3 row for the latest year, so the latest year counts hold on a second workbook", () => {
    const areas = (estimates as any).areas as Record<string, any>;
    for (const a of councils) {
      const p = partsBetween(a, CHANGE_LATEST_YEAR - 1, CHANGE_LATEST_YEAR);
      const c = areas[a.code].components;
      expect([p.births, p.deaths, p.internalNet, p.internationalNet], a.code).toEqual([c.births, c.deaths, c.internalMigrationNet, c.internationalMigrationNet]);
    }
  });

  it("matches each council's MYE4 population at the first and latest year", () => {
    const areas = (estimates as any).areas as Record<string, any>;
    for (const a of councils) {
      expect(a.population[0], a.code).toBe(areas[a.code].series[String(CHANGE_BASE_YEAR)]);
      expect(a.population[a.population.length - 1], a.code).toBe(areas[a.code].series[String(CHANGE_LATEST_YEAR)]);
    }
  });

  it("adds the councils up to England and Wales in every series and year", () => {
    for (const key of ["population", "births", "deaths", "internalIn", "internalOut", "internationalIn", "internationalOut", "other"] as const) {
      ew[key].forEach((v, i) => expect(councils.reduce((t, a) => t + a[key][i], 0), `${key} ${i}`).toBe(v));
    }
  });
});

describe("population change finding: links and order", () => {
  it("links every council it names with a figure to its population change page", () => {
    for (const m of raw.matchAll(/\| \[([^\]]+)\]\(([^)]+)\)/g)) {
      const code = changeCodes().find((c) => changeOnsName(c) === m[1]);
      expect(code, m[1]).toBeDefined();
      expect(m[2]).toBe(changePath(m[1]));
    }
    // Camden is named in the prose with figures, and is a row of the table.
    expect(raw).toMatch(/\| \[Camden\]\(\/places\/camden\/population-change\/\)/);
  });

  it("lists the councils in its table A to Z by name", () => {
    const names = [...raw.matchAll(/^\| \[([^\]]+)\]/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("uses the fixed category and names no nationality or ethnic group", () => {
    expect(raw).toMatch(/^category: demographics$/m);
    expect(raw).not.toMatch(/\b(ethnic group|nationality|nationalities|asylum|White|Black|Asian)\b/);
  });
});
