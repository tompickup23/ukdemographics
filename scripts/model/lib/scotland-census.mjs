/**
 * Readers for the Scottish census tables that a person downloads in a browser: UV201a
 * (2022), DC2101SC (2011), S201 (2001) and an age by sex table.
 *
 * None of those files had been seen when this was written (31 December 2026), so no
 * layout is assumed. One shape is understood: a CSV with one figure on each row (a "long"
 * table), whose columns are recognised by what is in them, never by position or header
 * guesswork: council, sex, age, ethnic group and count. Any other shape is reported and
 * nothing is read from it. Lines of title text above the header and single cell notes
 * below the figures are kept apart and returned.
 *
 * Refused: an unknown ethnic group, sex, age or council label; a council missing; any
 * missing or repeated cell; no Male and Female figures; no total to check against; a
 * total that differs from the sum of its parts by more than `tolerance` (0 by default;
 * the 2022 census perturbs cells, so a 2022 file may need a tolerance, chosen after
 * reading the gaps this reports). "-" is read as zero, as NRS tables print it.
 *
 * The 2022 labels are those on NRS's metadata page, and 2011 and 2001 likewise (see
 * docs/model/SCOTLAND_INPUTS.md). If a table words one differently it is refused by
 * name; add the printed wording here once it has been read in the file.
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

/** [code, label as NRS gives it, group for Scotland's pages, UK group, other wordings] */
const C2022 = [
  ["WSC", "White Scottish", "white_british", "white"],
  ["WOB", "Other White British", "white_british", "white"],
  ["WIR", "White Irish", "white_other", "white"],
  ["WGT", "Gypsy/Traveller", "white_other", "white"],
  ["WPL", "White Polish", "white_other", "white"],
  ["WRO", "Roma", "white_other", "white"],
  ["WSH", "Showperson", "white_other", "white", ["Showman/Showwoman"]],
  ["WOT", "Other White", "white_other", "white"],
  ["MIX", "Mixed or multiple ethnic group", "mixed", "mixed", ["Mixed or multiple ethnic groups"]],
  ["PAK", "Pakistani, Pakistani Scottish or Pakistani British", "asian", "asian"],
  ["IND", "Indian, Indian Scottish or Indian British", "asian", "asian"],
  ["BAN", "Bangladeshi, Bangladeshi Scottish or Bangladeshi British", "asian", "asian"],
  ["CHI", "Chinese, Chinese Scottish or Chinese British", "asian", "asian"],
  ["OAS", "Other Asian", "asian", "asian"],
  ["AFR", "African, African Scottish or African British", "black", "black"],
  ["OAF", "Other African", "black", "black"],
  ["CAR", "Caribbean, Caribbean Scottish or Caribbean British", "black", "black"],
  ["BLK", "Black, Black Scottish or Black British", "black", "black"],
  ["OCB", "Other Caribbean or Black", "black", "black"],
  ["ARB", "Arab, Arab Scottish or Arab British", "other", "other"],
  ["OTH", "Other Ethnic Group", "other", "other"],
];

