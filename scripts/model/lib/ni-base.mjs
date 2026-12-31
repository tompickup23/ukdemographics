/**
 * Northern Ireland's census tables read into one shape, and fitted to single years of age.
 *
 * NISRA publishes ethnic group by age by sex for the 11 districts in age bands: nineteen in
 * 2021 (DT-0035) and sixteen of uneven width in 2011 (CT0156NI). No table by single year of
 * age and ethnic group was found, so every single year figure made here is FITTED, not
 * counted. The method is the one the repo uses for authorities ONS suppresses (iterative
 * proportional fitting, ipfCell in lib/rm032-fallback.mjs): the bands of each group and the
 * single years of everyone are met together.
 *
 * WHERE THE SHAPE INSIDE A BAND COMES FROM
 * White is started from the district's own single years for everyone, because White is
 * nearly everyone. Every other group is started from a straight line through its own bands
 * for Northern Ireland as a whole, never from a district, where most cells are tiny. From
 * age 75 every group is started from everyone's shape, because the top bands are too wide
 * or too thin to draw a line through.
 *
 * GROUPS
 * The fit runs on the categories as printed (13 in 2021, 12 in 2011 and 2001) and is then
 * added up to the ten groups that can be formed in every year. White is one group: Northern
 * Ireland prints no White British, White Irish or Other White.
 */
import { ipfCell } from "./rm032-fallback.mjs";

export const NI_CODE = "N92000002";
export const NI_DISTRICTS = Object.freeze(Array.from({ length: 11 }, (_, i) => `N090000${String(i + 1).padStart(2, "0")}`));
export const SEXES = Object.freeze(["M", "F"]);
export const AGES = Object.freeze(Array.from({ length: 91 }, (_, i) => i));

/** From this age every group starts from everyone's shape. */
export const EVERYONE_FROM = 75;

const band = (from, to) => Object.freeze({ from, to });
const fiveYear = Array.from({ length: 18 }, (_, i) => band(i * 5, i * 5 + 4));

/** The bands of each table. 90 means 90 and over. */
export const BANDS_2021 = Object.freeze([...fiveYear, band(90, 90)]);
export const BANDS_2011 = Object.freeze([[0, 4], [5, 7], [8, 9], [10, 11], [12, 15], [16, 17], [18, 19], [20, 24], [25, 29], [30, 34], [35, 39], [40, 44], [45, 54], [55, 64], [65, 74], [75, 90]].map(([a, b]) => band(a, b)));
export const BANDS_2001 = Object.freeze([[0, 4], [5, 9], [10, 14], [15, 15], [16, 17], [18, 19], [20, 24], [25, 34], [35, 44], [45, 59], [60, 64], [65, 74], [75, 84], [85, 90]].map(([a, b]) => band(a, b)));

/**
 * The categories as each census table prints them, with the ten-group code each goes to.
 * `uk` follows lib/group-schemes.mjs, which counts "Gypsy or Irish Traveller" and "Roma" in
 * White and "Arab" in Other for England and Wales.
 */
export const CATEGORIES_2021 = Object.freeze([
  { code: "WHI", label: "White", group: "WHI", uk: "white" },
  { code: "IRT", label: "Irish Traveller", group: "IRT", uk: "white" },
  { code: "ROM", label: "Roma", group: "OTN", uk: "white" },
  { code: "IND", label: "Indian", group: "IND", uk: "asian" },
  { code: "CHI", label: "Chinese", group: "CHI", uk: "asian" },
  { code: "FIL", label: "Filipino", group: "OAN", uk: "asian" },
  { code: "PAK", label: "Pakistani", group: "PAK", uk: "asian" },
  { code: "ARB", label: "Arab", group: "OTN", uk: "other" },
  { code: "OAS", label: "Other Asian", group: "OAN", uk: "asian" },
  { code: "BAF", label: "Black African", group: "BAF", uk: "black" },
  { code: "BLO", label: "Black Other", group: "OBN", uk: "black" },
  { code: "MIX", label: "Mixed", group: "MIX", uk: "mixed" },
  { code: "OTH", label: "Other ethnicities", group: "OTN", uk: "other" },
]);

