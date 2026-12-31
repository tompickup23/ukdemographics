/**
 * Readers for the six Scottish census tables that were downloaded in a browser on 31
 * December 2026: UV201a and UV102a (2022), DC2101SC and DC1117SC (2011), S235 and S201
 * (2001). Each file is a SuperWEB2 export in the format "CSV String Value": some lines
 * about the table, a header, one figure on each row, then footnotes.
 *
 * Nothing is found by line number or column position. The table is the run of rows of the
 * commonest width; the header is the first of them (its last, empty cell is dropped); a
 * blank line ends the figures and what follows is footnotes. Columns are recognised by what
 * is in them: council, sex, age, ethnic group and count. Any other shape is reported and
 * nothing is read from it.
 *
 * Refused: a file whose title names another table; an unknown ethnic group, sex, age or
 * council label; two names for one council; a council missing; any missing or repeated
 * cell; no Male and Female figures; no total to check against; a total that differs from
 * its parts by more than `tolerance` (0 by default).
 *
 * TOTALS. "White: Total" and the like are totals of their section, checked and never used
 * as groups. Two checks are made. A step adds up one thing at a time (the sexes, the ages, the
 * groups, the groups of a section) with the others left as printed. The finest check adds
 * the smallest cells all the way up. In 2011 and 2001 both are exact. In 2022 NRS changes
 * cells and totals separately to protect people, so neither is, and the finest gap is the
 * larger because it adds up more changed cells. FOUND_GAPS holds the largest gaps
 * found in the two files held. They describe those files. NRS states no limit.
 *
 * Labels are matched exactly as printed in the files (spaces at the ends apart).
 */
import { parseCsvRows } from "../../lib/csv-parser.mjs";
import { SCHEMES, withScheme } from "./group-schemes.mjs";
import { councilMatcher, SCOTLAND_CODE, scottishCouncils } from "./scotland-councils.mjs";

export class LayoutNotRecognised extends Error {
  constructor(message, layout) {
    super(`${message}\nLayout found:\n${JSON.stringify(layout, null, 2)}`);
    this.name = "LayoutNotRecognised";
    this.layout = layout;
  }
}

// --- Ethnic group schemes ---------------------------------------------------------------

const ASIAN = "Asian, Asian Scottish or Asian British";
const AFRICAN = "African: African, African Scottish or African British";
const CARIBBEAN = "Caribbean or Black: Caribbean, Caribbean Scottish or Caribbean British";
const BLACK = "Caribbean or Black: Black, Black Scottish or Black British";

/** [code, label as the table prints it, group for Scotland's pages, UK group] */
const C2022 = [
  ["WSC", "White: White Scottish", "white_british", "white"],
  ["WOB", "White: Other White British", "white_british", "white"],
  ["WIR", "White: White Irish", "white_other", "white"],
  ["WGT", "White: Gypsy/ Traveller", "white_other", "white"],
  ["WPL", "White: White Polish", "white_other", "white"],
  ["WRO", "White: Roma", "white_other", "white"],
  ["WSH", "White: Showperson", "white_other", "white"],
  ["WOT", "White: Other White", "white_other", "white"],
  ["MIX", "Mixed or multiple ethnic group", "mixed", "mixed"],
  ["PAK", `${ASIAN}: Pakistani, Pakistani Scottish or Pakistani British`, "asian", "asian"],
  ["IND", `${ASIAN}: Indian, Indian Scottish or Indian British`, "asian", "asian"],
  ["BAN", `${ASIAN}: Bangladeshi, Bangladeshi Scottish or Bangladeshi British`, "asian", "asian"],
  ["CHI", `${ASIAN}: Chinese, Chinese Scottish or Chinese British`, "asian", "asian"],
  ["OAS", `${ASIAN}: Other Asian`, "asian", "asian"],
  ["AFR", AFRICAN, "black", "black"],
  ["OAF", "African: Other African", "black", "black"],
  ["CAR", CARIBBEAN, "black", "black"],
  ["BLK", BLACK, "black", "black"],
  ["OCB", "Caribbean or Black: Other Caribbean or Black", "black", "black"],
  ["ARB", "Other ethnic groups: Arab, Arab Scottish or Arab British", "other", "other"],
  ["OTH", "Other ethnic groups: Other ethnic group", "other", "other"],
];

