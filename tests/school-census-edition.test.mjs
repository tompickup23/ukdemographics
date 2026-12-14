// The School Census edition the v8.1 run reads: declared once in data/model/INPUTS.json
// (editions.schoolCensus), checked against the file's own time_period, and carried
// into school-validation.json, from which the methodology prints it.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadManifest } from "../scripts/model/lib/inputs.mjs";
import { declaredSchoolCensus, editionFromTimePeriod, parseCsvLine, readSchoolCensus } from "../scripts/model/lib/school-census.mjs";
import { SCHOOL_CENSUS_EDITION, v81Steps } from "../scripts/model/lib/v81-steps.mjs";
import { schoolCheck } from "../src/lib/model-evidence";

const manifest = loadManifest("data/model/INPUTS.json");
const declared = declaredSchoolCensus(manifest);
const fetchManifest = JSON.parse(readFileSync("data/raw/manifests/dfe_pupil_characteristics.json", "utf8"));

const HEADER_2526 = "﻿time_period,time_identifier,geographic_level,country_code,country_name,region_name,region_code,old_la_code,la_name,new_la_code,pcon_code,pcon_name,phase_type_grouping,ethnicity_minor,language,headcount,percent_of_pupils";
const row = (tp, code, name, eth, n) => `${tp},Academic year,Local authority,E92000001,England,South West,E12000009,801,${name},${code},,,Total,${eth},Total,${n},0`;

function fixture(lines) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ukd-school-census-"));
  const file = path.join(dir, "dfe.csv");
  writeFileSync(file, lines.join("\n"));
  return { dir, file };
}

