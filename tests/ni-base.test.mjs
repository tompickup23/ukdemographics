import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import XLSX from "xlsx";
import { INPUT_IDS, PERTURBATION_LIMIT, buildFiles, buildNational, openInput, readInputs } from "../scripts/model/build_ni_base.mjs";
import { unzipMember } from "../scripts/model/lib/control-totals-sources.mjs";
import { SCHEMES, requireScheme, withScheme } from "../scripts/model/lib/group-schemes.mjs";
import { heldPath, loadManifest } from "../scripts/model/lib/inputs.mjs";
import {
  AGES, BANDS_2001, BANDS_2011, BANDS_2021, CATEGORIES_2021, GROUP_CODES, LAYOUT_2001, NI_CODE, NI_DISTRICTS, SCHEME_INPUT_2021, SEXES,
  assertBase, bandTotals, checkDistrictsSum, checkHeadings, checkSheetAddsUp, fitArea, groupsFile, readDistrictProjections, readDt0035, readEthnicSheet, readJsonStat, scaleToTotals, shapeThroughBands, toBaseShape,
} from "../scripts/model/lib/ni-base.mjs";

/**
 * Northern Ireland's base files (scripts/model/build_ni_base.mjs). The first blocks plant
 * faults in small fixtures and run in CI. The last re-reads NISRA's held files by sheet and
 * cell and rebuilds in memory; it is skipped where the files are not held.
 */
const sum = (a) => a.reduce((x, y) => x + y, 0);
const flat = (v) => AGES.map(() => v);

describe("reading the published tables", () => {
  const HEADER = "Local Government District 2014 Code,Local Government District 2014 Label,Ethnic Group Code,Ethnic Group Label,Age - 19 Categories Code,Age - 19 Categories Label,Sex Code,Sex Label,Count";
  const dt = () => {
    const rows = [];
    for (const c of NI_DISTRICTS) CATEGORIES_2021.forEach((k, e) => BANDS_2021.forEach((b, i) => ["Female", "Male"].forEach((s, x) => {
      rows.push([c, c === "N09000002" ? '"Armagh City, Banbridge and Craigavon"' : c, e + 1, k.label, i + 1, b.from === 90 ? "90+ years" : `${b.from}-${b.to} years`, x + 1, s, 3].join(","));
    })));
    return rows;
  };
  const text = (rows, header = HEADER) => [header, ...rows].join("\n");

  it("reads a complete DT-0035", () => {
    const { counts, names } = readDt0035(text(dt()));
    expect(counts.N09000011.ROM.F[18]).toBe(3);
    expect(names.N09000002).toBe("Armagh City, Banbridge and Craigavon");
  });

  it("refuses a missing, repeated, blank or unknown row, or another header", () => {
    const rows = dt();
    expect(rows).toHaveLength(5434);
    expect(() => readDt0035(text(rows.slice(1)))).toThrow(/5433 cells, expected 5434/);
    expect(() => readDt0035(text([...rows, rows[0]]))).toThrow(/there twice/);
    const swap = (from, to) => [rows[0].replace(from, to), ...rows.slice(1)];
    expect(() => readDt0035(text(swap(/,3$/, ",")))).toThrow(/is not a count/);
    expect(() => readDt0035(text(swap(/,3$/, ",-3")))).toThrow(/is not a count/);
    expect(() => readDt0035(text(swap(",White,", ",White British,")))).toThrow(/unexpected category/);
    expect(() => readDt0035(text(swap("N09000001", "N09000012")))).toThrow(/unexpected district/);
    expect(() => readDt0035(text(swap("0-4 years", "0-5 years")))).toThrow(/unexpected age band/);
    expect(() => readDt0035(text(rows, HEADER.replace("Count", "Value")))).toThrow(/unexpected header/);
  });

  const s303 = () => {
    const line = (label, k) => [label, 12 * k, ...new Array(12).fill(k)];
    const block = (label, k) => [line(label, 14 * k), ...LAYOUT_2001.bandLabels.map((b) => line(`   ${b}`, k)), [""]];
    return [["Table"], [null, ...LAYOUT_2001.headings], ...block("All persons", 2), ...block("Males", 1), ...block("Females", 1)];
  };
  const read = (rows) => {
    checkHeadings(rows, LAYOUT_2001, "S303");
    const sheet = readEthnicSheet(rows, { ...LAYOUT_2001, where: "S303" });
    return checkSheetAddsUp(sheet, "S303");
  };

  it("reads a census sheet and refuses moved headings, moved bands and parts that do not add up", () => {
    expect(read(s303())).toBe(0);
    const fault = (change) => { const r = s303(); change(r); return () => read(r); };
    expect(fault((r) => { [r[1][2], r[1][3]] = [r[1][3], r[1][2]]; })).toThrow(/headed "Irish Traveller", expected "White"/);
    expect(fault((r) => { r[4][0] = "   5 to 10"; })).toThrow(/expected "5 to 9"/);
    expect(fault((r) => { r[3][2] = 3; })).toThrow(/sum of the groups, is 25, the table prints 24/);
    expect(fault((r) => { r[3][2] = null; })).toThrow(/is not a count/);
    expect(fault((r) => { r[3][2] = "-"; })).toThrow(/sum of the groups/);
    expect(fault((r) => { r.splice(18, 1 + 14 + 1); })).toThrow(/expected the "Males" block/);
  });

  it("refuses a blank cell or an unknown category in a portal table", () => {
    const doc = { id: ["A", "B"], size: [1, 2], value: [5, null], dimension: { A: { category: { index: ["x"], label: { x: "X" } } }, B: { category: { index: { p: 0, q: 1 }, label: { p: "P", q: "Q" } } } } };
    const t = readJsonStat(doc, "T");
    expect(t.get({ B: "p" })).toBe(5);
    expect(() => t.get({ B: "q" })).toThrow(/no usable count/);
    expect(() => t.get({ B: "z" })).toThrow(/no category "z" in B/);
    expect(() => readJsonStat({ ...doc, size: [1, 3] }, "T")).toThrow(/expected 3/);
  });

  it("refuses a missing, unregistered or changed input", () => {
    const store = { ukd: { env: "UKD_TEST_UNSET", default: "/nonexistent" } };
    const input = { id: "x", path: "package.json", store: "ukd", storePath: "x", sha256: "0".repeat(64) };
    expect(() => openInput({ stores: store, inputs: [] }, "x")).toThrow(/not in data\/model\/INPUTS.json/);
    expect(() => openInput({ stores: store, inputs: [input] }, "x")).toThrow(/is not the 000000000000/);
    expect(() => openInput({ stores: store, inputs: [{ ...input, path: "no/such/file" }] }, "x")).toThrow(/input missing/);
  });
});

