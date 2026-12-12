/**
 * State Pension paid abroad: src/lib/state-pension-abroad.ts and the page that reads it,
 * /migration/state-pension-paid-abroad/.
 *
 * Every figure the page prints is read again here from the DWP series of
 * src/data/live/fiscal-observed-lines.json, by its id, and parts are checked against
 * printed totals: Great Britain plus overseas against the DWP total, frozen plus non
 * frozen against overseas (with DWP's 1998/99 gap exactly as printed), and Table 2's rows
 * against its total. Table 2 must stay in DWP's own order. The page and the money sent
 * abroad page must give the overseas total in the same words. The cell by cell re-read
 * from the workbook itself is in tests/fiscal-observed-lines.test.ts.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import observed from "../src/data/live/fiscal-observed-lines.json";
import {
  ABROAD_ROWS,
  COUNTRY_ROWS,
  CSV_COLUMNS,
  FIRST,
  GAP,
  LATEST,
  NON_FROZEN_NOTE,
  NOT_YET_RECORDED_FROM,
  OTHER_YEARS_MAX_GAP,
  ROW_NOTES,
  ROUNDING_1A,
  ROUNDING_2,
  SP,
  T2_COLUMN,
  T2_PERIOD,
  TOURS_FROM,
  YEARS,
  csvRows,
  overseasSentence,
  renderSplitSvg
} from "../src/lib/state-pension-abroad";
import { renderPensionSvg } from "../src/lib/money-sent-abroad";
import { RELEASES } from "../src/lib/releases";

const DASHES = /[–—]|\s-\s|&mdash;|&ndash;/;
type V = { id: string; table: string; row: string; period: string; value: number | null; ref: { sheet: string; cell: string }; published_label: string };
const src = (observed.series as unknown as { id: string; values: V[] }[]).find((s) => s.id === "dwp_state_pension_abroad")!;
const val = (id: string) => {
  const v = src.values.find((x) => x.id === id);
  if (!v || v.value === null) throw new Error(`no ${id}`);
  return v.value;
};
const periods = src.values.filter((v) => v.table === "Table 1a" && v.row === "total_dwp").map((v) => v.period);
const page = readFileSync("src/pages/migration/state-pension-paid-abroad.astro", "utf8");
const moneyPage = readFileSync("src/pages/migration/money-sent-abroad.astro", "utf8");
const lib = readFileSync("src/lib/state-pension-abroad.ts", "utf8");

describe("Table 1a by year", () => {
  it("runs every financial year from the file, one after another", () => {
    expect(YEARS.map((y) => y.period)).toEqual(periods);
    const starts = periods.map((p) => Number(p.slice(0, 4)));
    starts.forEach((y, i) => i && expect(y).toBe(starts[i - 1] + 1));
    expect(FIRST.period).toBe(periods[0]);
    expect(LATEST.period).toBe(periods.at(-1));
  });

  it("each figure is the file's value for its row and year", () => {
    for (const y of YEARS) {
      expect(y.great_britain.value).toBe(val(`great_britain.${y.period}`));
      expect(y.overseas.value).toBe(val(`overseas_and_unknown.${y.period}`));
      expect(y.frozen.value).toBe(val(`overseas_frozen.${y.period}`));
      expect(y.non_frozen.value).toBe(val(`overseas_non_frozen.${y.period}`));
      expect(y.eea.value).toBe(val(`overseas_eea.${y.period}`));
      expect(y.total.value).toBe(val(`total_dwp.${y.period}`));
      expect(y.overseas.ref.sheet).toBe("SP1_Rounded");
    }
  });

  it("Great Britain plus overseas equals the DWP total within rounding, every year", () => {
    for (const y of YEARS) {
      expect(Math.abs(val(`total_dwp.${y.period}`) - val(`great_britain.${y.period}`) - val(`overseas_and_unknown.${y.period}`)), y.period).toBeLessThanOrEqual(1.5);
    }
  });

  it("frozen plus non frozen equals overseas within rounding, except DWP's printed gap", () => {
    for (const y of YEARS) {
      const gap = val(`overseas_and_unknown.${y.period}`) - val(`overseas_frozen.${y.period}`) - val(`overseas_non_frozen.${y.period}`);
      if (y.period === GAP.period) expect(gap, y.period).toBe(GAP.difference);
      else expect(Math.abs(gap), y.period).toBeLessThanOrEqual(OTHER_YEARS_MAX_GAP);
    }
    expect(OTHER_YEARS_MAX_GAP).toBeLessThanOrEqual(1.5);
    expect(GAP.difference).toBeGreaterThan(1.5);
  });

  it("the gap the page states is the file's own published gap, read from its cells", () => {
    expect(GAP.period).toBe("1998/99");
    expect(GAP.total.value).toBe(val("overseas_and_unknown.1998/99"));
    expect(GAP.frozen.value).toBe(val("overseas_frozen.1998/99"));
    expect(GAP.non_frozen.value).toBe(val("overseas_non_frozen.1998/99"));
    expect([GAP.total.ref.cell, GAP.frozen.ref.cell, GAP.non_frozen.ref.cell]).toEqual(["E6", "E7", "E8"]);
    expect(GAP.difference).toBe(val("overseas_and_unknown.1998/99") - val("overseas_frozen.1998/99") - val("overseas_non_frozen.1998/99"));
  });
});

describe("Table 2 by country", () => {
  const t2 = src.values.filter((v) => v.table === "Table 2");
  const rowNum = (cell: string) => Number(cell.replace(/^[A-Z]+/, ""));

  it("keeps DWP's own order: Great Britain, every row abroad top to bottom, then the total", () => {
    expect(COUNTRY_ROWS[0].kind).toBe("gb");
    expect(COUNTRY_ROWS.at(-1)!.kind).toBe("total");
    const cells = COUNTRY_ROWS.map((r) => rowNum(r.ref.cell));
    cells.forEach((c, i) => i && expect(c).toBeGreaterThan(cells[i - 1]));
    expect(COUNTRY_ROWS.length).toBe(t2.length);
  });

  it("each row is the file's value, all for one year and one column", () => {
    for (const r of COUNTRY_ROWS) {
      const v = t2.find((x) => x.ref.cell === r.ref.cell)!;
      expect(r.value).toBe(v.value);
      expect(r.printed).toBe(v.published_label);
    }
    expect(new Set(t2.map((v) => v.period))).toEqual(new Set([T2_PERIOD]));
    expect(new Set(t2.map((v) => v.ref.cell.replace(/\d+$/, "")))).toEqual(new Set([T2_COLUMN]));
    expect(T2_PERIOD).toBe(LATEST.period);
  });

  it("Great Britain plus every row abroad equals the printed total within rounding", () => {
    const gb = COUNTRY_ROWS[0].value;
    const total = COUNTRY_ROWS.at(-1)!.value;
    const abroad = ABROAD_ROWS.reduce((a, r) => a + r.value, 0);
    expect(Math.abs(total - gb - abroad)).toBeLessThanOrEqual(0.05 * COUNTRY_ROWS.length);
  });

  it("agrees with Table 1a for the same year", () => {
    expect(COUNTRY_ROWS[0].value).toBe(LATEST.great_britain.value);
    expect(COUNTRY_ROWS.at(-1)!.value).toBe(LATEST.total.value);
    const abroad = ABROAD_ROWS.reduce((a, r) => a + r.value, 0);
    expect(Math.abs(abroad - (LATEST.overseas.value as number))).toBeLessThanOrEqual(1.5);
  });

  it("marks a row non frozen only where DWP prints **", () => {
    for (const r of ABROAD_ROWS) expect(r.nonFrozen, r.label).toBe(/\*\*/.test(r.printed));
    expect(ABROAD_ROWS.some((r) => r.nonFrozen)).toBe(true);
    expect(ABROAD_ROWS.some((r) => !r.nonFrozen)).toBe(true);
  });
});