describe("the declared edition", () => {
  it("names one input whose edition, time period and file name agree", () => {
    expect(manifest.editions.schoolCensus).toBe(declared.id);
    expect(editionFromTimePeriod(declared.timePeriod)).toBe(declared.edition);
    expect(declared.path).toContain(declared.edition.replace("/", "-"));
    expect(declared.models).toContain("v8.1");
    expect(declared.publisher).toBe("Department for Education");
    expect(declared.title).toContain(declared.edition);
    expect(declared.source).toMatch(/^https:\/\/explore-education-statistics\.service\.gov\.uk\//);
  });

  it("is the only School Census input a v8.1 run reads", () => {
    const schools = manifest.inputs.filter((i) => i.path.startsWith("data/raw/dfe_schools/") && (i.models ?? []).includes("v8.1"));
    expect(schools.map((i) => i.id)).toEqual([declared.id]);
  });

  it("matches the bytes the fetch script recorded for that file", () => {
    // The newest stored download of that file name, so a later edition fetched for the
    // display pages does not move the model's input.
    const got = fetchManifest.attempts.filter((a) => a.file_name === path.basename(declared.path) && a.blob_sha256).at(-1);
    expect(got, "no stored download of the declared file in dfe_pupil_characteristics.json").toBeTruthy();
    expect(got.blob_sha256).toBe(declared.sha256);
    expect(got.bytes).toBe(declared.bytes);
    expect(got.url).toBe(declared.source);
  });

  it("is what steps 2.1 and 4.10 read and pass on", () => {
    expect(SCHOOL_CENSUS_EDITION).toBe(declared.edition);
    const steps = v81Steps();
    for (const id of ["school-validation", "schools-compare"]) {
      const s = steps.find((x) => x.id === id);
      expect(s.reads).toContain(declared.path);
      const at = s.args.indexOf("--edition");
      expect(s.args[at + 1]).toBe(declared.edition);
      expect(s.args[s.args.indexOf("--dfe") + 1]).toBe(declared.path);
    }
  });

  it.skipIf(!existsSync(declared.path))("is the edition and the bytes of the held file, where it is linked", () => {
    expect(createHash("sha256").update(readFileSync(declared.path)).digest("hex")).toBe(declared.sha256);
    const read = readSchoolCensus(declared.path, { edition: declared.edition });
    expect(read.edition).toBe(declared.edition);
    expect(new Set(read.rows.map((r) => r.laCode)).size).toBeGreaterThan(150);
  });
});

describe("readSchoolCensus", () => {
  it("reads by header name through a byte order mark, quoted commas and extra columns", () => {
    const { file } = fixture([
      HEADER_2526,
      row("202526", "E06000023", '"Bristol, City of"', "White - White British", 120),
      row("202526", "E06000023", '"Bristol, City of"', "Asian - Pakistani", 30),
    ]);
    const r = readSchoolCensus(file);
    expect(r.edition).toBe("2025/26");
    expect(r.rows).toEqual([
      { laCode: "E06000023", laName: "Bristol, City of", phase: "Total", ethnicity: "White - White British", language: "Total", headcount: 120 },
      { laCode: "E06000023", laName: "Bristol, City of", phase: "Total", ethnicity: "Asian - Pakistani", language: "Total", headcount: 30 },
    ]);
  });

  it("takes the newest year of a file that carries several", () => {
    const { file } = fixture([HEADER_2526, row("202425", "E06000008", "Blackburn with Darwen", "Asian - Indian", 9), row("202526", "E06000008", "Blackburn with Darwen", "Asian - Indian", 11)]);
    const r = readSchoolCensus(file);
    expect(r.years).toEqual(["2024/25", "2025/26"]);
    expect(r.rows.map((x) => x.headcount)).toEqual([11]);
  });

  it("stops on a file of another edition, a missing file and a missing column", () => {
    const { file, dir } = fixture([HEADER_2526, row("202425", "E06000008", "Blackburn with Darwen", "Asian - Indian", 9)]);
    expect(() => readSchoolCensus(file, { edition: "2025/26" })).toThrow(/is the 2024\/25 School Census; the run declares 2025\/26/);
    expect(() => readSchoolCensus(path.join(dir, "absent.csv"))).toThrow(/not found/);
    const noEth = fixture(["time_period,geographic_level,new_la_code,la_name,phase_type_grouping,language,headcount", "202526,Local authority,E1,x,Total,Total,1"]);
    expect(() => readSchoolCensus(noEth.file)).toThrow(/no "ethnicity_minor" column/);
  });

  it("parses quotes and refuses a time period that is not one academic year", () => {
    expect(parseCsvLine('a,"b, c",,"d ""e"""')).toEqual(["a", "b, c", "", 'd "e"']);
    expect(editionFromTimePeriod("202526")).toBe("2025/26");
    expect(() => editionFromTimePeriod("202527")).toThrow();
    expect(() => editionFromTimePeriod("2025/26")).toThrow();
  });
});

describe("validate_schools.mjs --edition", () => {
  const groups = { white_british: 70, white_other: 5, asian: 18, black: 4, mixed: 2, other: 1 };
  const site = { areas: { E06000023: { areaName: "Bristol, City of", current: { groups, total_population: 100000 } } } };
  const make = (tp) => {
    const lines = [HEADER_2526];
    for (const [eth, n] of [["White - White British", 600], ["Asian - Pakistani", 200]]) lines.push(row(tp, "E06000023", '"Bristol, City of"', eth, n));
    const f = fixture(lines);
    writeFileSync(path.join(f.dir, "site.json"), JSON.stringify(site));
    return f;
  };
  const run = (f, edition) =>
    spawnSync(process.execPath, [
      "scripts/model/validate_schools.mjs", "--dfe", f.file, "--projections", path.join(f.dir, "site.json"),
      "--output", path.join(f.dir, "out.json"), "--edition", edition,
    ], { encoding: "utf8" });

  it("records the edition it read from the data, and keeps a council whose name holds a comma", () => {
    const f = make("202526");
    expect(run(f, "2025/26").status).toBe(0);
    const out = JSON.parse(readFileSync(path.join(f.dir, "out.json"), "utf8"));
    expect(out.edition).toBe("2025/26");
    expect(out.source).toBe("DfE School Census 2025/26 (dfe.csv)");
    expect(out.areas.map((a) => a.areaCode)).toEqual(["E06000023"]);
  });

  it("stops, writing nothing, when the file is not the declared edition", () => {
    const f = make("202425");
    const res = run(f, "2025/26");
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/2024\/25 School Census; the run declares 2025\/26/);
    expect(existsSync(path.join(f.dir, "out.json"))).toBe(false);
  });
});

describe("schoolCheck edition", () => {
  const byGroup = Object.fromEntries(["white_british", "white_other", "asian", "black", "mixed", "other"].map((g) => [g, { mae: 1 }]));
  const stats = { areaCount: 3, ageSpecificMAE: 1, byGroupAgeSpecific: byGroup };
  it("prefers the recorded edition and refuses one that disagrees with the source line", () => {
    expect(schoolCheck({ source: "DfE School Census 2025/26 (x.csv)", edition: "2025/26", validationStats: stats }).edition).toBe("2025/26");
    expect(schoolCheck({ source: "x.csv", edition: "2025/26", validationStats: stats }).edition).toBe("2025/26");
    expect(() => schoolCheck({ source: "DfE School Census 2024/25 (x.csv)", edition: "2025/26", validationStats: stats })).toThrow();
    expect(() => schoolCheck({ source: "x", edition: "2025-26", validationStats: stats })).toThrow();
  });
});