const C2011 = [
  ["WSC", "White: Scottish", "white_british", "white"],
  ["WOB", "White: Other British", "white_british", "white"],
  ["WIR", "White: Irish", "white_other", "white"],
  ["WGT", "White: Gypsy/Traveller", "white_other", "white"],
  ["WPL", "White: Polish", "white_other", "white"],
  ["WOT", "White: Other White", "white_other", "white"],
  ["MIX", "Mixed or multiple ethnic groups", "mixed", "mixed"],
  ...C2022.slice(9),
];

const C2001 = [
  ["WSC", "White Scottish", "white_british", "white"],
  ["WOB", "Other white British", "white_british", "white"],
  ["WIR", "White Irish", "white_other", "white"],
  ["WOT", "Other White", "white_other", "white"],
  ["IND", "Indian", "asian", "asian"],
  ["PAK", "Pakistani", "asian", "asian"],
  ["BAN", "Bangladeshi", "asian", "asian"],
  ["OAS", "Other South Asian", "asian", "asian"],
  ["CHI", "Chinese", "asian", "asian"],
  ["CAR", "Caribbean", "black", "black"],
  ["AFR", "African", "black", "black"],
  ["BLK", "Black Scottish or other Black", "black", "black"],
  ["MIX", "Any Mixed Background", "mixed", "mixed"],
  ["OTH", "Other Ethnic Group", "other", "other"],
];

/** S201's five groups. "Other" runs across Mixed, Black and Other, so there is no scheme for it. */
const C2001_S201 = [["WHI", "White"], ["IND", "Indian"], ["PSA", "Pakistani and other South Asian"], ["CHI", "Chinese"], ["OTH", "Other"]];
/** S201's groups as sums of S235's, to be tested, not assumed (compareS201). */
export const S201_FROM_S235 = Object.freeze({ WHI: ["WSC", "WOB", "WIR", "WOT"], IND: ["IND"], PSA: ["PAK", "BAN", "OAS"], CHI: ["CHI"], OTH: ["CAR", "AFR", "BLK", "MIX", "OTH"] });

/** Printed section totals and what they total. */
const SECTIONS = (categories) => ({
  "White: Total": categories.filter((c) => c[3] === "white").map((c) => c[0]),
  [`${ASIAN}: Total`]: ["PAK", "IND", "BAN", "CHI", "OAS"],
  "African: Total": ["AFR", "OAF"],
  "Caribbean or Black: Total": ["CAR", "BLK", "OCB"],
  "Other ethnic groups: Total": ["ARB", "OTH"],
});

const NRS = "National Records of Scotland";
/** title: the words of the file's own title line after the table number. */
export const TABLES = Object.freeze({
  uv201a: { table: "UV201a", title: "Ethnic group (21) by sex by age (20)", publisher: NRS, edition: "Scotland's Census 2022", categories: C2022, sections: SECTIONS(C2022), scheme: true },
  uv102a: { table: "UV102a", title: "Age (single year) by sex", publisher: NRS, edition: "Scotland's Census 2022", categories: null },
  dc2101sc: { table: "DC2101SC", title: "Ethnic group by sex by age", publisher: NRS, edition: "Scotland's Census 2011", categories: C2011, sections: SECTIONS(C2011), scheme: true },
  dc1117sc: { table: "DC1117SC", title: "Age by sex", publisher: NRS, edition: "Scotland's Census 2011", categories: null },
  s235: { table: "S235", title: "Sex and age by ethnic group", publisher: NRS, edition: "Scotland's Census 2001", categories: C2001, scheme: true },
  s201: { table: "S201", title: "Sex and age by ethnic group", publisher: NRS, edition: "Scotland's Census 2001", categories: C2001_S201 },
});