export const CATEGORIES_2011 = Object.freeze([
  { code: "WHI", label: "White", group: "WHI" },
  { code: "IRT", label: "Irish Traveller", group: "IRT" },
  { code: "CHI", label: "Chinese", group: "CHI" },
  { code: "IND", label: "Indian", group: "IND" },
  { code: "PAK", label: "Pakistani", group: "PAK" },
  { code: "BAN", label: "Bangladeshi", group: "OAN" },
  { code: "OAS", label: "Other Asian", group: "OAN" },
  { code: "BCA", label: "Black Caribbean", group: "OBN" },
  { code: "BAF", label: "Black African", group: "BAF" },
  { code: "BLO", label: "Other Black", group: "OBN" },
  { code: "MIX", label: "Mixed", group: "MIX" },
  { code: "OTH", label: "Other", group: "OTN" },
]);

/** The ten groups that exist in 2001, 2011 and 2021, with what each is made of. */
export const TEN_GROUPS = Object.freeze([
  { code: "WHI", label: "White", uk: "white", made: "White in every year" },
  { code: "IRT", label: "Irish Traveller", uk: "white", made: "Irish Traveller in every year" },
  { code: "IND", label: "Indian", uk: "asian", made: "Indian in every year" },
  { code: "CHI", label: "Chinese", uk: "asian", made: "Chinese in every year" },
  { code: "PAK", label: "Pakistani", uk: "asian", made: "Pakistani in every year" },
  { code: "OAN", label: "Other Asian, Bangladeshi and Filipino", uk: "asian", made: "2001 and 2011: Bangladeshi and Other Asian. 2021: Filipino and Other Asian" },
  { code: "BAF", label: "Black African", uk: "black", made: "Black African in every year" },
  { code: "OBN", label: "Other Black and Black Caribbean", uk: "black", made: "2001 and 2011: Black Caribbean and Other Black. 2021: Black Other" },
  { code: "MIX", label: "Mixed", uk: "mixed", made: "Mixed in every year" },
  { code: "OTN", label: "Other, Arab and Roma", uk: "other", made: "2001 and 2011: the Other category. 2021: Other ethnicities, Arab and Roma" },
]);
/** The printed categories of each census behind each group, word for word, under the heading they sit in where a label is used twice. */
const PRINTED = {
  WHI: { 2001: ["White"], 2011: ["White"], 2021: ["White"] },
  IRT: { 2001: ["Irish Traveller"], 2011: ["Irish Traveller"], 2021: ["Irish Traveller"] },
  IND: { 2001: ["Indian"], 2011: ["Indian"], 2021: ["Indian"] },
  CHI: { 2001: ["Chinese"], 2011: ["Chinese"], 2021: ["Chinese"] },
  PAK: { 2001: ["Pakistani"], 2011: ["Pakistani"], 2021: ["Pakistani"] },
  OAN: { 2001: ["Bangladeshi", "Other Asian"], 2011: ["Bangladeshi", "Other Asian"], 2021: ["Filipino", "Other Asian"] },
  BAF: { 2001: ["Black African"], 2011: ["Black: African"], 2021: ["Black African"] },
  OBN: { 2001: ["Black Caribbean", "Other Black"], 2011: ["Black: Caribbean", "Black: Other"], 2021: ["Black Other"] },
  MIX: { 2001: ["Mixed"], 2011: ["Mixed"], 2021: ["Mixed"] },
  OTN: { 2001: ["Other ethnic group"], 2011: ["Other"], 2021: ["Roma", "Arab", "Other ethnicities"] },
};
const OTHER_NOTE =
  "Holds Roma, which counts towards White for the UK: NISRA had no Roma category in 2001 or 2011, so Roma cannot be followed from one census to the next and stays in Other here.";

/** groups.json for a folder: the ten groups with the categories of the years given. */
export function groupsFile(years) {
  return {
    nation: "northern-ireland",
    source: { ...SCHEME_INPUT_2021.source },
    groups: TEN_GROUPS.map(({ code, label, uk }) => ({
      code, label, broad: uk, uk,
      from: Object.fromEntries(years.map((y) => [y, PRINTED[code][y]])),
      ...(code === "OTN" ? { ukNote: OTHER_NOTE } : {}),
    })),
  };
}

export const GROUP_CODES = Object.freeze(TEN_GROUPS.map((g) => g.code));