describe("fitting", () => {
  it("every set of bands covers 0 to 90 once", () => {
    for (const bands of [BANDS_2001, BANDS_2011, BANDS_2021]) expect(bands.flatMap((b) => AGES.slice(b.from, b.to + 1))).toEqual([...AGES]);
  });

  it("draws a line that keeps each band's total and never falls below nought", () => {
    for (const bands of [BANDS_2001, BANDS_2011, BANDS_2021]) {
      const counts = bands.map((_, i) => [0, 1, 50, 400, 90, 3][i % 6]);
      const shape = shapeThroughBands(counts, bands, flat(10));
      expect(Math.min(...shape)).toBeGreaterThanOrEqual(0);
      bandTotals(shape, bands).forEach((v, i) => { if (bands[i].to < 75) expect(v).toBeCloseTo(counts[i], 9); });
      expect(sum(shape)).toBeCloseTo(sum(counts), 9);
    }
  });

  it("meets the group bands and everyone's single years together", () => {
    const ages = { M: AGES.map((a) => 1000 - a * 10), F: AGES.map((a) => 1000 - a * 9) };
    const small = { M: BANDS_2021.map((_, i) => i + 1), F: BANDS_2021.map(() => 4) };
    const counts = { WHI: Object.fromEntries(SEXES.map((s) => [s, bandTotals(ages[s], BANDS_2021).map((v, i) => v - small[s][i])])), IND: small };
    const nationShapes = { IND: Object.fromEntries(SEXES.map((s) => [s, shapeThroughBands(small[s], BANDS_2021, ages[s])])) };
    const { cells } = fitArea({ counts, ages, nationShapes, bands: BANDS_2021 });
    for (const s of SEXES) {
      AGES.forEach((a) => expect(cells.WHI[s][a] + cells.IND[s][a]).toBeCloseTo(ages[s][a], 6));
      bandTotals(cells.IND[s], BANDS_2021).forEach((v, i) => expect(v).toBeCloseTo(small[s][i], 6));
    }
  });

  it("scales a band to the published total and refuses one too far away", () => {
    const one = (n) => ({ M: BANDS_2021.map(() => n), F: BANDS_2021.map(() => n) });
    const go = (total, limit = 10) => scaleToTotals({ A: one(60), B: one(40) }, one(total), BANDS_2021, { limit, where: "t" });
    expect(go(105).scaled.A.M[0]).toBeCloseTo(63, 9);
    expect(go(105).largest).toBe(5);
    expect(() => go(111)).toThrow(/more than 10 apart/);
    expect(() => scaleToTotals({ A: one(0) }, one(3), BANDS_2021, { limit: 10, where: "t" })).toThrow(/no group has anyone/);
    expect(() => go(Number.NaN)).toThrow();
  });
});

