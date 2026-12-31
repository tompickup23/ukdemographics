/**
 * Build Scotland's Census 2022 count of usual residents by ethnic group for each of the 32
 * council areas: src/data/live/scotland-census-ethnic-group.json.
 *
 *   node scripts/build/build-scotland-census-ethnic-group.mjs [--check]
 *
 * New on 31 December 2026. Observed census counts only: no projection. National Records of
 * Scotland's (NRS) own 21 categories and five section totals, with NRS's labels in NRS's
 * order, never mapped to the England and Wales or the Northern Ireland categories. Inputs,
 * each read through data/model/INPUTS.json and checked by sha256: table UV201a, and two NRS
 * pages (scripts/fetch/fetch-nrs-census-ethnic-group-pages.mjs) for the census day, the
 * definition and NRS's caution about its Roma count.
 *
 * Only the rows for all people of all ages are read. Each figure is written as NRS printed
 * it, with its line in the file. NRS changes cells and totals at random to protect people,
 * so they do not add up exactly. Three sums are made for each council and recorded:
 *
 *   categories   the 21 categories, less the printed total of all people
 *   sections     a section's categories, less that section's printed total
 *   sectionTotals  the five section totals and Mixed, less the printed total of all people
 *
 * The build refuses to write when one is over LARGEST_DIFFERENCE_FOUND: the largest found
 * in this file on 31 December 2026, not a limit NRS states. UV201a has no row for Scotland,
 * so the figures for Scotland are the 32 councils added together. They are held to the two
 * shares NRS's own report gives for Scotland, to its one decimal place.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { heldPath, loadManifest } from "../model/lib/inputs.mjs";

const OUT = "src/data/live/scotland-census-ethnic-group.json";
const SCOTLAND = "S92000003";
const COUNCILS = 32;
const CENSUS_DAY = "2022-03-20";
/** The largest differences found in this file, not limits NRS states. */
const LARGEST_DIFFERENCE_FOUND = { categories: 10, sections: 14, sectionTotals: 7 };

const inputs = loadManifest();
function held(id) {
  const input = inputs.inputs.find((i) => i.id === id);
  if (!input) throw new Error(`INPUTS.json has no ${id} input`);
  const bytes = readFileSync(heldPath(inputs, input));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== input.sha256) throw new Error(`${input.path} does not match its INPUTS.json hash`);
  const record = JSON.parse(readFileSync(input.manifest, "utf8"));
  if (record.current?.fileSha256 !== sha) throw new Error(`${input.manifest} records a different file`);
  const read = record.current.downloadedAt ?? record.attempts.find((a) => a.blob_sha256 === sha).attempted_at.slice(0, 10);
  return { input, record, bytes, sha, read };
}
const table = held("nrs_census2022_uv201a");
const variable = held("nrs_census_2022_ethnic_group_variable");
const report = held("nrs_census_2022_ethnic_group_report");

// --- Table UV201a. Line numbers are those of the file, counted from 1. No field spans lines.
const lines = table.bytes.toString("utf8").split(/\r?\n/);
const fields = (line) => [...line.matchAll(/"([^"]*)"|([^",]+)/g)].map((m) => (m[1] ?? m[2]).trim());
if (!lines.some((l) => l.includes("Table UV201a - Ethnic group (21) by sex by age (20) All people"))) throw new Error("the file is not table UV201a");
const headerAt = lines.findIndex((l) => l.startsWith('"Counting","Council Area 2019","Sex","Age","Ethnic group - 21 groups, all","Count"'));
if (headerAt < 0) throw new Error("the header of UV201a has changed");

const ALL = "All people";
const printed = new Map(); // council name -> [{ label, count, line }] in the order printed
for (let i = headerAt + 1; i < lines.length && lines[i].trim(); i++) {
  const row = fields(lines[i]);
  if (row.length !== 6 || row[0] !== "Individuals") throw new Error(`line ${i + 1}: not a row of UV201a`);
  const [, council, sex, age, label, value] = row;
  if (sex !== ALL || age !== "Total") continue;
  if (!/^\d+$/.test(value)) throw new Error(`line ${i + 1}: "${value}" is not a count`);
  if (!printed.has(council)) printed.set(council, []);
  printed.get(council).push({ label, count: Number(value), line: i + 1 });
}

