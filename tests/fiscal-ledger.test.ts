/**
 * The reconciliation harness for the fiscal ledger engine (src/lib/fiscal-ledger/).
 *
 * Tier A: the engine, given each body's own published inputs, must return each body's own
 * published answer to the rounding that body printed. A failure here fails the build.
 * Tier B: reported, not asserted. Printed with the gap that remains; never a site estimate.
 *
 * Method and results: docs/model/fiscal-ledger-inputs-2026-12.md.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  HOME_OFFICE_LINES,
  IPPR_LINES,
  IPPR_LINE_TARGETS,
  MAC,
  OBR_C413_TARGETS,
  OBR_EXTRACT,
  TARGETS,
  VOLUMES,
  bandsToSingleYears,
  chart413Cumulative,
  chart46NetByBand,
  cumulativeTo,
  lineTotal,
  presentValueTo,
  roundToStep,
  scenarioTotal,
  stayerWeight,
  yearlyFromCumulative,
  type MigrantPath,
  type Source,
  type Sourced
} from "../src/lib/fiscal-ledger";

const MIGRANTS: MigrantPath[] = ["Low-wage migrant", "Average-wage migrant", "High-wage migrant"];

describe("tier A: Home Office, minus £10 billion (5 March 2026)", () => {
  it("reproduces each line of section 2.3 to £0.1 billion", () => {
    expect(roundToStep(lineTotal(HOME_OFFICE_LINES[0]), 1e8)).toBe(TARGETS.hoCareWorkers.value);
    expect(roundToStep(lineTotal(HOME_OFFICE_LINES[1]), 1e8)).toBe(TARGETS.hoAdultDependants.value);
  });

  it("reproduces the £9.5 billion total and the £10 billion to the nearest billion", () => {
    const total = scenarioTotal(HOME_OFFICE_LINES);
    expect(roundToStep(total, TARGETS.hoTotalTenth.printedStep)).toBe(TARGETS.hoTotalTenth.value);
    expect(roundToStep(total, TARGETS.hoTotalBillion.printedStep)).toBe(TARGETS.hoTotalBillion.value);
  });
});

describe("tier A: IPPR, plus £115 billion (2 November 2026)", () => {
  it("reproduces each table row to the whole billion IPPR printed", () => {
    IPPR_LINES.forEach((line, i) => {
      const target = IPPR_LINE_TARGETS[i];
      expect(roundToStep(lineTotal(line), target.printedStep), line.label).toBe(target.value);
    });
  });

  it("reproduces the £115 billion total from the unrounded lines", () => {
    expect(roundToStep(scenarioTotal(IPPR_LINES), TARGETS.ipprTotal.printedStep)).toBe(TARGETS.ipprTotal.value);
  });

  it("matches IPPR's note that the rows may not sum: the printed rows add to 114", () => {
    const printedRows = IPPR_LINE_TARGETS.reduce((s, t) => s + t.value, 0);
    expect(printedRows).toBe(114e9);
    expect(printedRows).not.toBe(TARGETS.ipprTotal.value);
  });
});

/**
 * Tier A reconciles to totals printed to £0.1 billion (Home Office) or a whole billion (IPPR),
 * so an input can be wrong by an amount the rounding hides (source check of PR 188, defect 2).
 * These tests close that gap: each input must equal the number printed in its own quoted
 * source words, those words must appear in the held raw text where it is present, and each
 * line's unrounded product is pinned exactly. Detection limits: docs/model/fiscal-ledger-inputs-2026-12.md, 4.1.
 */