describe("the finished base", () => {
  const codes = ["X1", "X2"], groups = ["A", "B"];
  const areas = () => Object.fromEntries(codes.map((c) => [c, toBaseShape({ A: { M: flat(3), F: flat(3) }, B: { M: flat(1), F: flat(1) } })]));
  const row = (v) => ({ M: flat(v), F: flat(v) });
  const opt = (over = {}) => ({ codes, groups, published: { X1: row(4), X2: row(4) }, bands: BANDS_2021, nation: row(8), nationLimit: 0, where: "base", ...over });

  it("passes when every sum holds", () => {
    expect(assertBase(areas(), opt())).toMatchObject({ areas: 2, bandCells: 76, ageCells: 364, nationCells: 38, largestNationGap: 0 });
  });

  it("refuses a group sum, a national sum, a missing area, a missing group and an unusable cell", () => {
    const wrong = areas();
    wrong.X2.B.F[40] += 0.02;
    expect(() => assertBase(wrong, opt())).toThrow(/X2 F age 40: the groups sum to 4.02/);
    expect(() => assertBase(areas(), opt({ nation: { M: flat(8), F: AGES.map((a) => (a === 90 ? 9 : 8)) } }))).toThrow(/Northern Ireland F band 19/);
    const { X1 } = areas();
    expect(() => assertBase({ X1 }, opt())).toThrow(/areas are X1, expected X1, X2/);
    const noGroup = areas();
    delete noGroup.X1.B;
    expect(() => assertBase(noGroup, opt())).toThrow(/X1 has groups A/);
    for (const bad of [Number.NaN, -1, undefined]) {
      const b = areas();
      b.X1.A.M[7] = bad;
      expect(() => assertBase(b, opt())).toThrow(/X1 A M age 7 is not a usable figure/);
    }
  });
});

describe("district projections", () => {
  const table = (value = () => 2) => {
    const LGD2014 = [...NI_DISTRICTS, NI_CODE], Age = AGES.map((a) => (a === 90 ? "90+" : String(a))), Sex = ["1", "2", "All"], Y = ["2022"];
    const cat = (codes, label = (c) => c) => ({ category: { index: codes, label: Object.fromEntries(codes.map((c) => [c, label(c)])) } });
    const vals = [];
    for (const c of LGD2014) for (const a of Age) for (const s of Sex) vals.push(value(c, a, s) * (c === NI_CODE ? 11 : 1) * (s === "All" ? 2 : 1));
    return readJsonStat({ id: ["TLIST(A1)", "LGD2014", "Age", "Sex"], size: [1, 12, 91, 3], value: vals, dimension: { "TLIST(A1)": cat(Y), LGD2014: cat(LGD2014), Age: cat(Age), Sex: cat(Sex, (c) => ({ 1: "Females", 2: "Males", All: "All persons" })[c]) } }, "PPMY01T06");
  };

  it("passes districts that add up and refuses a gap of one person", () => {
    const { districts, nation, years } = readDistrictProjections(table());
    expect(checkDistrictsSum(districts, nation, years)).toEqual({ cells: 182, largestGap: 0 });
    nation.F[2022][90] += 1;
    expect(() => checkDistrictsSum(districts, nation, years)).toThrow(/F age 90 mid-2022: the districts sum to 22, Northern Ireland is 23/);
    const { N09000001: _gone, ...ten } = districts;
    expect(() => checkDistrictsSum(ten, nation, years)).toThrow(/10 districts, expected 11/);
  });

  it("refuses sexes that do not add up to all persons", () => {
    expect(() => readDistrictProjections(table((c, a, s) => (c === "N09000003" && a === "5" && s === "1" ? 3 : 2)))).toThrow(/N09000003 mid-2022 age 5: males and females/);
  });
});