describe("DWP's words", () => {
  it("quotes DWP's own definition of a non frozen rate country from its cell", () => {
    expect(NON_FROZEN_NOTE.ref).toEqual({ sheet: "SP2_Rounded", cell: "A214" });
    expect(NON_FROZEN_NOTE.published_text).toMatch(/^\*\* These countries are "Non-Frozen rate" countries: people living in these countries get their State Pension uprated in the same way as people living in the United Kingdom\.$/);
    expect(ROUNDING_1A.published_text).toBe("Figures in £ million, nominal terms, rounded to nearest million.");
    expect(ROUNDING_2.published_text).toBe("Figures in £ million, nominal terms, rounded to nearest £0.1 million.");
    expect(ROW_NOTES.map((n) => n.ref.cell)).toEqual(["A215", "A216", "A217", "A218", "A219"]);
    expect(TOURS_FROM).toBe("2022/23");
    expect(NOT_YET_RECORDED_FROM).toBe("2008/09");
  });

  it("names the publication as gov.uk titles it", () => {
    expect(SP.document).toBe("Benefit expenditure and caseload tables 2026");
    expect(SP.file_title).toBe("State Pension expenditure by country 2025 to 2026");
  });
});

describe("one wording for the overseas total", () => {
  it("the sentence reads the file's first and latest overseas figures", () => {
    const s = overseasSentence();
    expect(s).toContain(`£${val(`overseas_and_unknown.${LATEST.period}`).toLocaleString("en-GB")} million`);
    expect(s).toContain(`£${val(`overseas_and_unknown.${FIRST.period}`).toLocaleString("en-GB")} million`);
    expect(s).toContain("whose address was outside Great Britain or not known");
    expect(s).not.toMatch(DASHES);
  });

  it("both pages print it through the same function, and the shared chart uses the same words", () => {
    expect(page).toContain("{overseasSentence()}");
    expect(moneyPage).toContain("{overseasSentence()}");
    expect(moneyPage).not.toMatch(/paid \{gbpM\(pension/);
    expect(renderPensionSvg("x")).toContain("whose address was outside Great Britain or not known");
    expect(page).not.toMatch(/living outside Great Britain,/);
  });
});

describe("the page", () => {
  it("types no figure into the page template", () => {
    const template = page.split(/^---$/m)[2].split("<style")[0];
    const text = template.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, " ").replace(/<[^>]+>/g, " ");
    expect(text.match(/\d[\d,.]*/g) ?? []).toEqual([]);
    expect(text).not.toMatch(DASHES);
  });

  it("orders no country by value", () => {
    expect(lib).not.toMatch(/\.(sort|toSorted)\s*\(/);
    expect(page).not.toMatch(/\.(sort|toSorted)\s*\(/);
  });

  it("draws its chart with a title and description, legible on the 480 unit viewBox, and no dash", () => {
    const svg = renderSplitSvg("a");
    expect(svg).toMatch(/<title id="a-t">/);
    expect(svg).toMatch(/<desc id="a-d">/);
    expect(svg).toMatch(/viewBox="0 0 480 \d+"/);
    expect(svg).not.toMatch(DASHES);
    expect(svg).toContain(`£${val(`overseas_non_frozen.${LATEST.period}`).toLocaleString("en-GB")} million`);
  });

  it("counts money, never people, and names no nationality", () => {
    expect(page).not.toMatch(/pensioners abroad number|recipients numbered|diaspora|siphon|migrants/i);
    expect(lib).not.toMatch(/480,000/);
    expect(page).not.toMatch(/480,000|world first/i);
  });
});

describe("the CSV", () => {
  it("has one row per value in the file, each with its sheet, cell, source and date", () => {
    const rows = csvRows();
    expect(rows.length).toBe(src.values.length);
    for (const r of rows) {
      for (const c of CSV_COLUMNS) expect(r[c], c).toBeDefined();
      expect(String(r.cell)).toMatch(/^[A-Z]{1,3}\d+$/);
    }
    expect(rows.filter((r) => r.non_frozen_rate_marker === "**").length).toBe(src.values.filter((v) => v.table === "Table 2" && /\*\*/.test(v.published_label)).length);
  });
});

describe("the release entry", () => {
  it("states the page's figures as the file holds them", () => {
    const entry = RELEASES.find((r) => r.sourceUrl.endsWith("/migration/state-pension-paid-abroad/"))!;
    expect(entry).toBeDefined();
    const m = (n: number) => `£${n.toLocaleString("en-GB")} million`;
    expect(entry.summary).toContain(`${m(val(`overseas_and_unknown.${LATEST.period}`))} in ${LATEST.period}`);
    expect(entry.summary).toContain(`${m(val(`overseas_and_unknown.${FIRST.period}`))} in ${FIRST.period}`);
    expect(entry.summary).toContain(`${m(val("overseas_frozen.1998/99"))} frozen and ${m(val("overseas_non_frozen.1998/99"))} non frozen against a total of ${m(val("overseas_and_unknown.1998/99"))}`);
  });
});