describe("tier A without the rounding: exact inputs and unrounded products", () => {
  /** A number as printed: optional sign, optional £, digits with commas, optional " billion". */
  const printed = (token: string): number => {
    const m = /^([+-]?)£?\s?([\d,]+(?:\.\d+)?)( billion)?$/.exec(token.trim());
    if (!m) throw new Error(`not a printed number: ${token}`);
    const n = Number(m[2].replace(/,/g, "")) * (m[3] ? 1e9 : 1);
    return m[1] === "-" ? -n : n;
  };

  // [record, the token in its quoted words that carries the value, multiplier for the printed
  // unit, sign the record applies]. The Home Office prints costs as positive "net cost"; the
  // engine carries the sign of a net contribution. IPPR's table is in £ billions.
  const INPUTS: [string, Sourced, string, number, 1 | -1][] = [
    ["MAC SW excl. H&C", MAC.skilledWorkerExclHC, "+£689,000", 1, 1],
    ["MAC SW stayers", MAC.skilledWorkerExclHCStayers, "+£931,000", 1, 1],
    ["MAC SW leavers", MAC.skilledWorkerExclHCLeavers, "+£174,000", 1, 1],
    ["MAC care worker", MAC.careWorker, "-£36,000", 1, 1],
    ["MAC H&C main applicant", MAC.healthCareMainApplicant, "+£54,000", 1, 1],
    ["MAC SW adult dependant", MAC.skilledWorkerExclHCAdultDependant, "+£3,000", 1, 1],
    ["MAC H&C adult dependant", MAC.healthCareAdultDependant, "-£67,000", 1, 1],
    ["HO care workers", VOLUMES.hoCareWorkers, "117,000", 1, 1],
    ["HO adult dependants", VOLUMES.hoCareAdultDependants, "79,000", 1, 1],
    ["IPPR SW main", VOLUMES.ipprSkilledWorkerMain, "164,000", 1, 1],
    ["IPPR SW dependants", VOLUMES.ipprSkilledWorkerAdultDependants, "75,000", 1, 1],
    ["IPPR H&C main", VOLUMES.ipprHealthCareMain, "189,000", 1, 1],
    ["IPPR H&C dependants", VOLUMES.ipprHealthCareAdultDependants, "129,000", 1, 1],
    ["HO target care workers", TARGETS.hoCareWorkers, "£4.2 billion", 1, -1],
    ["HO target dependants", TARGETS.hoAdultDependants, "£5.3 billion", 1, -1],
    ["HO target total", TARGETS.hoTotalTenth, "£9.5 billion", 1, -1],
    ["HO target total, nearest billion", TARGETS.hoTotalBillion, "£10 billion", 1, -1],
    ["IPPR row SW main", TARGETS.ipprSkilledWorkerMain, "113", 1e9, 1],
    ["IPPR row H&C main", TARGETS.ipprHealthCareMain, "10", 1e9, 1],
    ["IPPR row SW dependants", TARGETS.ipprSkilledWorkerAdultDependants, "0", 1e9, 1],
    ["IPPR row H&C dependants", TARGETS.ipprHealthCareAdultDependants, "-9", 1e9, 1],
    ["IPPR total", TARGETS.ipprTotal, "£115 billion", 1, 1]
  ];

  it("every input and target equals the number printed in its own quoted source words", () => {
    for (const [name, rec, token, unit, sign] of INPUTS) {
      expect(rec.source.quoted, `${name}: quoted words`).toContain(token);
      expect(rec.value, name).toBe(sign * printed(token) * unit);
    }
  });

  // The held raw text of each document (Reports repo research folder). Skipped, by name, when absent.
  const RESEARCH = process.env.FISCAL_RESEARCH_DIR ?? path.join(os.homedir(), "reports/Website_Audits/ukd_fiscal_in_v_out_research_2026-12-02");
  const RAW_TEXT: Record<string, string> = {
    "Migration Advisory Committee|The Fiscal Impact of Immigration: Static and Dynamic Estimates for the UK": "source_text/mac2025.txt",
    "Migration Advisory Committee|Migration Advisory Committee (MAC) annual report, 2025": "ledger_sources/mac_ar2025.txt",
    "Home Office|Estimated lifetime net fiscal costs for care workers and their adult dependants": "ledger_sources/ho_carework_note.txt",
    "Institute for Public Policy Research (Morris, M.)|Earned settlement: Decision time": "ledger_sources/ippr_paper.txt"
  };
  const squash = (t: string) => t.replace(/[\s\u00a0]+/g, " ").trim();
  const rawFiles = Object.values(RAW_TEXT).map((f) => path.join(RESEARCH, f));
  const rawPresent = rawFiles.every((f) => fs.existsSync(f));
  const rawTest = rawPresent ? it : it.skip;
  rawTest(
    rawPresent
      ? "each quoted source sentence appears in the held raw text of its document"
      : `SKIPPED: held raw text absent (needs ${rawFiles.join("; ")}); set FISCAL_RESEARCH_DIR`,
    () => {
      for (const [name, rec] of INPUTS) {
        const quoted = rec.source.quoted as string;
        // The bare table cells ("113", "-9") would match anywhere; only sentences are checked.
        if (quoted.length < 15) continue;
        const file = RAW_TEXT[`${rec.source.publisher}|${rec.source.title}`];
        expect(file, `${name}: no raw text mapped`).toBeTruthy();
        const raw = squash(fs.readFileSync(path.join(RESEARCH, file), "utf8"));
        expect(raw.includes(squash(quoted)), `${name}: "${quoted}" not found in ${file}`).toBe(true);
      }
    }
  );

  it("each line's unrounded product is exact (any change to an input moves it)", () => {
    const products = [...HOME_OFFICE_LINES, ...IPPR_LINES].map((l) => [l.label, lineTotal(l)]);
    expect(products).toEqual([
      ["Care workers", -4_212_000_000],
      ["Adult dependants", -5_293_000_000],
      ["Skilled worker main applicant (excluding health and care)", 112_996_000_000],
      ["Health and care worker main applicant", 10_206_000_000],
      ["Skilled worker adult dependant (excluding health and care)", 225_000_000],
      ["Health and care worker adult dependant", -8_643_000_000]
    ]);
    expect(scenarioTotal(HOME_OFFICE_LINES)).toBe(-9_505_000_000);
    expect(scenarioTotal(IPPR_LINES)).toBe(114_784_000_000);
  });
});