describe("groups", () => {
  it("places the printed 2021 categories where group-schemes.mjs rules", () => {
    const scheme = requireScheme("northern-ireland", withScheme(SCHEMES, SCHEME_INPUT_2021));
    const uk = Object.fromEntries(scheme.categories.map((c) => [c.label, c.uk]));
    expect(uk["Irish Traveller"]).toBe("white");
    expect(uk.Roma).toBe("white");
    expect(uk.Arab).toBe("other");
    expect(scheme.categories.filter((c) => /^White/.test(c.label))).toHaveLength(1);
  });

  it("puts each printed category in exactly one group and says why Roma is in Other", () => {
    const { groups } = groupsFile([2001, 2011, 2021]);
    expect(groups.map((g) => g.code)).toEqual([...GROUP_CODES]);
    for (const [year, n] of [[2001, 12], [2011, 12], [2021, 13]]) {
      const all = groups.flatMap((g) => g.from[year]);
      expect(all).toHaveLength(n);
      expect(new Set(all).size).toBe(n);
    }
    expect(new Set(groups.flatMap((g) => g.from[2021]))).toEqual(new Set(CATEGORIES_2021.map((c) => c.label)));
    for (const g of groups) for (const label of g.from[2021]) expect(CATEGORIES_2021.find((c) => c.label === label).group).toBe(g.code);
    const other = groups.find((g) => g.from[2021].includes("Roma"));
    expect(other).toMatchObject({ uk: "other" });
    expect(other.ukNote).toMatch(/Roma/);
  });
});

const manifest = loadManifest();
const held = Object.values(INPUT_IDS).every((id) => {
  const input = manifest.inputs.find((i) => i.id === id);
  return input && (existsSync(input.path) || existsSync(heldPath(manifest, input)));
});