/** 2011 prints "Other" under several sections, so those are only read with their section. */
const ASIAN = "Asian, Asian Scottish or Asian British";
const C2011 = [
  ["WSC", "White: Scottish", "white_british", "white", ["White Scottish"]],
  ["WOB", "White: Other British", "white_british", "white", ["Other British", "Other White British"]],
  ["WIR", "White: Irish", "white_other", "white", ["White Irish"]],
  ["WGT", "White: Gypsy/Traveller", "white_other", "white", ["Gypsy/Traveller"]],
  ["WPL", "White: Polish", "white_other", "white", ["White Polish"]],
  ["WOT", "White: Other white ethnic group", "white_other", "white", ["Other white ethnic group", "Other White"]],
  ["MIX", "Mixed or multiple ethnic groups", "mixed", "mixed", ["Any mixed or multiple ethnic groups", "Mixed: any mixed or multiple ethnic groups"]],
  ["PAK", `${ASIAN}: Pakistani`, "asian", "asian", ["Pakistani", "Asian: Pakistani"]],
  ["IND", `${ASIAN}: Indian`, "asian", "asian", ["Indian", "Asian: Indian"]],
  ["BAN", `${ASIAN}: Bangladeshi`, "asian", "asian", ["Bangladeshi", "Asian: Bangladeshi"]],
  ["CHI", `${ASIAN}: Chinese`, "asian", "asian", ["Chinese", "Asian: Chinese"]],
  ["OAS", `${ASIAN}: Other`, "asian", "asian", ["Asian: Other", "Other Asian"]],
  ["AFR", "African: African, African Scottish or African British", "black", "black", ["African, African Scottish or African British"]],
  ["OAF", "African: Other", "black", "black", ["Other African"]],
  ["CAR", "Caribbean or Black: Caribbean", "black", "black", ["Caribbean"]],
  ["BLK", "Caribbean or Black: Black", "black", "black", ["Black"]],
  ["OCB", "Caribbean or Black: Other", "black", "black", ["Other Caribbean or Black"]],
  ["ARB", "Other ethnic group: Arab", "other", "other", ["Arab"]],
  ["OTH", "Other ethnic group: Other", "other", "other"],
];

const C2001 = [
  ["WSC", "White Scottish", "white_british", "white"],
  ["WOB", "Other White British", "white_british", "white"],
  ["WIR", "White Irish", "white_other", "white"],
  ["WOT", "Other White", "white_other", "white"],
  ["MIX", "Mixed or multiple ethnic group", "mixed", "mixed", ["Mixed"]],
  ["IND", "Indian", "asian", "asian"],
  ["PAK", "Pakistani", "asian", "asian"],
  ["BAN", "Bangladeshi", "asian", "asian"],
  ["OAS", "Other South Asian", "asian", "asian"],
  ["CAR", "Caribbean", "black", "black"],
  ["AFR", "African", "black", "black"],
  ["BLK", "Black Scottish or Other Black", "black", "black"],
  ["CHI", "Chinese", "asian", "asian"],
  ["OTH", "Other Ethnic Group", "other", "other"],
];

export const TABLES = Object.freeze({
  uv201a: { table: "UV201a", title: "Ethnic group (21) by sex by age (20)", publisher: "National Records of Scotland", edition: "Scotland's Census 2022", categories: C2022 },
  dc2101sc: { table: "DC2101SC", title: "Ethnic group by sex by age", publisher: "National Records of Scotland", edition: "Scotland's Census 2011", categories: C2011 },
  s201: { table: "S201", title: "Sex and age by ethnic group", publisher: "General Register Office for Scotland", edition: "Census 2001", categories: C2001 },
  "age-sex": { table: "age by sex", categories: null },
});

/** Scotland's slot in group-schemes.mjs, filled for one census. */
export function scotlandSchemes(tableId) {
  const t = TABLES[tableId];
  if (!t?.categories) throw new Error(`no ethnic group scheme for "${tableId}"`);
  return withScheme(SCHEMES, {
    nation: "scotland",
    source: { publisher: t.publisher, title: t.title, table: t.table, edition: t.edition },
    categories: t.categories.map(([code, label, broad, uk]) => ({ code, label, broad, uk })),
  });
}

// --- Labels -----------------------------------------------------------------------------

const squash = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
/** "Indian, Indian Scottish or Indian British" and "Indian" are the same wording. */
const plain = (s) => squash(String(s).replace(/\b([A-Za-z]+), \1 Scottish or \1 British\b/g, "$1"));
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

function ethnicIndex(categories) {
  const out = new Map();
  for (const [code, label, , , others = []] of categories) {
    for (const wording of [label, ...others]) {
      const k = plain(wording);
      if (out.has(k) && out.get(k) !== code) throw new Error(`"${wording}" names two categories`);
      out.set(k, code);
    }
  }
  return (v) => (isTotal(v) ? "T" : out.get(plain(v)) ?? null);
}

// --- The file ---------------------------------------------------------------------------

