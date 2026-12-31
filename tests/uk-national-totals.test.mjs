import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import XLSX from "xlsx";
import {
  AGES,
  FILES,
  NATIONS,
  SEXES,
  SUM_TOLERANCE,
  UNIONS,
  checkCells,
  checkCover,
  checkSum,
  compareWithEstimates,
  coverValue,
} from "../scripts/model/build_uk_national_totals.mjs";
import { DATASETS } from "../scripts/fetch/fetch-projection-inputs.mjs";
import { listZip, readNppPopulation, unzipMember } from "../scripts/model/lib/control-totals-sources.mjs";
import { loadManifest } from "../scripts/model/lib/inputs.mjs";

/**
 * The national control totals for the UK model
 * (scripts/model/build_uk_national_totals.mjs). The first two blocks use small
 * fixtures and run in CI, each with a planted fault the build must stop on. The
 * last reads the held ONS files and the built output, and is skipped without them.
 */
const YEARS = [2024, 2025];
const flat = (v) => ({ M: { 2024: AGES.map(() => v), 2025: AGES.map(() => v) }, F: { 2024: AGES.map(() => v), 2025: AGES.map(() => v) } });
const nations = () => ({ England: flat(50), Wales: flat(3), Scotland: flat(5), "Northern Ireland": flat(2) });
const cover = (coverage, projection = "Principal projection", title = "National population projections: 2024-based") => [title, "Date published: 28 April 2026", `Coverage: ${coverage}`, `Projection: ${projection}`];

/** A workbook in the layout of ONS's machine-readable file, for the shared reader. */
function workbook(coverage, value) {
  const labels = [...Array.from({ length: 105 }, (_, i) => String(i)), "105 - 109", "110 and over"];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cover(coverage).map((l) => [l])), "Cover sheet");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Sex", "Age", "2024", "2025"], ...["Females", "Males"].flatMap((s) => labels.map((a) => [s, a, value, value + 1]))]), "Population");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

describe("reading a national projection workbook", () => {
  it("sums the seventeen rows from 90 upwards into one cell and leaves the rest as published", () => {
    const npp = readNppPopulation(workbook("Scotland", 10), "fixture");
    expect(npp.years).toEqual(YEARS);
    expect(npp.population.M[2024]).toHaveLength(91);
    expect(npp.population.M[2024][89]).toBe(10);
    expect(npp.population.F[2025][90]).toBe(17 * 11);
    expect(checkCover(npp.cover, { coverage: "Scotland", where: "fixture" })).toMatchObject({ coverage: "Scotland", published: "28 April 2026" });
  });

  it("stops on another area, another variant or another edition", () => {
    expect(() => checkCover(cover("Wales"), { coverage: "Scotland", where: "x" })).toThrow(/expected coverage Scotland/);
    expect(() => checkCover(cover("Scotland", "High migration"), { coverage: "Scotland", where: "x" })).toThrow(/principal/);
    expect(() => checkCover(cover("Scotland", "Principal projection", "National population projections: 2022-based"), { coverage: "Scotland", where: "x" })).toThrow(/2024-based/);
    expect(coverValue(["Coverage: Wales"], "coverage")).toBe("Wales");
    expect(coverValue([], "Coverage")).toBeNull();
  });
});

