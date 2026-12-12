/**
 * src/data/live/fiscal-estimates-history.json, built by
 * scripts/build/build-fiscal-estimates-history.mjs, and the page that reads it.
 *
 * Where the studies are held (data/raw/fiscal_studies is gitignored, so not in CI), every
 * quote is found again on its page and every table is read again from the PDF and compared
 * with the stored figures. Everywhere, worked out figures are recomputed from the stored
 * printed cells, every record names its source and place, and nothing people read carries
 * a dash.
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import data from "../src/data/live/fiscal-estimates-history.json";
import { heldFile, quoteFound } from "../scripts/lib/fiscal-studies.mjs";
import { readDf, readDfh, readIppr, readMw2016, readHmrcWorkbook, QUOTES } from "../scripts/build/build-fiscal-estimates-history.mjs";
import { gbpBn, gbpM, renderDotChart, renderLines, renderSpanBars, dfLines, ratioLines, REGISTER, SPANS } from "../src/lib/fiscal-estimates-history";

const DASHES = /[–—]|\s-\s|&mdash;|&ndash;/;
const d = data as any;
const held = (id: string) => heldFile(id) !== null;

describe("sources", () => {
  it("every cited source has a publisher, title, Harvard reference, URL and hash", () => {
    const cited = new Set<string>([
      ...d.register.map((r: any) => r.source),
      ...d.spans.map((r: any) => r.source),
      ...d.a8.map((r: any) => r.source),
      ...d.obr.map((r: any) => r.source),
      ...d.hmrc.map((r: any) => r.source),
      ...d.asylum.map((r: any) => r.source)
    ]);
    for (const id of cited) {
      const s = d.sources[id];
      expect(s, id).toBeTruthy();
      expect(s.publisher && s.title && s.cite && s.url).toBeTruthy();
      expect(s.reference).toMatch(/\(Accessed \d{1,2} [A-Z][a-z]+ \d{4}\)\.$/);
      expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("every record names a place in its source", () => {
    for (const r of [...d.register, ...d.spans, ...d.a8, ...d.obr, ...d.hmrc, ...d.asylum]) expect(r.locator, JSON.stringify(r).slice(0, 80)).toBeTruthy();
  });

  it("leaves out the studies seen only as snippets, and says so", () => {
    const what = d.left_out.map((l: any) => l.what).join(" ");
    for (const name of ["Rowthorn (2008)", "House of Lords", "Rowthorn (2014)", "Economic Journal"]) expect(what).toContain(name);
    const used = Object.keys(d.sources).join(" ");
    expect(used).not.toMatch(/rowthorn|lords/i);
  });
});

describe("figures worked out here", () => {
  it("Dustmann and Frattini nets are revenue less expenditure from the stored Table 4a cells", () => {
    for (const r of d.series.df_2013_cells) {
      const s = d.series.df_2013.find((x: any) => x.year === r.year);
      const net = (p: any) => p.revenue.value - p.expenditure.value;
      expect(s.natives).toBe(net(r.natives));
      expect(s.eea).toBe(net(r.eea));
      expect(s.non_eea).toBe(net(r.non_eea));
      expect(s.all_immigrants).toBe(net(r.eea) + net(r.non_eea));
      const rr = (r.eea.revenue.value + r.non_eea.revenue.value) / (r.eea.expenditure.value + r.non_eea.expenditure.value) / (r.natives.revenue.value / r.natives.expenditure.value);
      expect(s.relative_ratio).toBe(Math.round(rr * 100) / 100);
    }
  });

  it("IPPR's printed nets reconcile with its revenue less expenditure", () => {
    for (const r of d.series.ippr_2005) {
      expect(Math.abs(r.migrant_revenue.value - r.migrant_expenditure.value - r.migrant_net.value)).toBeLessThanOrEqual(1);
      expect(Math.abs(r.uk_born_revenue.value - r.uk_born_expenditure.value - r.uk_born_net.value)).toBeLessThanOrEqual(1);
    }
  });

  it("Migration Watch 2016 totals are the sums of its Table 1 rows, with the text figure carried beside", () => {
    const t = d.mw_2016_table1;
    const r = d.register.find((x: any) => x.id === "mw16_2014");
    const eea = ["A10 pre-2001", "Other EEA pre-2001", "recent A10", "recent EEA other"].reduce((a, k) => a + t[k].net.value, 0);
    const non = ["non-EEA pre-2001", "recent non-EEA"].reduce((a, k) => a + t[k].net.value, 0);
    expect(r.parts.eea).toBe(eea);
    expect(r.parts.non_eea).toBe(non);
    expect(r.value_m).toBe(eea + non);
    expect(r.parts_text.eea_m).not.toBe(eea);
    expect(r.note).toContain("neither is chosen");
  });

  it("span totals are the sums of their printed parts", () => {
    for (const s of d.spans) expect(s.value_m).toBe(s.parts.eea + s.parts.non_eea);
  });

  it("HMRC first run is Income Tax plus NICs less tax credits less Child Benefit", () => {
    for (const h of d.hmrc.filter((x: any) => x.run === "first")) {
      const p = h.parts;
      expect(h.value_m).toBe(p.income_tax.value + p.nics.value - p.tax_credits.value - p.child_benefit.value);
    }
    expect(d.hmrc.filter((x: any) => x.run === "first").length).toBeGreaterThan(0);
  });
});

describe("re-read from the held documents", () => {
  for (const q of QUOTES) {
    it.skipIf(!held(q.source))(`quote ${q.id} is on ${q.source}${q.pdf_page ? ` PDF page ${q.pdf_page}` : ""}`, () => {
      expect(quoteFound(q)).toBe(true);
    });
  }
  it.skipIf(!held("df_2013"))("Dustmann and Frattini Table 4a reads as stored", () => {
    expect(readDf()).toEqual(d.series.df_2013_cells);
  });
  it.skipIf(!held("ippr_2005"))("IPPR Appendix 1 reads as stored", () => {
    expect(readIppr()).toEqual(d.series.ippr_2005);
  });
  it.skipIf(!held("migrationwatch_2016"))("Migration Watch 2016 Table 1 reads as stored", () => {
    expect(readMw2016()).toEqual(d.mw_2016_table1);
  });
  it.skipIf(!held("dfh_2010"))("Dustmann, Frattini and Halls Table 6 reads as stored", () => {
    const rows = readDfh();
    for (const r of rows) {
      const a = d.a8.find((x: any) => x.period.start === r.start);
      expect(a.a8_ratio).toEqual(r.a8_ratio);
      expect(a.natives_ratio).toEqual(r.natives_ratio);
    }
  });
  it.skipIf(!held("hmrc_2013_2016"))("HMRC workbook cells read as stored", () => {
    const wb = readHmrcWorkbook()!;
    for (const r of wb) {
      const h = d.hmrc.find((x: any) => x.year === r.year && x.group === r.group);
      expect(h.parts).toEqual(r.parts);
    }
  });
});

describe("people facing text", () => {
  const strings: string[] = [];
  const walk = (o: any, key = "") => {
    if (typeof o === "string") {
      if (!["quote", "url", "original_url", "reference", "sha256", "retrieved_at", "built_at", "printed", "file"].includes(key)) strings.push(o);
    } else if (Array.isArray(o)) o.forEach((v) => walk(v, key));
    else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k !== "quotes" && k !== "df_2013_cells") walk(v, k);
  };
  walk(d);

  it("carries no dash in any shown string", () => {
    for (const s of strings) expect(s, s).not.toMatch(DASHES);
    for (const s of Object.values(d.sources) as any[]) expect(s.reference, s.reference).not.toMatch(DASHES);
  });

  it("formats money with the sign in words", () => {
    expect(gbpM(-143)).toBe("minus £143m");
    expect(gbpM(1880)).toBe("plus £1,880m");
    expect(gbpBn(-126323)).toBe("minus £126.3bn");
    expect(gbpBn(25048)).toBe("plus £25.0bn");
  });

  it("draws one mark per register row and joins none in the dot chart", () => {
    const svg = renderDotChart("t");
    expect((svg.match(/data-fh-dot=/g) ?? []).length).toBe(REGISTER.length);
    expect(svg).not.toMatch(/<path class="fh-line/);
    expect(svg).not.toMatch(DASHES);
  });

  it("draws spans as bars and lines only within one study", () => {
    expect((renderSpanBars("t").match(/data-fh-span=/g) ?? []).length).toBe(SPANS.length);
    expect((renderLines("t", "x", "y", dfLines()).match(/data-fh-line=/g) ?? []).length).toBe(2);
    expect((renderLines("t", "x", "y", ratioLines(), { ratioAxis: true }).match(/data-fh-line=/g) ?? []).length).toBe(2);
  });

  it("types no figure into the page template", () => {
    const page = readFileSync("src/pages/migration/fiscal-estimates.astro", "utf8");
    const template = page.split(/^---$/m)[2].split("<style")[0];
    const text = template.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ").replace(/<[^>]+>/g, " ");
    expect(text.match(/\d[\d,.]*/g) ?? []).toEqual([]);
    expect(text).not.toMatch(DASHES);
  });

  it("the raw folder is gitignored", () => {
    expect(readFileSync(".gitignore", "utf8")).toMatch(/^data\/raw\/fiscal_studies\/$/m);
    expect(existsSync("data/raw/manifests/fiscal_studies.json")).toBe(true);
  });
});