/** For withScheme() in lib/group-schemes.mjs: the 13 categories of the 2021 table. */
export const SCHEME_INPUT_2021 = Object.freeze({
  nation: "northern-ireland",
  source: {
    publisher: "Northern Ireland Statistics and Research Agency",
    title: "Ethnic Group by Age (19 Categories) by Sex",
    table: "DT-0035",
    edition: "Census 2021",
  },
  categories: CATEGORIES_2021.map(({ code, label, uk }) => ({ code, label, broad: uk, uk })),
});

const sum = (a) => a.reduce((x, y) => x + y, 0);
const inBand = (row, b) => sum(row.slice(b.from, b.to + 1));
export const bandTotals = (row, bands) => bands.map((b) => inBand(row, b));

/** Read JSON-stat 2.0 into get({ dimension: code }) and codes(dimension); a blank cell throws. */
export function readJsonStat(doc, where) {
  if (!Array.isArray(doc.id) || !doc.dimension || !doc.value) throw new Error(`${where}: not a JSON-stat 2.0 dataset`);
  const codes = {};
  for (const id of doc.id) {
    const index = doc.dimension[id].category.index;
    codes[id] = Array.isArray(index) ? index : Object.keys(index).sort((a, b) => index[a] - index[b]);
  }
  doc.id.forEach((id, i) => {
    if (codes[id].length !== doc.size[i]) throw new Error(`${where}: dimension ${id} has ${codes[id].length} categories, expected ${doc.size[i]}`);
  });
  const position = Object.fromEntries(doc.id.map((id) => [id, new Map(codes[id].map((c, i) => [c, i]))]));
  return {
    codes: (id) => codes[id],
    label: (id, code) => doc.dimension[id].category.label[code],
    updated: doc.updated,
    get(at) {
      let offset = 0;
      doc.id.forEach((id, i) => {
        // A dimension with one category (the statistic, a single year) need not be named.
        const code = at[id] ?? (codes[id].length === 1 ? codes[id][0] : undefined);
        const p = position[id].get(code);
        if (p === undefined) throw new Error(`${where}: no category "${code}" in ${id}`);
        offset = offset * doc.size[i] + p;
      });
      const v = doc.value[offset];
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${where}: no usable count at ${JSON.stringify(at)}`);
      return v;
    },
  };
}

function csvLine(line) {
  const out = [];
  let cell = "", quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { out.push(cell); cell = ""; } else cell += ch;
  }
  out.push(cell);
  return out;
}

const count = (raw, where) => {
  // S303 prints "-" for nought.
  const n = raw === "-" ? 0 : typeof raw === "number" ? raw : /^\d+$/.test(String(raw ?? "").trim()) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 0) throw new Error(`${where}: "${raw}" is not a count`);
  return n;
};

/** DT-0035: district -> category -> sex -> 19 bands. Every one of the 5,434 cells must be there once. */
export function readDt0035(text) {
  const where = "DT-0035";
  const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map(csvLine);
  const header = rows.shift();
  const expected = ["Local Government District 2014 Code", "Local Government District 2014 Label", "Ethnic Group Code", "Ethnic Group Label", "Age - 19 Categories Code", "Age - 19 Categories Label", "Sex Code", "Sex Label", "Count"];
  if (JSON.stringify(header) !== JSON.stringify(expected)) throw new Error(`${where}: unexpected header ${header.join(" | ")}`);
  const out = {}, names = {};
  const seen = new Set();
  for (const r of rows) {
    const [district, name, , ethLabel, , ageLabel, , sexLabel, n] = r;
    if (!NI_DISTRICTS.includes(district)) throw new Error(`${where}: unexpected district ${district}`);
    const cat = CATEGORIES_2021.find((c) => c.label === ethLabel);
    if (!cat) throw new Error(`${where}: unexpected category "${ethLabel}"`);
    const bi = BANDS_2021.findIndex((b) => ageLabel === (b.from === 90 ? "90+ years" : `${b.from}-${b.to} years`));
    if (bi < 0) throw new Error(`${where}: unexpected age band "${ageLabel}"`);
    const sex = { Male: "M", Female: "F" }[sexLabel];
    if (!sex) throw new Error(`${where}: unexpected sex "${sexLabel}"`);
    const key = `${district}|${cat.code}|${sex}|${bi}`;
    if (seen.has(key)) throw new Error(`${where}: ${key} is there twice`);
    seen.add(key);
    names[district] = name;
    out[district] ??= Object.fromEntries(CATEGORIES_2021.map((c) => [c.code, { M: [], F: [] }]));
    out[district][cat.code][sex][bi] = count(n, `${where} ${key}`);
  }
  const cells = NI_DISTRICTS.length * CATEGORIES_2021.length * BANDS_2021.length * 2;
  if (seen.size !== cells) throw new Error(`${where}: ${seen.size} cells, expected ${cells}`);
  return { counts: out, names };
}

/**
 * One sheet of CT0156NI, DC2101NI or S303, as rows of cells.
 *
 * columns is the list of codes in column order from the second column; one that starts with
 * "=" is a published subtotal, checked and then left out. Returns { all, counts } by sex and band, plus the printed totals. The labels in
 * the first column are checked against the bands, block by block.
 */
export function readEthnicSheet(rows, { columns, subtotals, bands, bandLabels, blocks, where }) {
  const label = (r) => String(r?.[0] ?? "").trim().replace(/^Aged /, "");
  const out = {};
  const start = rows.findIndex((r) => label(r) === blocks[0].label && typeof r[1] === "number");
  if (start < 0) throw new Error(`${where}: no "${blocks[0].label}" row`);
  let at = start;
  for (const block of blocks) {
    while (at < rows.length && label(rows[at]) === "") at += 1;
    if (label(rows[at]) !== block.label) throw new Error(`${where}: expected the "${block.label}" block at row ${at + 1}, found "${label(rows[at])}"`);
    const read = (r, i) => {
      const cells = columns.map((c, k) => count(r[k + 1], `${where} row ${i + 1} column ${k + 2}`));
      for (const [name, parts] of Object.entries(subtotals ?? {})) {
        const printed = cells[columns.indexOf(name)];
        const got = sum(parts.map((c) => cells[columns.indexOf(c)]));
        if (got !== printed) throw new Error(`${where} row ${i + 1}: ${parts.join(" + ")} is ${got}, the printed subtotal is ${printed}`);
      }
      return { all: cells[0], byCode: Object.fromEntries(columns.map((c, k) => [c, cells[k]]).filter(([c]) => c !== "ALL" && !c.startsWith("="))) };
    };
    const total = read(rows[at], at);
    const byBand = bands.map((b, i) => {
      const r = rows[at + 1 + i];
      if (label(r) !== bandLabels[i]) throw new Error(`${where}: row ${at + 2 + i} is "${label(r)}", expected "${bandLabels[i]}"`);
      return read(r, at + 1 + i);
    });
    out[block.key] = { total, all: byBand.map((b) => b.all), counts: Object.fromEntries(Object.keys(total.byCode).map((c) => [c, byBand.map((b) => b.byCode[c])])) };
    at += 1 + bands.length;
  }
  return out;
}

const labels = (bands, top) => bands.map((b) => (b.to === 90 ? top : b.from === b.to ? String(b.from) : `${b.from} to ${b.to}`));
export const LAYOUT_2011 = {
  // CT0156NI and DC2101NI print the same columns.
  columns: ["ALL", "=W", "WHI", "IRT", "=A", "CHI", "IND", "PAK", "BAN", "OAS", "=B", "BCA", "BAF", "BLO", "MIX", "OTH"],
  subtotals: { "=W": ["WHI", "IRT"], "=A": ["CHI", "IND", "PAK", "BAN", "OAS"], "=B": ["BCA", "BAF", "BLO"], ALL: ["=W", "=A", "=B", "MIX", "OTH"] },
  topHeadings: ["All usual residents", "White", "Asian", "Black", "Mixed", "Other"],
  headings: [null, "Total", "White", "Irish Traveller", "Total", "Chinese", "Indian", "Pakistani", "Bangladeshi", "Other Asian", "Total", "Caribbean", "African", "Other", null, null],
  bands: BANDS_2011,
  bandLabels: labels(BANDS_2011, "75 and over"),
  blocks: [{ key: "P", label: "All usual residents" }, { key: "M", label: "Males" }, { key: "F", label: "Females" }],
};
export const LAYOUT_2001 = {
  columns: ["ALL", "WHI", "IRT", "MIX", "IND", "PAK", "BAN", "OAS", "BCA", "BAF", "BLO", "CHI", "OTH"],
  headings: ["All persons", "White", "Irish Traveller", "Mixed", "Indian", "Pakistani", "Bangladeshi", "Other Asian", "Black Caribbean", "Black African", "Other Black", "Chinese", "Other ethnic group"],
  bands: BANDS_2001,
  bandLabels: labels(BANDS_2001, "85 and over"),
  blocks: [{ key: "P", label: "All persons" }, { key: "M", label: "Males" }, { key: "F", label: "Females" }],
};

/**
 * Stop unless the printed column headings are the ones expected. The 2011 tables have two
 * heading rows, the upper one of merged cells, which readers place differently; so the
 * upper row is checked for its order and the lower one column by column.
 */
export function checkHeadings(rows, layout, where) {
  const text = (v) => String(v ?? "").trim();
  const everyone = layout.topHeadings?.[0] ?? layout.headings[0];
  const at = rows.findIndex((r) => text(r?.[1]) === everyone);
  if (at < 0) throw new Error(`${where}: no heading row`);
  if (layout.topHeadings) {
    const got = rows[at].map(text).filter(Boolean);
    if (JSON.stringify(got) !== JSON.stringify(layout.topHeadings)) throw new Error(`${where}: the upper headings are ${got.join(", ")}`);
  }
  const row = rows[at + (layout.topHeadings ? 1 : 0)];
  layout.headings.forEach((want, k) => {
    if (want !== null && text(row?.[k + 1]) !== want) throw new Error(`${where}: column ${k + 2} is headed "${text(row?.[k + 1])}", expected "${want}"`);
  });
}

/** Stop unless a sheet's own parts add up: sexes to persons, categories to everyone, bands to totals. */
export function checkSheetAddsUp(sheet, where, allowance = 0) {
  let largest = 0;
  const check = (a, b, what) => {
    const gap = Math.abs(a - b);
    if (!(gap <= allowance)) throw new Error(`${where}: ${what} is ${a}, the table prints ${b}`);
    largest = Math.max(largest, gap);
  };
  for (const [key, s] of Object.entries(sheet)) {
    const codes = Object.keys(s.counts);
    s.all.forEach((v, i) => check(sum(codes.map((c) => s.counts[c][i])), v, `${key} band ${i + 1}, the sum of the groups,`));
    check(sum(s.all), s.total.all, `${key}, the sum of the ages,`);
    for (const c of codes) check(sum(s.counts[c]), s.total.byCode[c], `${key} ${c}, the sum of the ages,`);
  }
  sheet.P.all.forEach((v, i) => check(sheet.M.all[i] + sheet.F.all[i], v, `band ${i + 1}, males and females,`));
  return largest;
}

/**
 * A straight line through a group's own bands, as a shape by single year.
 *
 * Inside each band the yearly figure slopes by the smaller of the two slopes to the
 * neighbouring bands, and is flat where the band is a peak, a trough or the youngest. The
 * line never falls below nought and keeps the band's total. From EVERYONE_FROM the shape is
 * everyone's, scaled to the group's own total there.
 */
export function shapeThroughBands(bandCounts, bands, everyone) {
  const d = bands.map((b, i) => ({ density: bandCounts[i] / (b.to - b.from + 1), centre: (b.from + b.to) / 2 }));
  const out = new Array(91).fill(0);
  bands.forEach((b, i) => {
    if (b.to >= EVERYONE_FROM) return;
    let slope = 0;
    if (i > 0 && i < bands.length - 1 && bands[i + 1].to < EVERYONE_FROM) {
      const left = (d[i].density - d[i - 1].density) / (d[i].centre - d[i - 1].centre);
      const right = (d[i + 1].density - d[i].density) / (d[i + 1].centre - d[i].centre);
      if (left * right > 0) slope = Math.sign(left) * Math.min(Math.abs(left), Math.abs(right));
    }
    for (let a = b.from; a <= b.to; a++) out[a] = d[i].density + slope * (a - d[i].centre);
  });
  const old = everyone.slice(EVERYONE_FROM);
  const total = sum(bands.map((b, i) => (b.from >= EVERYONE_FROM ? bandCounts[i] : 0)));
  const all = sum(old);
  for (let a = EVERYONE_FROM; a <= 90; a++) out[a] = all > 0 ? (total * everyone[a]) / all : 0;
  return out;
}

/**
 * Scale each band's categories to the published total for everyone in that sex and band.
 * Returns the scaled counts and the largest number of persons any band moved by.
 */
export function scaleToTotals(counts, totals, bands, { limit, where }) {
  const codes = Object.keys(counts);
  const scaled = Object.fromEntries(codes.map((c) => [c, { M: [], F: [] }]));
  let largest = 0;
  for (const sex of SEXES) {
    bands.forEach((b, i) => {
      const have = sum(codes.map((c) => counts[c][sex][i]));
      const want = totals[sex][i];
      const gap = Math.abs(have - want);
      if (!(gap <= limit)) throw new Error(`${where}: ${sex} aged ${b.from} to ${b.to}: the groups sum to ${have}, the published total is ${want}, more than ${limit} apart`);
      if (have === 0 && want > 0) throw new Error(`${where}: ${sex} aged ${b.from} to ${b.to}: no group has anyone, the published total is ${want}`);
      largest = Math.max(largest, gap);
      for (const c of codes) scaled[c][sex][i] = have > 0 ? (counts[c][sex][i] * want) / have : 0;
    });
  }
  return { scaled, largest };
}

/** Split everyone's single years between the sexes, where a table gives both sexes together. */
export function fitSexByAge(persons, sexBands, shape, bands) {
  const fit = ipfCell(
    Object.fromEntries(SEXES.map((s) => [s, { P: shape[s] }])),
    Object.fromEntries(SEXES.map((s) => [s, { P: sexBands[s] }])),
    { P: persons }, SEXES, ["P"], 100, bands,
  );
  return { M: fit.cells.M.P, F: fit.cells.F.P, largestAgeGap: fit.maxAgeGap };
}

/** Fit one area: category bands and everyone's single years, both met. */
export function fitArea({ counts, ages, nationShapes, bands }) {
  const codes = Object.keys(counts);
  const seed = Object.fromEntries(codes.map((c) => [c, Object.fromEntries(SEXES.map((s) => [s, c === "WHI" ? ages[s] : nationShapes[c][s]]))]));
  const { cells, maxAgeGap } = ipfCell(seed, counts, ages, codes, SEXES, 100, bands);
  return { cells, largestAgeGap: maxAgeGap };
}

/** Add categories up to the ten groups. */
export function toTenGroups(cells, categories) {
  const out = Object.fromEntries(GROUP_CODES.map((g) => [g, Object.fromEntries(SEXES.map((s) => [s, new Array(91).fill(0)]))]));
  for (const c of categories) for (const s of SEXES) cells[c.code][s].forEach((v, a) => { out[c.group][s][a] += v; });
  return out;
}

/** The shape of a census file: group -> sex -> { age: persons, total }. Not rounded (the input contract). */
export function toBaseShape(cells) {
  return Object.fromEntries(Object.entries(cells).map(([g, bySex]) => [g, Object.fromEntries(SEXES.map((s) => [s, { ...Object.fromEntries(bySex[s].map((v, a) => [a, v])), total: sum(bySex[s]) }]))]));
}

/** Persons allowed for where the fit stopped. */
export const FIT_TOLERANCE = 0.01;

/**
 * Stop unless a finished base agrees with the published figures, as written:
 *   every area is there and nothing else;
 *   the groups of every area sum to the published total by sex and band;
 *   and to everyone's single years by sex;
 *   and the areas sum to Northern Ireland's own row by sex and band, within nationLimit.
 *
 * published: { [code]: { M: number[91], F: number[91] } } and nation the same for one row.
 */
export function assertBase(areas, { codes, groups, published, bands, nation, nationLimit, where }) {
  const have = Object.keys(areas).sort();
  if (JSON.stringify(have) !== JSON.stringify([...codes].sort())) throw new Error(`${where}: areas are ${have.join(", ")}, expected ${codes.join(", ")}`);
  const result = { areas: have.length, bandCells: 0, largestBandGap: 0, ageCells: 0, largestAgeGap: 0, nationCells: 0, largestNationGap: 0 };
  const nationSum = { M: new Array(91).fill(0), F: new Array(91).fill(0) };
  for (const code of codes) {
    if (JSON.stringify(Object.keys(areas[code])) !== JSON.stringify(groups)) throw new Error(`${where}: ${code} has groups ${Object.keys(areas[code]).join(", ")}`);
    for (const s of SEXES) {
      const row = AGES.map((a) => sum(groups.map((g) => {
        const v = areas[code][g]?.[s]?.[a];
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error(`${where}: ${code} ${g} ${s} age ${a} is not a usable figure`);
        return v;
      })));
      row.forEach((v, a) => {
        const gap = Math.abs(v - published[code][s][a]);
        if (!(gap <= FIT_TOLERANCE)) throw new Error(`${where}: ${code} ${s} age ${a}: the groups sum to ${v}, the published figure is ${published[code][s][a]}`);
        result.ageCells += 1;
        result.largestAgeGap = Math.max(result.largestAgeGap, gap);
        nationSum[s][a] += v;
      });
      bandTotals(row, bands).forEach((v, i) => {
        const want = inBand(published[code][s], bands[i]);
        const gap = Math.abs(v - want);
        if (!(gap <= FIT_TOLERANCE)) throw new Error(`${where}: ${code} ${s} band ${i + 1}: the groups sum to ${v}, the published total is ${want}`);
        result.bandCells += 1;
        result.largestBandGap = Math.max(result.largestBandGap, gap);
      });
    }
  }
  if (nation) {
    for (const s of SEXES) {
      bandTotals(nationSum[s], bands).forEach((v, i) => {
        const want = inBand(nation[s], bands[i]);
        const gap = Math.abs(v - want);
        if (!(gap <= nationLimit + FIT_TOLERANCE * codes.length)) throw new Error(`${where}: Northern Ireland ${s} band ${i + 1}: the areas sum to ${v}, the published figure is ${want}`);
        result.nationCells += 1;
        result.largestNationGap = Math.max(result.largestNationGap, gap);
      });
    }
  }
  return result;
}

/** Read PPMY01T06 into the shape of a control-totals file; stops where it does not add up. */
export function readDistrictProjections(table) {
  const years = table.codes("TLIST(A1)").map(Number);
  const ageCodes = table.codes("Age");
  if (ageCodes.length !== 91 || ageCodes.some((c, i) => c !== (i === 90 ? "90+" : String(i)))) throw new Error("PPMY01T06: ages are not 0 to 89 and 90 and over");
  const codes = table.codes("LGD2014");
  if (JSON.stringify([...codes].sort()) !== JSON.stringify([...NI_DISTRICTS, NI_CODE].sort())) throw new Error(`PPMY01T06: unexpected areas ${codes.join(", ")}`);
  const read = (code, sex, y) => ageCodes.map((Age) => table.get({ "TLIST(A1)": String(y), LGD2014: code, Age, Sex: sex }));
  const areas = {};
  for (const code of [...NI_DISTRICTS, NI_CODE]) {
    areas[code] = { name: table.label("LGD2014", code), country: "Northern Ireland", M: {}, F: {} };
    for (const y of years) {
      areas[code].M[y] = read(code, "2", y);
      areas[code].F[y] = read(code, "1", y);
      read(code, "All", y).forEach((v, a) => {
        if (v !== areas[code].M[y][a] + areas[code].F[y][a]) throw new Error(`PPMY01T06: ${code} mid-${y} age ${a}: males and females do not add up to all persons`);
      });
    }
  }
  if (table.label("Sex", "1") !== "Females" || table.label("Sex", "2") !== "Males") throw new Error("PPMY01T06: the sex codes are not 1 females and 2 males");
  const { [NI_CODE]: nation, ...districts } = areas;
  return { years, districts, nation };
}

/** Stop unless the districts sum to Northern Ireland in every sex, year and age. Nought is allowed. */
export function checkDistrictsSum(districts, nation, years) {
  let cells = 0;
  const codes = Object.keys(districts);
  if (codes.length !== NI_DISTRICTS.length) throw new Error(`control totals: ${codes.length} districts, expected ${NI_DISTRICTS.length}`);
  for (const y of years) for (const s of SEXES) for (const a of AGES) {
    const got = sum(codes.map((c) => districts[c][s][y][a]));
    if (got !== nation[s][y][a]) throw new Error(`control totals: ${s} age ${a} mid-${y}: the districts sum to ${got}, Northern Ireland is ${nation[s][y][a]}`);
    cells += 1;
  }
  return { cells, largestGap: 0 };
}