describe("national totals checks", () => {
  it("passes four nations that add up to the UK file and three to the Great Britain file", () => {
    expect(checkSum(nations(), "United Kingdom", flat(60), UNIONS["United Kingdom"], YEARS)).toMatchObject({ cells: 2 * 2 * 91, largestGap: 0 });
    expect(checkSum(nations(), "Great Britain", flat(58), UNIONS["Great Britain"], YEARS).cells).toBe(2 * 2 * 91);
  });

  it("stops on a gap of one person in one cell, at a single year of age and at 90 and over", () => {
    expect(SUM_TOLERANCE).toBe(0);
    for (const age of [40, 90]) {
      const uk = flat(60);
      uk.M[2025][age] = 61;
      expect(() => checkSum(nations(), "United Kingdom", uk, UNIONS["United Kingdom"], YEARS)).toThrow(new RegExp(`M age ${age} mid-2025: .* is 60, ONS's own figure is 61`));
    }
    const blank = flat(60);
    blank.F[2024][3] = Number.NaN;
    expect(() => checkSum(nations(), "United Kingdom", blank, UNIONS["United Kingdom"], YEARS)).toThrow(/F age 3 mid-2024/);
  });

  it("stops when a nation is swapped for another", () => {
    const wrong = nations();
    wrong.Wales = flat(5);
    expect(() => checkSum(wrong, "United Kingdom", flat(55), UNIONS["United Kingdom"], YEARS)).toThrow(/ONS's own figure is 55/);
  });

  it("stops on a missing year, a missing age, a blank and a negative figure", () => {
    expect(checkCells(flat(1), YEARS, "x")).toBe(2 * 2 * 91);
    expect(() => checkCells(flat(1), [2024, 2026], "x")).toThrow(/no figures for M mid-2026/);
    const short = flat(1);
    short.F[2025].pop();
    expect(() => checkCells(short, YEARS, "x")).toThrow(/90 ages/);
    const blank = flat(1);
    blank.F[2024][12] = Number(undefined);
    expect(() => checkCells(blank, YEARS, "x")).toThrow(/F age 12 mid-2024 is not a number/);
    const negative = flat(1);
    negative.M[2024][90] = -1;
    expect(() => checkCells(negative, YEARS, "x")).toThrow(/negative/);
  });

  it("reports the gap from the mid-year estimate without changing either figure", () => {
    const estimates = { years: YEARS, countries: { S92000003: { M: [AGES.map(() => 5), AGES.map(() => 4)], F: [AGES.map(() => 5), AGES.map(() => 5)] } } };
    const c = compareWithEstimates({ Scotland: flat(5) }, estimates, [...YEARS, 2026]);
    expect(c.Scotland[2024].difference).toBe(0);
    expect(c.Scotland[2025]).toMatchObject({ difference: 91, equalCells: 91, largestCell: { gap: 1, sex: "M" } });
    expect(c.Scotland[2025].differenceByAge).toEqual({ "0 to 17": 18, "18 to 34": 17, "35 to 64": 30, "65 and over": 26 });
    expect(c.Scotland[2026]).toBeUndefined();
  });
});

describe("the register and the fetch script", () => {
  const manifest = loadManifest();
  it("hold all six files in one edition, each with its own manifest", () => {
    for (const [area, file] of Object.entries(FILES)) {
      const input = manifest.inputs.find((i) => i.id === file.id);
      expect(input, area).toBeDefined();
      expect(input.title).toContain("2024-based");
      const record = JSON.parse(readFileSync(input.manifest, "utf8"));
      expect(record.current.fileSha256, area).toBe(input.sha256);
      expect(record.current.sizeBytes, area).toBe(input.bytes);
      expect(record.current.sourceUrl, area).toMatch(/^https:\/\/www\.ons\.gov\.uk\/file\?uri=.*\/2024based\/[^/]+\.zip$/);
    }
    expect(new Set(Object.values(FILES).map((f) => manifest.inputs.find((i) => i.id === f.id).sha256)).size).toBe(6);
  });

  it("fetch only the edition the England file is held in, and never the extra variants page", () => {
    const base = "/peoplepopulationandcommunity/populationandmigration/populationprojections/datasets/";
    const slug = "z5zippedpopulationprojectionsdatafilesscotland";
    const page = [`${slug}/2026based/sc9.zip`, `${slug}/2024based/sc1.zip`, `${slug}/2022based/sc.zip`, "z5zippedpopulationprojectionsdatafilesextravariantsscotland/2024based/x.zip"].map((f) => `<a href="/file?uri=${base}${f}">`).join("\n");
    expect([...page.matchAll(DATASETS.ons_npp_scotland.link)].map((m) => m[1])).toEqual([`/file?uri=${base}${slug}/2024based/sc1.zip`]);
    for (const [area, file] of Object.entries(FILES)) {
      const input = manifest.inputs.find((i) => i.id === file.id);
      const dataset = DATASETS[input.path.split("/")[2]];
      const uri = input.sourceUrl ?? JSON.parse(readFileSync(input.manifest, "utf8")).current.sourceUrl;
      expect(`<a href="${uri.replace("https://www.ons.gov.uk", "")}">`, area).toMatch(new RegExp(dataset.link.source, "i"));
    }
  });

  it("leave the live v8.1 model's inputs alone", () => {
    for (const area of ["Wales", "Scotland", "Northern Ireland", "United Kingdom", "Great Britain"]) {
      expect(manifest.inputs.find((i) => i.id === FILES[area].id).models).toEqual([]);
    }
    for (const name of ["ons_npp_wales", "ons_npp_scotland", "ons_npp_northern_ireland", "ons_npp_uk", "ons_npp_gb"]) {
      expect(DATASETS[name].notInAll).toBe(true);
      expect(DATASETS[name].store).toBe("ukd");
    }
  });
});

const BUILT = "data/model/uk_national_totals.json";
const held = Object.fromEntries(Object.entries(FILES).map(([area, f]) => [area, loadManifest().inputs.find((i) => i.id === f.id)?.path]));
const ready = existsSync(BUILT) && Object.values(held).every((p) => p && existsSync(p));

describe.skipIf(!ready)("built national totals against the held ONS files", () => {
  const doc = ready ? JSON.parse(readFileSync(BUILT, "utf8")) : null;

  /** Rows of the Population sheet, read here without the shared reader. */
  function rows(area) {
    const member = listZip(held[area]).find((m) => /_ppp_machine_readable\.xlsx$/i.test(m));
    const wb = XLSX.read(unzipMember(held[area], member), { sheets: ["Population"] });
    return XLSX.utils.sheet_to_json(wb.Sheets.Population, { header: 1, blankrows: false });
  }

  it("holds every nation, sex, age and year from mid-2024 to mid-2061", () => {
    expect(Object.keys(doc.nations)).toEqual(NATIONS);
    expect(doc.years[0]).toBe(2024);
    expect(doc.years.at(-1)).toBe(2061);
    expect(doc.years).toHaveLength(38);
    for (const n of NATIONS) for (const s of SEXES) for (const y of doc.years) expect(doc.nations[n][s][y]).toHaveLength(91);
    expect(doc.meta.checks.cellsChecked).toBe(6 * 2 * 38 * 91);
  });

  it("equals the published cells of all four nations, read a second way", () => {
    for (const n of NATIONS) {
      const table = rows(n);
      const header = table[0].map(String);
      let checked = 0;
      let wrong = 0;
      for (const y of doc.years) {
        const col = header.indexOf(String(y));
        for (const [label, s] of [["Males", "M"], ["Females", "F"]]) {
          const mine = table.filter((r) => r[0] === label);
          expect(mine).toHaveLength(107);
          for (let a = 0; a < 90; a++) {
            checked += 1;
            if (mine[a][col] !== doc.nations[n][s][y][a] || Number(mine[a][1]) !== a) wrong += 1;
          }
          checked += 1;
          if (mine.slice(90).reduce((acc, r) => acc + r[col], 0) !== doc.nations[n][s][y][90]) wrong += 1;
        }
      }
      expect(checked).toBe(38 * 2 * 91);
      expect(wrong, n).toBe(0);
    }
  }, 120_000);

  it("gives the figures the note in docs/model quotes", () => {
    const note = readFileSync("docs/model/UK_NATIONAL_TOTALS.md", "utf8");
    const table = [...note.matchAll(/^\| ([A-Z][A-Za-z ]+) \| mid-(\d{4}) \| ([\d,]+) \| ([\d,]+) \| (-?[\d,]+) \| (-?[\d.]+) \| (\d+) \|$/gm)];
    const number = (t) => Number(t.replaceAll(",", ""));
    expect(table).toHaveLength(12);
    for (const [, area, year, projection, estimate, difference, percent, equal] of table) {
      const c = doc.meta.estimates.comparison[area][year];
      expect([number(projection), number(estimate), number(difference), number(equal)], `${area} mid-${year}`).toEqual([c.projection, c.estimate, c.difference, c.equalCells]);
      expect(Math.abs(number(percent) - (c.difference / c.estimate) * 100), `${area} mid-${year}`).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it("adds up exactly to ONS's own UK and Great Britain files", () => {
    for (const [union, parts] of Object.entries(UNIONS)) {
      const table = rows(union);
      const header = table[0].map(String);
      for (const y of doc.years) {
        const col = header.indexOf(String(y));
        for (const [label, s] of [["Males", "M"], ["Females", "F"]]) {
          const mine = table.filter((r) => r[0] === label);
          for (let a = 0; a < 91; a++) {
            const published = a < 90 ? mine[a][col] : mine.slice(90).reduce((acc, r) => acc + r[col], 0);
            const sum = parts.reduce((acc, n) => acc + doc.nations[n][s][y][a], 0);
            if (sum !== published) throw new Error(`${union} ${s} ${a} mid-${y}: ${sum} against ${published}`);
          }
        }
      }
    }
  }, 120_000);
});