describe("tier A: OBR Chart 4.13 (September 2024, corrected 14 November 2024)", () => {
  for (const { label, age, target } of OBR_C413_TARGETS) {
    it(`${label} at age ${age}: sum of the yearly series from arrival at 25 (the sum equals the stored cell by construction; the printed reading is the data check)`, () => {
      const cumulative = chart413Cumulative(label);
      const yearly = yearlyFromCumulative(cumulative);
      const sum = cumulativeTo(yearly, age);
      // True by construction: the yearly values are differences of the stored cumulative series,
      // so their sum telescopes back to the stored cell whatever the data. This catches faults in
      // the engine's age indexing, start age and summation only. The stored cells themselves are
      // checked against the workbooks in tests/fiscal-ledger-cells.test.ts.
      expect(sum).toBeCloseTo(cumulative.values[age] as number, 9);
      // And to the rounding the reading was printed to.
      expect(roundToStep(sum, target.printedStep)).toBeCloseTo(target.value, 9);
    });
  }

  it("the migrant series start at age 25 and run to 100", () => {
    for (const label of MIGRANTS) {
      const s = chart413Cumulative(label);
      expect(s.values.findIndex((v) => v !== null)).toBe(25);
      expect(s.ages.at(-1)).toBe(100);
      expect(s.values.slice(25).every((v) => typeof v === "number")).toBe(true);
    }
  });

  it("the resident line equals a running total of sheet C4.6 at every band end (an independent sheet)", () => {
    const band = chart46NetByBand();
    const spread = bandsToSingleYears(band.bands, band.values, "C4.6 net, single years", band.unit, band.source);
    const resident = chart413Cumulative("Representative UK resident");
    for (let end = 9; end <= 99; end += 10) {
      expect(cumulativeTo(spread, end), `age ${end}`).toBeCloseTo(resident.values[end] as number, 9);
    }
  });
});

describe("tier B: reported, not asserted", () => {
  it("OBR Chart 4.13 paths discounted at 3% real to arrival", () => {
    const rows = MIGRANTS.map((label) => {
      const yearly = yearlyFromCumulative(chart413Cumulative(label));
      return {
        path: label,
        undiscounted82: cumulativeTo(yearly, 82),
        pv3_82: presentValueTo(yearly, 0.03, 82),
        undiscounted100: cumulativeTo(yearly, 100),
        pv3_100: presentValueTo(yearly, 0.03, 100)
      };
    });
    console.info("Tier B, OBR C4.13 at 3% (£ thousand):", JSON.stringify(rows, (_k, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)));
    for (const r of rows) expect(Number.isFinite(r.pv3_100)).toBe(true);
  });

  it("weight on stayers at which MAC's route average sits between its stayer and leaver values", () => {
    const w = stayerWeight(MAC.skilledWorkerExclHC.value, MAC.skilledWorkerExclHCStayers.value, MAC.skilledWorkerExclHCLeavers.value);
    console.info(`Tier B, MAC SW excl. H&C: implied stayer weight ${w.toFixed(4)}, leaver weight ${(1 - w).toFixed(4)} (arithmetic only)`);
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThan(1);
  });
});

describe("inputs carry their sources", () => {
  const all: Sourced[] = [
    ...Object.values(MAC),
    ...Object.values(VOLUMES),
    ...Object.values(TARGETS),
    ...OBR_C413_TARGETS.map((t) => t.target)
  ];
  const fields: (keyof Source)[] = ["publisher", "title", "locator", "date", "url"];

  it("every value names publisher, title, locator, date and url, and what it counts", () => {
    for (const v of all) {
      for (const f of fields) expect(v.source[f], `${v.countOf}: ${f}`).toBeTruthy();
      expect(v.unit).toBeTruthy();
      expect(v.countOf).toBeTruthy();
      expect(Number.isFinite(v.value)).toBe(true);
    }
  });

  it("the committed extract names the workbook hashes the manifests record", () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve("data/raw/manifests/obr_frs_annexes.json"), "utf8"));
    expect(OBR_EXTRACT.frs2026.workbookSha256).toBe(manifest.current.fileSha256);
    expect(OBR_EXTRACT.frs2024.workbookSha256).toBe("23136a2777076a080f7a99d3ab7641c5ecfa51c8bf005228a4032f81c8a7da55");
  });

  it("the engine core imports no Node or DOM modules, so it can run in the browser", () => {
    const dir = path.resolve("src/lib/fiscal-ledger");
    for (const file of fs.readdirSync(dir)) {
      const text = fs.readFileSync(path.join(dir, file), "utf8");
      expect(text, file).not.toMatch(/from\s+["']node:|require\(|\bdocument\.|\bwindow\./);
    }
  });
});