/**
 * The largest gaps between totals and their parts in the two 2022 files held (sha256 in
 * data/model/INPUTS.json), in persons, measured on 31 December 2026. Not a limit NRS gives.
 */
export const FOUND_GAPS = Object.freeze({ uv201a: Object.freeze({ step: 22, finest: 83 }), uv102a: Object.freeze({ step: 39, finest: 48 }) });

/** Scotland's slot in group-schemes.mjs, filled for one census. */
export function scotlandSchemes(tableId) {
  const t = TABLES[tableId];
  if (!t?.scheme) throw new Error(`no ethnic group scheme for "${tableId}"`);
  return withScheme(SCHEMES, {
    nation: "scotland",
    source: { publisher: t.publisher, title: t.title, table: t.table, edition: t.edition },
    categories: t.categories.map(([code, label, broad, uk]) => ({ code, label, broad, uk })),
  });
}

// --- Labels -----------------------------------------------------------------------------

const squash = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const TOTAL_WORDS = new Set(["allpeople", "allpersons", "persons", "total", "all", "allages", "allethnicgroups", "allcouncilareas"]);
const isTotal = (v) => TOTAL_WORDS.has(squash(v));
const sexOf = (v) => (isTotal(v) ? "T" : ({ male: "M", males: "M", female: "F", females: "F" })[squash(v)] ?? null);

/** "0 - 4", "0 to 4", "Under 1", "7", "Aged 85 and over", "90+". */
export function parseAge(value) {
  if (isTotal(value)) return { total: true };
  const v = String(value).trim().toLowerCase().replace(/^aged?\s+/, "").replace(/\s*years?( old)?(?=$|\s+and\b)/, "").replace(/\u2013/g, "-");
  let m;
  if ((m = v.match(/^under\s+(\d+)$/))) return Number(m[1]) > 0 ? { lo: 0, hi: Number(m[1]) - 1, form: "range" } : null;
  if ((m = v.match(/^(\d+)\s*(?:-|to)\s*(\d+)$/))) return Number(m[2]) >= Number(m[1]) ? { lo: Number(m[1]), hi: Number(m[2]), form: "range" } : null;
  if ((m = v.match(/^(\d+)\s*(?:\+|and over|and above|or over)$/))) return { lo: Number(m[1]), hi: Infinity, form: "range" };
  if ((m = v.match(/^\d{1,3}$/))) return { lo: Number(v), hi: Number(v), form: "single" };
  return null;
}

/** Label as printed -> category code, "T" for everyone, or "=<label>" for a section total. */
function ethnicIndex({ categories, sections = {} }) {
  const out = new Map(categories.map(([code, label]) => [label, code]));
  if (out.size !== categories.length) throw new Error("a label names two categories");
  for (const label of Object.keys(sections)) out.set(label, `=${label}`);
  return (v) => (isTotal(v) ? "T" : out.get(v) ?? null);
}

// --- The file ---------------------------------------------------------------------------

/** Split a CSV into preamble, header, figures and footnotes, refusing figures of any other width. */
function split(text) {
  const rows = parseCsvRows(String(text).replace(/^\uFEFF/, "")).map((r) => {
    const cells = r.map((c) => c.trim());
    while (cells.length && cells.at(-1) === "") cells.pop();
    return cells;
  });
  const widths = new Map();
  for (const r of rows) if (r.length > 1) widths.set(r.length, (widths.get(r.length) ?? 0) + 1);
  const width = [...widths].sort((a, b) => b[1] - a[1])[0]?.[0];
  const start = rows.findIndex((r) => r.length === width);
  const layout = { rows: rows.length, width: width ?? 0, firstLines: rows.slice(0, 15) };
  if (start < 0) throw new LayoutNotRecognised("no table found in the file", layout);
  const body = [], notes = [];
  let ended = false;
  for (const r of rows.slice(start + 1)) {
    if (r.length < 2) ended = true;
    if (!ended && r.length === width) body.push(r);
    else if (!ended || r.length >= width) throw new LayoutNotRecognised("rows of more than one shape", layout);
    else if (r.length) notes.push(r.join(": "));
  }
  return { preamble: rows.slice(0, start).map((r) => r.join(": ")).filter(Boolean), header: rows[start], body, notes, layout };
}