const labels = [...printed.values()][0].map((r) => r.label);
if (labels[0] !== ALL || new Set(labels).size !== labels.length) throw new Error("the first row of a council is not its total, or a label is repeated");
for (const [name, rows] of printed) {
  if (JSON.stringify(rows.map((r) => r.label)) !== JSON.stringify(labels)) throw new Error(`${name}: not the same categories in the same order`);
}
// A section total reads "<section>: Total"; the rows under it start "<section>: ".
const TOTAL = ": Total";
const categories = labels.slice(1).map((label) => {
  if (label.endsWith(TOTAL)) return { label, kind: "section", section: label.slice(0, -TOTAL.length) };
  const section = labels.find((l) => l.endsWith(TOTAL) && label.startsWith(l.slice(0, -TOTAL.length + 2)));
  return { label, kind: "category", section: section ? section.slice(0, -TOTAL.length) : null };
});
const at = (test) => categories.flatMap((c, i) => (test(c) ? [i] : []));
const leaves = at((c) => c.kind === "category");
const sections = at((c) => c.kind === "section").map((total) => ({ total, parts: at((c) => c.kind === "category" && c.section === categories[total].section) }));
const alone = at((c) => c.kind === "category" && c.section === null);
if (leaves.length !== 21 || sections.length !== 5 || alone.length !== 1) throw new Error(`expected 21 categories, 5 section totals and 1 category with no section; found ${leaves.length}, ${sections.length} and ${alone.length}`);

const registry = JSON.parse(readFileSync("src/data/lookups/area-registry.json", "utf8"));
const byName = new Map(Object.entries(registry.councils).filter(([, c]) => c.country === SCOTLAND).map(([code, c]) => [c.name, code]));
const unmatched = [...printed.keys()].filter((n) => !byName.has(n));
if (unmatched.length || printed.size !== COUNCILS || byName.size !== COUNCILS) throw new Error(`UV201a and the area registry do not hold the same ${COUNCILS} councils: ${unmatched.join(", ") || `${printed.size} and ${byName.size}`}`);

const sum = (list) => list.reduce((s, v) => s + v, 0);
const pick = (counts, idx) => sum(idx.map((i) => counts[i]));
const over = [];
const largest = { categories: 0, sections: 0, sectionTotals: 0 };
const check = (kind, what, difference) => {
  largest[kind] = Math.max(largest[kind], Math.abs(difference));
  if (Math.abs(difference) > LARGEST_DIFFERENCE_FOUND[kind]) over.push(`${what}: ${difference}`);
};

const areas = {};
for (const [name, rows] of [...printed].sort((a, b) => byName.get(a[0]).localeCompare(byName.get(b[0])))) {
  const [total, ...rest] = rows;
  const counts = rest.map((r) => r.count);
  const sumOfCategories = pick(counts, leaves);
  const difference = sumOfCategories - total.count;
  const sectionDifferences = sections.map((s) => pick(counts, s.parts) - counts[s.total]);
  const sectionTotalsDifference = pick(counts, [...sections.map((s) => s.total), ...alone]) - total.count;
  check("categories", `${name}, 21 categories minus all people`, difference);
  sectionDifferences.forEach((d, i) => check("sections", `${name}, ${categories[sections[i].total].label}`, d));
  check("sectionTotals", `${name}, section totals minus all people`, sectionTotalsDifference);
  areas[byName.get(name)] = { name, counts, lines: rest.map((r) => r.line), publishedTotal: total.count, publishedTotalLine: total.line, sumOfCategories, difference, sectionDifferences, sectionTotalsDifference };
}
if (over.length) throw new Error(`differences over the largest found when this was built; read the table again before publishing:\n${over.join("\n")}`);

const list = Object.values(areas);
const scotland = {
  code: SCOTLAND,
  note: "The 32 councils added together by UK Demographics. UV201a has no row for Scotland.",
  counts: categories.map((_, i) => sum(list.map((a) => a.counts[i]))),
  sumOfCategories: sum(list.map((a) => a.sumOfCategories)),
  sumOfPublishedTotals: sum(list.map((a) => a.publishedTotal)),
};
scotland.difference = scotland.sumOfCategories - scotland.sumOfPublishedTotals;
scotland.sectionDifferences = sections.map((s) => pick(scotland.counts, s.parts) - scotland.counts[s.total]);

