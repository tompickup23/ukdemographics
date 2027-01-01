import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { furtherDifferences } from "../scripts/model/lib/further-year.mjs";
import { listZip, readNppPopulation, unzipMember } from "../scripts/model/lib/control-totals-sources.mjs";

/**
 * --wales-control on build_control_totals.mjs. It is off unless asked for, and off
 * it must leave the v8.1 control totals as they were. Needs the held inputs
 * (link_inputs.mjs --model v8.1 --id ons_npp_2024_wales_zip), so it is skipped in CI.
 */
const NPP = "data/raw/ons_npp_wales/wa2.zip", V81 = "data/model/v81/inputs/control_totals_v81.json";
const HELD = [NPP, "data/raw/ons_mye/mye25tablesew.xlsx", "data/raw/ons_mye_timeseries/myebtablesenglandwales20112025.xlsx", "data/raw/snpp/snpp_z1.zip", "data/raw/ons_npp_england/en1.zip", "data/raw/wg_lapp/wg_lapp_2022based_036507d7_raw_extended.csv"];
const SCRIPT = "scripts/model/build_control_totals.mjs";

it("refuses a value it does not know", () => {
  const r = spawnSync(process.execPath, [SCRIPT, "--wales-control", "on"], { encoding: "utf8" });
  expect(r.status).not.toBe(0);
  expect(r.stderr).toMatch(/--wales-control: none, npp-level or npp-change/);
});

describe.skipIf(!HELD.every((f) => existsSync(f)))("--wales-control on the held inputs", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "wales-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const build = (...args) => {
    const out = path.join(dir, `${args[1] ?? "default"}.json`);
    const r = spawnSync(process.execPath, [SCRIPT, "--skip-3596", "--out", out, ...args], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr);
    return JSON.parse(readFileSync(out, "utf8"));
  };
  // In beforeAll, not in the block: vitest runs a skipped block's body to list its tests, so CI built here and failed.
  let usual, level;
  beforeAll(() => { usual = build(); level = build("--wales-control", "npp-level"); }, 120_000);
  const only = (doc, letter) => JSON.stringify(Object.entries(doc.areas).filter(([c]) => c.startsWith(letter)));

  it("changes nothing when it is not given", () => {
    expect(usual.meta).not.toHaveProperty("walesControl");
    expect(usual.meta.yearSources.at(-1).source).toMatch(/no national rescale$/);
    if (!existsSync(V81)) return;
    const v81 = JSON.parse(readFileSync(V81, "utf8"));
    delete v81.meta.builtAt;
    const { builtAt: _b, ...meta } = usual.meta;
    expect(JSON.stringify({ ...usual, meta }) === JSON.stringify(v81)).toBe(true);
  });

  it("holds each council's 2061 share after it with --hold-shares-after, and moves no year to 2061", () => {
    const longer = build("--wales-control", "npp-level", "--to", "2071", "--hold-shares-after", "2061");
    expect(furtherDifferences("controls", level, longer)).toEqual([]);
    for (const [letter, zip, prefix] of [["E", "data/raw/ons_npp_england/en1.zip", "en"], ["W", NPP, "wa"]]) {
      const member = listZip(zip).find((m) => m.toLowerCase() === `${prefix}_ppp_machine_readable.xlsx`), npp = readNppPopulation(unzipMember(zip, member), member).population;
      const codes = Object.keys(longer.areas).filter((c) => c.startsWith(letter));
      let gap = 0, drift = 0;
      for (const s of ["M", "F"]) for (let y = 2062; y <= 2071; y++) for (let a = 0; a <= 90; a++) {
        gap = Math.max(gap, Math.abs(codes.reduce((t, c) => t + longer.areas[c][s][y][a], 0) - npp[s][y][a]));
        for (const c of codes) drift = Math.max(drift, Math.abs(longer.areas[c][s][y][a] - (longer.areas[c][s][2061][a] * npp[s][y][a]) / npp[s][2061][a]));
      }
      expect(gap, letter).toBeLessThan(0.5); // up to 296 figures, each rounded to a thousandth
      expect(drift, letter).toBeLessThan(0.003);
    }
  }, 60_000);
  it("makes the 22 councils add up to ONS's projection for Wales, and leaves England alone", () => {
    const member = listZip(NPP).find((m) => /^wa_ppp_machine_readable\.xlsx$/i.test(m));
    const npp = readNppPopulation(unzipMember(NPP, member), member).population;
    const welsh = Object.keys(level.areas).filter((c) => c.startsWith("W"));
    let worst = 0;
    for (const s of ["M", "F"]) for (let y = 2026; y <= 2061; y++) for (let a = 0; a <= 90; a++) {
      worst = Math.max(worst, Math.abs(welsh.reduce((t, c) => t + level.areas[c][s][y][a], 0) - npp[s][y][a]));
    }
    expect(welsh).toHaveLength(22);
    expect(worst).toBeLessThan(0.05); // 22 figures, each rounded to a thousandth
    expect(only(level, "E") === only(usual, "E")).toBe(true);
    expect(level.meta.walesControl).toBe("npp-level");
    expect(level.label).toBe("UKD v8.2 control totals (npp-level, Wales held to ONS too)");
    expect(level.meta.yearSources.at(-1).source).toMatch(/at mid-2061 this multiplies women aged 72 by 2\.63 and women aged 83 by 0\.56, with no limit on the factor$/);
    expect(level.meta.sources.some((x) => x.file === NPP)).toBe(true);
  });
}, 120_000);