const COUNT = /^(?:\d+|\d{1,3}(?:,\d{3})+|-)$/;

/** Say which column is which, from what is in it. */
function columns(header, body, readers, layout) {
  const described = header.map((name, i) => {
    const distinct = [...new Set(body.map((r) => r[i]))];
    return { name, i, distinct };
  });
  const report = { ...layout, columns: described.map((c) => ({ header: c.name, distinctValues: c.distinct.length, examples: c.distinct.slice(0, 8) })) };
  const share = (c, read) => {
    const values = c.distinct.filter((v) => !isTotal(v) && squash(v) !== "scotland");
    return values.length ? values.filter((v) => read(v) !== null).length / values.length : 0;
  };
  const taken = new Set();
  const found = {};
  for (const [dim, read] of Object.entries(readers)) {
    const hits = described.filter((c) => {
      if (taken.has(c.i) || share(c, read) < 0.5) return false;
      // A column of bare numbers is an age only if its header says so; otherwise it may be the counts.
      return dim !== "age" || /\bage/i.test(c.name) || c.distinct.some((v) => parseAge(v)?.form === "range");
    });
    if (hits.length === 0 || (hits.length > 1 && dim !== "council")) {
      throw new LayoutNotRecognised(`${hits.length ? "more than one column" : "no column"} holds the ${dim === "ethnic" ? "ethnic group" : dim}`, report);
    }
    found[dim] = hits.map((c) => c.i);
    hits.forEach((c) => taken.add(c.i));
  }
  const rest = described.filter((c) => !taken.has(c.i) && c.distinct.length > 1);
  if (rest.length !== 1 || !rest[0].distinct.every((v) => COUNT.test(v))) {
    throw new LayoutNotRecognised("expected exactly one column of counts beside the labels", report);
  }
  found.count = rest[0].i;
  found.constant = Object.fromEntries(described.filter((c) => !taken.has(c.i) && c.distinct.length === 1).map((c) => [c.name, c.distinct[0]]));
  return found;
}

/**
 * Read one downloaded table; tableId is a key of TABLES. Returns persons by council code,
 * sex ("F" or "M"), age band and ethnic group code ("all" for an age by sex table), with
 * the printed names, the bands, the checks made and the text around the table.
 * tolerance is a number for both checks, or { step, finest } (see the top of this file).
 */