/** Split a CSV into preamble, header, figures and notes, refusing rows of any other width. */
function split(text) {
  const rows = parseCsvRows(String(text).replace(/^\uFEFF/, "")).map((r) => r.map((c) => c.trim()));
  const filled = (r) => r.filter((c) => c !== "").length;
  const counts = new Map();
  for (const r of rows) if (filled(r) > 1) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
  const width = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const start = rows.findIndex((r) => r.length === width && filled(r) > 1);
  const layout = { rows: rows.length, width: width ?? 0, firstLines: rows.slice(0, 15) };
  if (start < 0) throw new LayoutNotRecognised("no table found in the file", layout);
  const body = [], notes = [];
  for (const r of rows.slice(start + 1)) {
    if (filled(r) === 0) continue;
    if (filled(r) === 1 && r[0] !== "") notes.push(r[0]);
    else if (r.length === width && !notes.length) body.push(r);
    else throw new LayoutNotRecognised("rows of more than one shape", layout);
  }
  return { preamble: rows.slice(0, start).map((r) => r.filter(Boolean).join(" ")).filter(Boolean), header: rows[start], body, notes, layout };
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
  return found;
}

/**
 * Read one downloaded table. tableId is "uv201a", "dc2101sc", "s201" or "age-sex".
 * Returns persons by council code, sex ("F" or "M"), age band and ethnic group code
 * ("all" for an age by sex table), with the bands, the totals that were checked and the
 * text around the table.
 */
export function readScotlandTable(tableId, text, { tolerance = 0, councils = scottishCouncils() } = {}) {
  const table = TABLES[tableId];
  if (!table) throw new Error(`unknown table "${tableId}": expected one of ${Object.keys(TABLES).join(", ")}`);
  const matchCouncil = councilMatcher(councils);
  const councilOf = (v) => (squash(v) === "scotland" || v === SCOTLAND_CODE || isTotal(v) ? "T" : matchCouncil(v));
  const readers = {
    council: (v) => matchCouncil(v),
    sex: sexOf,
    ...(table.categories ? { ethnic: ethnicIndex(table.categories) } : {}),
    age: parseAge,
  };
  const { preamble, header, body, notes, layout } = split(text);
  if (!body.length) throw new LayoutNotRecognised("a header and no figures", layout);
  const col = columns(header, body, readers, layout);

  const unknown = {};
  const miss = (dim, v) => (unknown[dim] ??= new Set()).add(v);
  const cells = new Map();
  const bands = new Map();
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
    const absent = parts.council.filter((c) => ![...cells.keys()].some((k) => k.startsWith(`${c}|`))).map((c) => councils.get(c));
    throw new Error(`${missing.length} figures are missing${absent.length ? `; councils absent: ${absent.join(", ")}` : ""}; first: ${missing.slice(0, 5).join("; ")}`);
  }

  // Every total printed is held against the sum of the finest cells under it.
  if (!Object.values(has).some(Boolean)) throw new Error("the file has no total of any kind, so nothing can be checked against it");
  const dims = ["council", "sex", "age", "ethnic"];
  const wrong = [];
  let checked = 0, largest = 0;
  for (const [k, total] of cells) {
    const at = k.split("|");
    if (!at.includes("T")) continue;
    let keys = [""];
    at.forEach((v, i) => {
      keys = keys.flatMap((prefix) => (v === "T" ? parts[dims[i]] : [v]).map((p) => (i ? `${prefix}|${p}` : p)));
    });
    const sum = keys.reduce((t, key) => t + cells.get(key), 0);
    checked++;
    const gap = Math.abs(total - sum);
    largest = Math.max(largest, gap);
    if (gap > tolerance) wrong.push(`${k} says ${total}, parts add to ${sum}`);
  }
  if (wrong.length) {
    throw new Error(`${wrong.length} of ${checked} totals do not add up (tolerance ${tolerance}, largest gap ${largest}): ${wrong.slice(0, 5).join("; ")}`);
  }

  return {
    table: table.table,
    councils: out,
    ageBands,
    singleYears: ageBands.slice(0, -1).every((b) => b.lo === b.hi),
    ethnicCodes: parts.ethnic,
    checks: { totalsChecked: checked, largestGap: largest, tolerance, totalRowsFor: dims.filter((d) => has[d]) },
    preamble,
    notes,
  };
}