describe.skipIf(!held)("against the held files", () => {
  const bytes = (key) => openInput(manifest, INPUT_IDS[key]);
  const { d, sources } = held ? readInputs(manifest) : {};
  const built = held ? buildFiles(d, sources) : {};
  const record = JSON.parse(readFileSync("docs/model/ni-base-record.json", "utf8"));

  it("re-reads pinned cells by file, sheet and cell", () => {
    const line = bytes("dt0035").bytes.toString("utf8").split(/\r?\n/);
    expect(line[1]).toBe("N09000001,Antrim and Newtownabbey,1,White,1,0-4 years,1,Female,3874");
    const ct = XLSX.read(bytes("ct0156").bytes).Sheets.N09000001;
    expect([ct.A10.v, ct.B10.v, ct.D10.v, ct.H10.v]).toEqual(["All usual residents", 138567, 135635, 808]);
    const dc = XLSX.read(unzipMember(bytes("dc2101").file, "DC2101NI (a)/NI/DC2101NI.xls")).Sheets.DC2101NI;
    expect([dc.B8.v, dc.E8.v, dc.G8.v, dc.D9.v]).toEqual([1810863, 1301, 6303, 120278]);
    const s = XLSX.read(unzipMember(bytes("s303").file, "s303_ni_level.xls")).Sheets.S303;
    expect([s.B6.v, s.D6.v, s.M6.v, s.C22.v]).toEqual([1685260, 1710, 4145, 814015]);
    expect(d.projections.get({ "TLIST(A1)": "2022", LGD2014: NI_CODE, Age: "90+", Sex: "All" })).toBe(d.projections.get({ "TLIST(A1)": "2022", LGD2014: NI_CODE, Age: "90+", Sex: "1" }) + d.projections.get({ "TLIST(A1)": "2022", LGD2014: NI_CODE, Age: "90+", Sex: "2" }));
  });

  it("reads those cells into the right place", () => {
    expect(d.dt0035.counts.N09000001.WHI.F[0]).toBe(3874);
    expect(d.ct0156.N09000001.P.total.byCode.IND).toBe(808);
    expect(d.dc2101.P.total.byCode).toMatchObject({ IRT: 1301, CHI: 6303 });
    expect(d.s303.M.total.byCode.WHI).toBe(814015);
  });

  it("meets every check the note states", () => {
    expect(built.b21.checks.dt0035AgainstC21002.largestGap).toBe(7);
    expect(built.b21.checks.dt0035AgainstC21005).toMatchObject({ cells: 143, equal: 38, largestGap: 6, limit: PERTURBATION_LIMIT });
    expect(built.b21.checks.finishedBase.largestNationGap).toBeCloseTo(5, 6);
    for (const k of ["ct0156AgainstQs103", "ct0156AgainstKs201", "ct0156DistrictsAgainstDc2101", "qs103DistrictsAgainstNation"]) {
      expect(built.b11.checks[k].equal, k).toBe(built.b11.checks[k].cells);
    }
    expect(built.control.checks.districtsSumToNation).toEqual({ cells: 26 * 2 * 91, largestGap: 0 });
    expect(built.control.againstOns[2047]).toMatchObject({ nisra2022Based: 1931941, ons2024Based: 1914584 });
  });

  it("writes the shape the input contract asks for, marked as fitted", () => {
    const { files } = built;
    for (const folder of ["forecast", "backtest"]) {
      const codes = files[`${folder}/groups.json`].groups.map((g) => g.code);
      for (const [name, doc] of Object.entries(files).filter(([n]) => n.startsWith(`${folder}/census_`))) {
        expect(doc.ethnicGroups, name).toEqual(codes);
        expect(doc.fitted).toBe(true);
        expect(doc.ageMethod).toMatch(/^FITTED\./);
        expect(doc.ages).toEqual([...AGES]);
        expect(Object.keys(doc.areas)).toEqual(name.includes("2001") ? [NI_CODE] : [...NI_DISTRICTS]);
        for (const area of Object.values(doc.areas)) for (const g of codes) for (const s of SEXES) {
          expect(Math.abs(sum(AGES.map((a) => area[g][s][a])) - area[g][s].total)).toBeLessThan(0.01);
        }
        for (const src of doc.sources) for (const f of ["id", "file", "sha256", "publisher", "title", "table", "edition"]) expect(src[f], `${name} ${f}`).toBeTruthy();
      }
    }
    const p = files["council_projections.json"];
    expect([p.years[0], p.years.at(-1), p.years.length]).toEqual([2022, 2047, 26]);
    for (const c of NI_DISTRICTS) for (const s of SEXES) for (const y of p.years) expect(p.areas[c][s][y]).toHaveLength(91);
    expect(files["backtest/census_2001.json"].councilTotals).toBeNull();
  });

  it("builds Northern Ireland as one area, equal to NISRA's own row", () => {
    const { files, national } = built;
    const people = (f) => { const a = files[f].areas[NI_CODE]; return sum(GROUP_CODES.map((g) => a[g].M.total + a[g].F.total)); };
    for (const y of [2001, 2011, 2021]) {
      expect(files[`national/census_${y}.json`].coverage).toBe("nation");
      expect(Object.keys(files[`national/census_${y}.json`].areas)).toEqual([NI_CODE]);
    }
    expect(people("national/census_2001.json")).toBeCloseTo(1685260, 3);
    expect(people("national/census_2011.json")).toBeCloseTo(1810863, 3);
    expect(people("national/census_2021.json")).toBeCloseTo(1903175, 3);
    const a = files["national/census_2021.json"].areas[NI_CODE];
    for (const [s, sex] of [["F", "1"], ["M", "2"]]) for (const age of [0, 40, 89]) {
      expect(sum(GROUP_CODES.map((g) => a[g][s][age]))).toBeCloseTo(d.ages2021ni.get({ NI: NI_CODE, AGE_SYOA: String(age), UR_SEX: sex }), 2);
    }
    expect(national[2011].checks.largestBandScaling).toBeLessThan(1e-6);
    expect(national[2021].checks.largestBandScaling).toBeCloseTo(5, 6);
    expect(national[2021].checks.largestShareChangePoints).toBeLessThan(0.001);
    expect(() => buildNational(built.b21.areas, { ...built.b21.nation, M: built.b21.nation.M.map((v, i) => (i === 40 ? v + 50 : v)) }, BANDS_2021, "t")).toThrow(/more than 10 apart/);
  });

  it("refuses a planted fault in the held data", () => {
    const ct = structuredClone(d.ct0156);
    ct.N09000003.M.counts.CHI[4] += 1;
    expect(() => buildFiles({ ...d, ct0156: ct }, sources)).toThrow(/CT0156NI districts against DC2101NI: M Chinese band 5/);
    const dt = structuredClone(d.dt0035);
    dt.counts.N09000003.CHI.M[4] += 20;
    expect(() => buildFiles({ ...d, dt0035: dt }, sources)).toThrow(/DT-0035 against C21005LGD: N09000003 Chinese/);
  });

  it("matches the committed record", () => {
    expect(record.sources).toEqual(JSON.parse(JSON.stringify(sources)));
    expect(record.checks.census2011).toEqual(JSON.parse(JSON.stringify(built.b11.checks)));
    expect(record.checks.census2021).toEqual(JSON.parse(JSON.stringify(built.b21.checks)));
  });
});