export function readScotlandTable(tableId, text, { tolerance = 0, councils = scottishCouncils() } = {}) {
  const table = Object.hasOwn(TABLES, tableId) ? TABLES[tableId] : null;
  if (!table) throw new Error(`unknown table "${tableId}": expected one of ${Object.keys(TABLES).join(", ")}`);
  const allowed = typeof tolerance === "number" ? { step: tolerance, finest: tolerance } : tolerance;
  const matchCouncil = councilMatcher(councils);
  const councilOf = (v) => (squash(v) === "scotland" || v === SCOTLAND_CODE || isTotal(v) ? "T" : matchCouncil(v));
  const readers = {
    council: (v) => matchCouncil(v),
    sex: sexOf,
    ...(table.categories ? { ethnic: ethnicIndex(table) } : {}),
    age: parseAge,
  };
  const { preamble, header, body, notes, layout } = split(text);
  if (!body.length) throw new LayoutNotRecognised("a header and no figures", layout);
  const named = preamble.map((l) => l.match(/\bTable (\S+)/)?.[1]).filter(Boolean);
  if (named.length !== 1 || named[0] !== table.table) throw new Error(`the file says it is table ${named.join(", ") || "(nothing)"}, not ${table.table}`);
  const col = columns(header, body, readers, layout);

  const unknown = {};
  const miss = (dim, v) => (unknown[dim] ??= new Set()).add(v);
  const cells = new Map();
  const bands = new Map();
  const printed = new Map();
  const has = { council: false, sex: false, age: false, ethnic: false };
  for (const r of body) {
    const found = col.council.map((i) => councilOf(r[i]));
    const council = found[0];
    if (found.some((c) => c !== council)) throw new Error(`the council columns disagree on a row: ${col.council.map((i) => r[i]).join(" / ")}`);
    const sex = sexOf(r[col.sex[0]]);
    const age = parseAge(r[col.age[0]]);
    const ethnic = table.categories ? readers.ethnic(r[col.ethnic[0]]) : "all";
    if (!council) miss("council", r[col.council[0]]);
    if (!sex) miss("sex", r[col.sex[0]]);
    if (!age) miss("age", r[col.age[0]]);
    if (!ethnic) miss("ethnic group", r[col.ethnic[0]]);
    if (!council || !sex || !age || !ethnic) continue;
    if (council !== "T") {
      const name = r[col.council[0]];
      if ((printed.get(council) ?? name) !== name) throw new Error(`"${printed.get(council)}" and "${name}" are both ${councils.get(council)}`);
      printed.set(council, name);
    }
    const band = age.total ? "T" : `${age.lo}-${age.hi === Infinity ? "" : age.hi}`;
    if (!age.total) bands.set(band, { key: band, lo: age.lo, hi: age.hi, label: r[col.age[0]] });
    if (council === "T") has.council = true;
    if (sex === "T") has.sex = true;
    if (band === "T") has.age = true;
    if (ethnic === "T") has.ethnic = true;
    const raw = r[col.count];
    if (!COUNT.test(raw)) throw new Error(`"${raw}" is not a count (${r.join(", ")})`);
    const k = [council, sex, band, ethnic].join("|");
    if (cells.has(k)) throw new Error(`a second figure for ${r.filter((_, i) => i !== col.count).join(", ")}`);
    cells.set(k, raw === "-" ? 0 : Number(raw.replace(/,/g, "")));
  }
  if (Object.keys(unknown).length) {
    throw new Error(`unknown labels, so nothing was read: ${Object.entries(unknown).map(([d, s]) => `${d}: ${[...s].map((v) => `"${v}"`).join(", ")}`).join("; ")}`);
  }

  const ageBands = [...bands.values()].sort((a, b) => a.lo - b.lo);
  let next = 0;
  for (const b of ageBands) {
    if (b.lo !== next) throw new Error(`the age bands leave a gap or overlap at age ${next}: next band is "${b.label}"`);
    next = b.hi + 1;
  }
  if (next !== Infinity) throw new Error(`the age bands stop at ${next - 1}; the last must be open ended`);

  const parts = {
    council: [...councils.keys()].sort(),
    sex: ["F", "M"],
    age: ageBands.map((b) => b.key),
    ethnic: table.categories ? table.categories.map((c) => c[0]) : ["all"],
  };
  const missing = [];
  const out = new Map();
  for (const c of parts.council) {
    const rec = { F: {}, M: {} };
    for (const s of parts.sex) {
      for (const a of parts.age) {
        rec[s][a] = {};
        for (const e of parts.ethnic) {
          const v = cells.get([c, s, a, e].join("|"));
          if (v === undefined) missing.push(`${councils.get(c)} ${s} ${a} ${e}`);
          else rec[s][a][e] = v;
        }
      }
    }
    out.set(c, rec);
  }
  if (missing.length) {
    const absent = parts.council.filter((c) => !printed.has(c)).map((c) => councils.get(c));
    throw new Error(`${missing.length} figures are missing${absent.length ? `; councils absent: ${absent.join(", ")}` : ""}; first: ${missing.slice(0, 5).join("; ")}`);
  }

  // Every total printed is held against its parts: one step down, then all the way down.
  if (!Object.values(has).some(Boolean)) throw new Error("the file has no total of any kind, so nothing can be checked against it");
  const dims = ["council", "sex", "age", "ethnic"];
  const partsOf = (i, v) => (v === "T" ? parts[dims[i]] : i === 3 && v.startsWith("=") ? table.sections[v.slice(1)] : null);
  /** @type {Record<string, { checked: number, equal: number, largest: number, at: string | null }>} */
  const steps = {};
  const wrong = [], finest = newTally();
  let checked = 0;
  for (const [k, total] of cells) {
    const at = k.split("|");
    if (!at.some((v, i) => partsOf(i, v))) continue;
    checked++;
    at.forEach((v, i) => {
      const below = partsOf(i, v);
      if (!below) return;
      let sum = 0;
      for (const p of below) {
        const cell = cells.get(at.map((x, j) => (j === i ? p : x)).join("|"));
        if (cell === undefined) return; // that level is not printed, and the finest check covers it
        sum += cell;
      }
      const name = v === "T" ? dims[i] : "section";
      const gap = note((steps[name] ??= newTally()), total - sum, k);
      if (!(gap <= allowed.step)) wrong.push(`${k} says ${total}, its parts by ${name} add to ${sum}`);
    });
    const keys = at.reduce((prefixes, v, i) => prefixes.flatMap((p) => (partsOf(i, v) ?? [v]).map((x) => (i ? `${p}|${x}` : x))), [""]);
    const sum = keys.reduce((t, key) => t + cells.get(key), 0);
    const gap = note(finest, total - sum, k);
    if (!(gap <= allowed.finest)) wrong.push(`${k} says ${total}, its smallest cells add to ${sum}`);
  }
  const largestStep = Math.max(...Object.values(steps).map((t) => t.largest), 0);
  if (wrong.length) {
    throw new Error(`totals do not add up: ${wrong.length} differences over ${checked} totals (allowed ${allowed.step} by one step, ${allowed.finest} from the smallest cells; largest gap ${largestStep} by one step, ${finest.largest} from the smallest cells): ${wrong.slice(0, 5).join("; ")}`);
  }

  /** Everyone, by council, sex and band, as the table prints it (null for an age by sex table). */
  const everyone = table.categories && has.ethnic
    ? new Map(parts.council.map((c) => [c, Object.fromEntries(parts.sex.map((s) => [s, Object.fromEntries(parts.age.map((a) => [a, cells.get([c, s, a, "T"].join("|"))]))]))]))
    : null;

  return {
    table: table.table,
    councils: out,
    printedNames: printed,
    everyone,
    ageBands,
    singleYears: ageBands.slice(0, -1).every((b) => b.lo === b.hi),
    ethnicCodes: parts.ethnic,
    printedTotal: (council, sex, band, ethnic) => cells.get([council, sex, band, ethnic].join("|")),
    constant: col.constant,
    checks: { totalsChecked: checked, largestStep, largestFinest: finest.largest, steps, finest, tolerance: allowed, totalRowsFor: dims.filter((d) => has[d]) },
    preamble,
    notes,
  };
}

const newTally = () => ({ checked: 0, equal: 0, largest: 0, at: null });
/** Count a gap in a tally and return its size. */
function note(tally, difference, at) {
  const gap = Math.abs(difference);
  tally.checked++;
  if (gap === 0) tally.equal++;
  if (gap > tally.largest) Object.assign(tally, { largest: gap, at });
  return gap;
}

/** Every cell of S201 against the sum of S235's groups, for every council, sex and shared age band. */
export function compareS201(s201, s235) {
  const same = JSON.stringify(s201.ageBands.map((b) => b.key)) === JSON.stringify(s235.ageBands.map((b) => b.key));
  if (!same) throw new Error("S201 and S235 have different age bands");
  const tally = newTally();
  for (const [c, rec] of s201.councils) for (const s of ["F", "M"]) for (const { key } of s201.ageBands) {
    for (const [g, from] of Object.entries(S201_FROM_S235)) {
      note(tally, rec[s][key][g] - from.reduce((t, e) => t + s235.councils.get(c)[s][key][e], 0), [c, s, key, g].join("|"));
    }
  }
  return tally;
}