// --- NRS's words, taken from the bytes held and never typed.
const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;|&#160;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
const words = (text, pattern, what) => {
  const m = pattern.exec(text);
  if (!m) throw new Error(`NRS's words on ${what} are not where they were; read the source again`);
  return m[0];
};
const footnotes = lines.slice(headerAt + 1).filter((l) => l.startsWith('"') && !l.startsWith('"Individuals"')).join(" ").replace(/\s+/g, " ");
const disclosure = [
  words(footnotes, /Cells in this table have been randomly adjusted to avoid the release of confidential data\./, "adjusted cells"),
  words(footnotes, /Cells might not sum to sub totals and totals due to these Statistical Disclosure Controls\./, "totals"),
];
const variableText = plain(variable.bytes.toString("utf8"));
const reportText = plain(report.bytes.toString("utf8"));
const definition = words(variableText, /Ethnic group classifies people according to their own perceived ethnic group and cultural background\./, "the definition");
const roma = [
  words(variableText, /During quality assurance, we found a higher proportion of individuals born in Italy identifying as Roma than expected\./, "the Roma count"),
  words(variableText, /We have decided to publish this data despite this quality issue, but we recommend that users consider this when interpreting results for the Roma population\./, "using the Roma count"),
];
words(reportText, /A person's age on Census Day, 20 March 2022\./, "the census day");
const published = words(reportText, /Published: 21 May 2024/, "the day of publication") && "2024-05-21";
// The report's two shares for Scotland, against the 32 councils added together.
const stated = /chose ‘Scottish’ \((\d+\.\d)%\) or ‘Other British’ \((\d+\.\d)%\) within the White category/.exec(reportText);
if (!stated) throw new Error("NRS's report no longer gives the shares for White Scottish and Other White British");
const reportShares = ["White: White Scottish", "White: Other White British"].map((label, i) => {
  const worked = ((scotland.counts[categories.findIndex((c) => c.label === label)] / scotland.sumOfCategories) * 100).toFixed(1);
  if (worked !== stated[i + 1]) throw new Error(`${label}: ${worked}% from the councils, ${stated[i + 1]}% in NRS's report`);
  return { label, share: Number(worked) };
});

const pageSource = (h) => ({ title: h.record.title, url: h.input.sourceUrl, read: h.read, fileName: h.record.current.fileName, fileSha256: h.sha });
const out = {
  about: "Scotland's Census 2022, usual residents by ethnic group in the 32 council areas, all people of all ages, as National Records of Scotland published them in table UV201a. Built by scripts/build/build-scotland-census-ethnic-group.mjs. counts follow the order of categories; lines are the line of each figure in the file, counted from 1.",
  publisher: "National Records of Scotland",
  title: "Scotland's Census 2022",
  censusDay: CENSUS_DAY,
  source: { table: "UV201a", label: "Ethnic group (21) by sex by age (20)", downloaded: table.read, landing: table.input.sourceUrl, fileName: table.record.current.fileName, fileSha256: table.sha },
  report: { ...pageSource(report), published },
  variable: pageSource(variable),
  definition,
  disclosure,
  roma,
  categories,
  scotland,
  areas,
  differences: {
    note: "Worked out by UK Demographics: sums of the parts minus the printed total. largestFound is the largest difference found in this file, not a limit NRS states.",
    largestFound: largest,
    reportShares,
  },
};
console.log("council: categories minus all people | sections | section totals minus all people");
for (const a of list) console.log(`${a.name}: ${a.difference} | ${a.sectionDifferences.join(" ")} | ${a.sectionTotalsDifference}`);
console.log(`Scotland (councils added): ${scotland.difference} | ${scotland.sectionDifferences.join(" ")}; largest found`, largest);
if (process.argv.includes("--check")) console.log("checked, not written");
else {
  // One line per list of numbers, so a diff shows one area at a time.
  const json = JSON.stringify(out, null, 1).replace(/\[\s+(-?\d+(?:,\s+-?\d+)*)\s+\]/g, (_, l) => `[${l.replace(/\s+/g, " ")}]`);
  writeFileSync(OUT, `${json}\n`);
  console.log(`wrote ${OUT}`);
}
