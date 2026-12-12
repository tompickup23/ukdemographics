/**
 * Observed lines of the two sided ledger: src/data/live/fiscal-observed-lines.json,
 * built by scripts/build/build-fiscal-observed-lines.mjs from three publisher files.
 *
 * Where the raw file is held (data/raw is gitignored, so not in CI), every value is read
 * again from its cell after the file's hash is checked against the manifest. Everywhere,
 * every value must name its sheet and cell, every printed total must equal its parts
 * within the publisher's rounding, and nothing people read may carry a dash.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import data from "../src/data/live/fiscal-observed-lines.json";
import { openWorkbook, readPublished } from "../scripts/lib/published-cell.mjs";

type Value = {
  id: string;
  value: number | null;
  printed?: string;
  ref: { sheet: string; cell: string };
  [key: string]: unknown;
};
type Check = {
  description: string;
  total: string;
  parts: string[];
  tolerance: number;
  published_gap?: { total_minus_parts: number; note: string };
};
type Series = {
  id: string;
  publisher: string;
  document: string;
  tables: string[];
  landing: string;
  edition_first_published_at: string;
  edition_updated_at: string;
  file: { raw_path: string; manifest: string; sha256: string; url: string };
  counts: string;
  period: string;
  coverage: string;
  does_not_show: string;
  note: string;
  values: Value[];
  checks: Check[];
};

const series = data.series as unknown as Series[];

describe("fiscal observed lines: sources", () => {
  it("holds the three series the scope names", () => {
    expect(series.map((s) => s.id)).toEqual(["dwp_state_pension_abroad", "slc_borrowers_overseas", "hmrc_non_dom"]);
  });

  it.each(series.map((s) => [s.id, s] as const))("%s names its publisher, document, tables, edition and file", (_id, s) => {
    expect(s.publisher).toBeTruthy();
    expect(s.document).toBeTruthy();
    expect(s.tables.length).toBeGreaterThan(0);
    expect(s.landing).toMatch(/^https:\/\/www\.gov\.uk\//);
    expect(s.edition_updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(s.file.url).toMatch(/^https:\/\/assets\.publishing\.service\.gov\.uk\/media\//);
    for (const field of ["counts", "period", "coverage", "does_not_show", "note"] as const) {
      expect(s[field].length, `${s.id}.${field}`).toBeGreaterThan(40);
    }
  });

  it.each(series.map((s) => [s.id, s] as const))("%s matches its manifest's current file", (_id, s) => {
    const manifest = JSON.parse(readFileSync(s.file.manifest, "utf8"));
    expect(manifest.current.fileSha256).toBe(s.file.sha256);
    expect(manifest.current.sourceUrl).toBe(s.file.url);
    expect(`data/raw/${manifest.dataset}/${manifest.current.fileName}`).toBe(s.file.raw_path);
  });
});

describe("fiscal observed lines: values", () => {
  it.each(series.map((s) => [s.id, s] as const))("%s: every value has a sheet and cell, and a unique id", (_id, s) => {
    const ids = new Set<string>();
    for (const v of s.values) {
      expect(v.ref.sheet, v.id).toBeTruthy();
      expect(v.ref.cell, v.id).toMatch(/^[A-Z]{1,3}\d{1,4}$/);
      expect(ids.has(v.id), `duplicate ${v.id}`).toBe(false);
      ids.add(v.id);
      if (v.value === null) expect(v.printed, `${v.id} is blank without the printed text`).toBeDefined();
      else expect(Number.isFinite(v.value)).toBe(true);
    }
  });

  for (const s of series) {
    const held = existsSync(s.file.raw_path);
    it.skipIf(!held)(`${s.id}: raw file matches the manifest hash and every value reads back from its cell`, () => {
      const bytes = readFileSync(s.file.raw_path);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(s.file.sha256);
      const wb = openWorkbook(s.file.raw_path);
      for (const v of s.values) {
        const sheet = wb.Sheets[v.ref.sheet];
        expect(sheet, `${v.id}: no sheet ${v.ref.sheet}`).toBeDefined();
        expect(readPublished(sheet, v.ref.cell).value, `${v.id} at ${v.ref.sheet}!${v.ref.cell}`).toBe(v.value);
      }
    });
  }
});

describe("fiscal observed lines: totals", () => {
  for (const s of series) {
    it(`${s.id}: printed totals equal the sum of their parts within rounding`, () => {
      const byId = new Map(s.values.map((v) => [v.id, v]));
      expect(s.checks.length).toBeGreaterThan(0);
      for (const c of s.checks) {
        const total = byId.get(c.total);
        expect(total, `${c.description}: no ${c.total}`).toBeDefined();
        const parts = c.parts.map((id) => {
          const p = byId.get(id);
          expect(p, `${c.description}: no ${id}`).toBeDefined();
          return p!.value ?? 0;
        });
        const gap = Math.round(((total!.value as number) - parts.reduce((a, b) => a + b, 0)) * 10) / 10;
        if (c.published_gap) {
          // Recorded as the publisher prints it; a new edition that changes it must be looked at.
          expect(gap, c.description).toBe(c.published_gap.total_minus_parts);
        } else {
          expect(Math.abs(gap), c.description).toBeLessThanOrEqual(c.tolerance);
        }
      }
    });
  }

  it("SLC overseas borrowers match the figures SLC's commentary quotes (61,100 repaying, 89,100 defaulted in arrears)", () => {
    const slc = series.find((s) => s.id === "slc_borrowers_overseas")!;
    const get = (id: string) => slc.values.find((v) => v.id === id)?.value;
    expect(get("he_england_eu.overseas_above_threshold_repaying")).toBe(61.1);
    expect(get("he_england_eu.overseas_above_threshold_defaulted")).toBe(89.1);
  });

  it("HMRC non-domiciled count and liabilities match the commentary (73,400 and £9.7 billion, tax year ending 2025)", () => {
    const hmrc = series.find((s) => s.id === "hmrc_non_dom")!;
    const get = (id: string) => hmrc.values.find((v) => v.id === id)?.value;
    expect(get("non_dom.individuals.2025")).toBe(73400);
    expect(Math.round((get("non_dom.total_liabilities.2025") as number) / 100) / 10).toBe(9.7);
  });
});

describe("fiscal observed lines: publisher titles and counting notes", () => {
  type Title = { table: string; sheet: string; cell: string; published_title: string; note?: string };
  const hmrc = series.find((s) => s.id === "hmrc_non_dom") as Series & { table_titles: Title[] };

  it("HMRC: every table title is stored verbatim, and a title whose years differ from its rows carries a note", () => {
    expect(hmrc.table_titles.map((t) => t.table)).toEqual(["Table 1", "Table 2", "Table 3", "Table 4"]);
    for (const t of hmrc.table_titles) {
      const range = /between tax year ending (\d{4}) and tax year ending (\d{4})$/.exec(t.published_title);
      expect(range, t.table).not.toBeNull();
      const periods = hmrc.values.filter((v) => v.table === t.table).map((v) => String(v.period).replace("tax year ending ", ""));
      const [first, last] = [periods[0], periods.at(-1)];
      if (range![1] === first && range![2] === last) expect(t.note, t.table).toBeUndefined();
      else expect(t.note, t.table).toContain(`rows run from tax year ending ${first} to ${last}`);
    }
  });

  it("HMRC Table 4: the title says 2019 but the first row is 2018, as HMRC printed it", () => {
    const t4 = hmrc.table_titles.find((t) => t.table === "Table 4")!;
    expect(t4.published_title).toBe("Table 4 Deemed domicile taxpayers, between tax year ending 2019 and tax year ending 2025");
    const first = hmrc.values.find((v) => v.id === "deemed_dom.individuals.2018")!;
    expect(first.value).toBe(8500);
    expect(first.ref).toEqual({ sheet: "Table_4", cell: "C8" });
    expect(t4.note).toContain("8,500 individuals and £2,326 million");
  });

  it("SLC: the counts text makes no unsourced claim that each borrower is counted once", () => {
    const slc = series.find((s) => s.id === "slc_borrowers_overseas")!;
    expect(slc.counts).not.toMatch(/each borrower counted once/);
    expect(slc.counts).toContain("footnote [10]");
    expect(slc.counts).toContain("Table 3A (i)(ii) cells C92 and C94");
  });
});

describe("fiscal observed lines: copy", () => {
  // Verbatim publisher text keeps its own punctuation; everything written here may not
  // use a dash. En and em dashes, and their entities, are refused everywhere.
  const VERBATIM = new Set(["published_label", "published_text", "published_title", "file_title", "attachment_title", "published_file_name"]);
  const HARD = /[‒–—―]|&ndash;|&mdash;|&#821[12];/;
  const SPACED = /\s-\s/;

  function walk(node: unknown, key: string, at: string, out: string[]) {
    if (typeof node === "string") {
      if (HARD.test(node)) out.push(`${at}: ${node}`);
      else if (!VERBATIM.has(key) && SPACED.test(node)) out.push(`${at}: ${node}`);
    } else if (Array.isArray(node)) node.forEach((x, i) => walk(x, key, `${at}[${i}]`, out));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, k, `${at}.${k}`, out);
  }

  it("the data file carries no dash outside verbatim publisher labels", () => {
    const found: string[] = [];
    walk(data, "", "$", found);
    expect(found).toEqual([]);
  });

  it("the method note carries no dash", () => {
    const text = readFileSync("docs/model/fiscal-observed-lines-2026-12.md", "utf8");
    // A Markdown list marker at the start of a line is not a dash in the text.
    const lines = text
      .split("\n")
      .map((l) => l.replace(/^\s*[-*] /, ""))
      .filter((l) => HARD.test(l) || SPACED.test(l));
    expect(lines).toEqual([]);
  });
});

describe("fiscal observed lines: which pages read it", () => {
  it("only the State Pension paid abroad reader imports the file under src outside src/data", () => {
    const hits: string[] = [];
    const walkDir = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (p.startsWith(path.join("src", "data"))) continue;
        if (statSync(p).isDirectory()) walkDir(p);
        else if (/\.(astro|ts|tsx|js|mjs|md|mdx)$/.test(name) && /from\s+["'][^"']*fiscal-observed-lines\.json["']/.test(readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walkDir("src");
    expect(hits).toEqual([path.join("src", "lib", "state-pension-abroad.ts")]);
  });
});
