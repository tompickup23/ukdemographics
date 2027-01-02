import { describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { plausibleThrough, publishableYears, withheldYearsFor, PROJECTION_YEARS } from "../src/lib/projection-plausibility";
import { annotate, strip, FILE, RECORD, LIMITATION_ID, KEPT, NULLED, STATED_YEAR, keptFrom, valueAt } from "../scripts/model/annotate_withheld_years.mjs";
import { ukReleaseOn } from "../src/lib/uk-projections";
import { REPLACED } from "../scripts/model/annual_change.mjs";

const text = readFileSync(FILE, "utf8");
const data = JSON.parse(text);
const areas = Object.entries(data.areas) as [string, any][];

// From release 8.2 the flag is written from the horizon design and held by
// tests/projection-horizon.test.ts. This file holds the old rule while the switch is off.
describe.skipIf(ukReleaseOn())("withheld years in ethnic-projections.json", () => {
  it("every council's flag is what the pages' rule gives", () => {
    for (const [code, area] of areas) {
      const w = withheldYearsFor(area);
      expect(area.withheldYears, code).toEqual(w.years);
      if (w.years.length) expect(area.withheldBecause, code).toEqual({ firstYear: w.firstYear, groups: w.groups });
      else expect(area.withheldBecause, code).toBeUndefined();
      // The pages publish through plausibleThrough/publishableYears: the flag is exactly what they drop.
      const shown = publishableYears(area, PROJECTION_YEARS);
      const all = PROJECTION_YEARS.filter((y) => area.projections?.[String(y)]);
      expect([...shown, ...area.withheldYears].sort(), code).toEqual([...all].sort());
      const through = plausibleThrough(area);
      for (const y of area.withheldYears) expect(through === null || y > through, `${code} ${y}`).toBe(true);
    }
  });

  it("withholds four councils at 2051 and fourteen at 2061", () => {
    const at = (y: number) => areas.filter(([, a]) => a.withheldYears.includes(y)).map(([, a]) => a.areaName).sort();
    expect(at(2031)).toEqual([]);
    expect(at(2041)).toEqual([]);
    expect(at(2051)).toEqual(["Barnet", "Enfield", "Hackney", "Haringey"]);
    expect(at(2061)).toEqual([
      "Barnet", "Brent", "Camden", "Dartford", "Ealing", "Enfield", "Hackney",
      "Haringey", "Harrow", "Hounslow", "Islington", "Lambeth", "Southwark", "Swindon",
    ]);
    expect(data.withholding.councilsWithheldByYear).toEqual({ "2051": 4, "2061": 14 });
  });

  it("changes nothing else: without the added fields, and with the run's annualChangePp back, it is the run's file", () => {
    const record = JSON.parse(readFileSync(RECORD, "utf8"));
    const published = record.published.find((p: any) => p.path === FILE);
    const run = JSON.stringify(strip(data, JSON.parse(readFileSync(REPLACED, "utf8")).areas), null, 2);
    expect(createHash("sha256").update(run).digest("hex")).toBe(published.sha256);
    const ann = record.annotations.find((a: any) => a.step === "annotate-withheld-years");
    expect(ann.from).toBe(published.sha256);
    expect(createHash("sha256").update(text).digest("hex")).toBe(ann.sha256);
  });

  it("annotates a run whose own text already says 19 groups, and refuses a file that is not the run's", async () => {
    // What a republish does now that the methodology text counts the groups itself.
    const dir = mkdtempSync(join(tmpdir(), "annotate-"));
    try {
      for (const d of ["src/data/live", "docs/model"]) mkdirSync(join(dir, d), { recursive: true });
      for (const d of ["node_modules", "src/lib"]) symlinkSync(resolve(d), join(dir, d));
      const run = JSON.stringify(strip(data, JSON.parse(readFileSync(REPLACED, "utf8")).areas, { runSaid20: false }), null, 2);
      expect(run).toContain("with 19 ethnic groups");
      const record = { published: [{ path: FILE, sha256: createHash("sha256").update(run).digest("hex") }] };
      writeFileSync(join(dir, FILE), run);
      writeFileSync(join(dir, RECORD), JSON.stringify(record));
      await annotate({ root: dir, write: true });
      expect(readFileSync(join(dir, FILE), "utf8") === text).toBe(true); // the same file as the live one
      expect(JSON.parse(readFileSync(join(dir, RECORD), "utf8")).annotations[0].replaces).not.toMatch(/ethnic groups/);
      expect((await annotate({ root: dir })).changed).toBe(false);
      writeFileSync(join(dir, FILE), run.replace("with 19 ethnic groups", "with 18 ethnic groups"));
      await expect(annotate({ root: dir })).rejects.toThrow(/is not the run's file/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it("names the Other group carry-forward among the known limitations, with no dashes", () => {
    const lim = data.knownLimitations.find((l: any) => l.id === LIMITATION_ID);
    expect(lim.description).toMatch(/Any other ethnic group \(OOT\)/);
    expect(JSON.stringify(lim) + JSON.stringify(data.withholding)).not.toMatch(/[\u2013\u2014]| - /);
  });
});

// The published file of release 8.2. tests/projection-horizon.test.ts works every stop out again.
describe.runIf(ukReleaseOn())("the published file of release 8.2", () => {
  const at = (y: number) => areas.filter(([, a]) => a.withheldYears.includes(y)).map(([, a]) => a.areaName).sort();
  it("withholds the years of the release run: one council at 2041, five at 2051, nineteen at 2061", () => {
    expect(at(2031)).toEqual([]);
    expect(at(2041)).toEqual(["Enfield"]);
    expect(at(2051)).toEqual(["Ashfield", "Barnet", "Enfield", "Hackney", "Haringey"]);
    expect(at(2061)).toEqual([
      "Ashfield", "Barnet", "Brent", "Caerphilly", "Camden", "Dartford", "Ealing", "Enfield", "Hackney", "Haringey",
      "Harrow", "Hounslow", "Islington", "Lambeth", "North Warwickshire", "Rhondda Cynon Taf", "Southwark", "Sunderland", "Swindon",
    ]);
    expect(data.withholding.councilsWithheldByYear).toEqual({ "2041": 1, "2051": 5, "2061": 19 });
  });
  it("is the run's file with the annotation, by the UK publish record and the independent check", async () => {
    const record = JSON.parse(readFileSync("docs/model/uk-publish-record.json", "utf8")), check = JSON.parse(readFileSync("docs/model/uk-publish-check.json", "utf8"));
    const sha = (s: string) => createHash("sha256").update(s).digest("hex");
    expect(record.annotations[0].sha256).toBe(sha(text));
    // The independent check read the file before any field was set to null (1 and 2 January
    // 2027), so the live file is held to it with the run's values back and the two lists of them out. The same goes for the rates worked
    // out again from the Census.
    const run = record.published.find((p: any) => p.path === FILE).sha256;
    const asChecked = JSON.parse(text);
    for (const { field, record: file } of KEPT) {
      const kept = JSON.parse(readFileSync(file, "utf8")), keys = field.split("."), last = keys.pop()!;
      expect(kept.run, field).toBe(run);
      for (const [code, was] of Object.entries(kept.areas)) keys.reduce((at, k) => at[k], asChecked.areas[code])[last] = was;
    }
    delete asChecked.setToNull;
    delete asChecked.rebuiltFromCensus;
    expect(asChecked.withholding.figuresChanged).toMatch(/fields listed under setToNull are null/);
    asChecked.withholding.figuresChanged = "none: the withholding flag adds fields only (scripts/model/annotate_withheld_years.mjs)"; // as it read when checked
    for (const [name, hash] of Object.entries(check.files)) expect(sha(name === "ethnic-projections.json" ? JSON.stringify(asChecked, null, 2) : readFileSync(`src/data/live/${name}`, "utf8")), name).toBe(hash);
    expect((await annotate()).changed).toBe(false);
  }, 60_000);
  const runSha = JSON.parse(readFileSync("docs/model/uk-publish-record.json", "utf8")).published.find((p: any) => p.path === FILE).sha256;
  const kept = keptFrom(process.cwd(), runSha) as Record<string, Record<string, any>>;
  it("states no 2051 share outside projections for a council stopped at 2051, and still does for every other", () => {
    for (const [code, a] of areas) {
      const stopped = a.withheldYears.includes(STATED_YEAR);
      for (const field of ["headlineStat", "modelSpread2051"]) expect(Object.hasOwn(kept[field], code), `${a.areaName} ${field}`).toBe(stopped);
      if (stopped) {
        expect(a.headlineStat, a.areaName).toBeNull();
        expect(a.modelSpread2051, a.areaName).toBeNull();
      } else {
        expect(a.headlineStat?.trend, a.areaName).toMatch(/by 2051/);
        expect(a.modelSpread2051.hamiltonPerry, a.areaName).toBeCloseTo(a.projections["2051"].white_british, 1);
      }
    }
  });
  it("gives no projected foreign-born share in a sentence, here or in housing-demand.json, and keeps the exposure index's input", () => {
    const field = "impactProjections.housingDemand.implication";
    for (const [code, a] of areas) {
      const now = valueAt(a, field);
      if (Object.hasOwn(kept[field], code)) expect(now, a.areaName).toBeNull();
      else expect(now, a.areaName).toMatch(/^No country-of-birth projection for this area/);
      expect(typeof a.impactProjections.housingDemand.foreignBornGrowthPp, a.areaName).toBe("number");
    }
    const housing = readFileSync("src/data/live/housing-demand.json", "utf8");
    expect(housing).not.toMatch(/housingImplication|foreign-born share/);
  });
  it("lists every field it sets to null, with the reason and the number of councils", () => {
    expect(data.setToNull).toEqual(NULLED.map(({ field, where, reason }) => ({ field: `areas.<code>.${field}`, where, reason, councils: areas.filter(([, a]) => valueAt(a, field) === null).length })));
    expect(data.setToNull.map((f: any) => f.councils)).toEqual([5, 5, 307, 318, 318]);
    expect(JSON.stringify(data.setToNull)).not.toMatch(/[\u2013\u2014]| - /);
  });
  it("is the run's file with the run's values back and the annotation out", () => {
    const run = JSON.stringify(strip(data, JSON.parse(readFileSync(REPLACED, "utf8")).areas, { runSaid20: false, stated: kept }), null, 2);
    expect(createHash("sha256").update(run).digest("hex")).toBe(runSha);
  });
});
