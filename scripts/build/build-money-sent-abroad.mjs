/**
 * Build src/data/live/money-sent-abroad.json for /migration/money-sent-abroad/.
 *
 *   node scripts/fetch/fetch-money-sent-abroad.mjs   (ONS and Eurostat, into data/raw)
 *   node scripts/build/build-money-sent-abroad.mjs
 *
 * Four published series, each kept in its own unit and never added to another:
 *   1. ONS Pink Book, FKIQ and FKIL: transfers paid abroad and received from abroad by
 *      UK households and non-profit institutions, £ million (data/raw/money_sent_abroad).
 *   2. State Bank of Pakistan, workers' remittances from the U.K. row, US$ million,
 *      Pakistan fiscal years (data/manual/sbp-workers-remittances-uk.json, read in a
 *      browser because the State Bank refuses scripted requests).
 *   3. Eurostat bop_rem6, personal transfers (D752) received from the United Kingdom by
 *      each reporting country, euro million (data/raw/money_sent_abroad).
 *   4. DWP State Pension paid to people living outside Great Britain, £ million, taken
 *      from src/data/live/fiscal-observed-lines.json (built from DWP Table 1a).
 *
 * Nothing is converted between currencies, deflated, estimated or summed across series.
 * The run stops if a raw file's hash differs from the manifest or a series title is not
 * the one expected, so a changed source fails loudly.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import * as xlsxFs from "node:fs";

// The ESM build of xlsx 0.20 reads files only through the fs module it is given.
XLSX.set_fs(xlsxFs);

const OUT = path.resolve("src/data/live/money-sent-abroad.json");
const MANIFEST = "data/raw/manifests/money_sent_abroad.json";
const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));

function held(key) {
  const cur = manifest.current[key];
  if (!cur) throw new Error(`${MANIFEST} has no current file for ${key}`);
  const file = path.resolve("data/raw/money_sent_abroad", cur.fileName);
  const buf = readFileSync(file);
  const hash = createHash("sha256").update(buf).digest("hex");
  if (hash !== cur.fileSha256) throw new Error(`${file} does not match ${MANIFEST}`);
  return {
    json: JSON.parse(buf.toString("utf8")),
    file: {
      raw_path: `data/raw/money_sent_abroad/${cur.fileName}`,
      manifest: MANIFEST,
      sha256: cur.fileSha256,
      url: cur.sourceUrl,
      landing: cur.landingPage,
      retrieved_at: cur.retrievedAt
    }
  };
}

// 1. ONS ------------------------------------------------------------------------------

function onsSeries(key, cdid, expectedTitle) {
  const { json, file } = held(key);
  const d = json.description;
  if (d.cdid !== cdid || d.title !== expectedTitle) {
    throw new Error(`${key}: expected ${cdid} "${expectedTitle}", found ${d.cdid} "${d.title}"`);
  }
  const values = json.years.map((y) => {
    if (!/^\d+$/.test(y.value)) throw new Error(`${cdid} ${y.date} is not a whole number: ${y.value}`);
    return { year: Number(y.date), value: Number(y.value) };
  });
  return { cdid, title: d.title, release_date: d.releaseDate.slice(0, 10), file, values };
}

const fkiq = onsSeries("ons_fkiq", "FKIQ", "BoP: Current Transfers (Debits) HHs and NPISHs");
const fkil = onsSeries("ons_fkil", "FKIL", "BoP: Current Transfers (Credits) HHs and NPISHs");
if (fkiq.release_date !== fkil.release_date) throw new Error("FKIQ and FKIL come from different releases");

// The Pink Book workbook: quote ONS's note 5 from it, and check that every year of the two
// time series equals Table 5.1's cell for the same year, so the two ONS files agree.
const pb = (() => {
  const cur = manifest.current.ons_pink_book_ch5;
  const file = path.resolve("data/raw/money_sent_abroad", cur.fileName);
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash !== cur.fileSha256) throw new Error(`${file} does not match ${MANIFEST}`);
  const wb = XLSX.readFile(file);
  const notes = XLSX.utils.sheet_to_json(wb.Sheets["Notes"], { header: 1, defval: "" });
  const noteRow = notes.findIndex((r) => String(r[0]).trim() === "5");
  if (noteRow < 0) throw new Error("Pink Book Notes sheet has no note 5");
  const t51 = XLSX.utils.sheet_to_json(wb.Sheets["5.1"], { header: 1, defval: "", raw: false });
  const checks = {};
  for (const cdid of ["FKIQ", "FKIL"]) {
    const hdr = t51.findIndex((r) => r.includes(cdid));
    const col = t51[hdr].indexOf(cdid);
    const label = String(t51[hdr - 1][col]);
    if (!/note 5/.test(label)) throw new Error(`Table 5.1 ${cdid} heading "${label}" does not carry note 5`);
    const cells = {};
    for (let r = hdr + 1; r < t51.length && /^\d{4}$/.test(String(t51[r][0]).trim()); r++) {
      cells[String(t51[r][0]).trim()] = {
        value: Number(String(t51[r][col]).replace(/,/g, "")),
        cell: XLSX.utils.encode_cell({ r, c: col })
      };
    }
    checks[cdid] = { heading: label.replace(/\s+/g, " "), cells };
  }
  return {
    file: { raw_path: `data/raw/money_sent_abroad/${cur.fileName}`, sha256: cur.fileSha256, url: cur.sourceUrl, landing: cur.landingPage },
    note5: { text: String(notes[noteRow][1]).trim(), ref: `Notes!B${noteRow + 1}` },
    checks
  };
})();
for (const [series, cdid] of [[fkiq, "FKIQ"], [fkil, "FKIL"]]) {
  const cells = pb.checks[cdid].cells;
  let compared = 0;
  for (const v of series.values) {
    const c = cells[String(v.year)];
    if (!c) continue;
    if (c.value !== v.value) throw new Error(`${cdid} ${v.year}: time series ${v.value}, Table 5.1 ${c.cell} ${c.value}`);
    compared++;
  }
  if (compared < 20) throw new Error(`${cdid}: only ${compared} years found in Table 5.1 to compare`);
  pb.checks[cdid].years_compared = compared;
}

const ons = {
  publisher: "Office for National Statistics",
  document: "UK Balance of Payments, The Pink Book 2026",
  table: "Table 5.1, Secondary income",
  release_date: fkiq.release_date,
  unit: "£ million, current prices",
  counts:
    "Current transfers paid abroad (FKIQ) and received from abroad (FKIL) by UK households and non-profit institutions serving households. ONS's note says the line includes estimates for workers' remittances and for non-profit institutions such as charities, so it is not money sent by migrants alone. ONS publishes no current split by country.",
  pink_book: {
    file: pb.file,
    note5: pb.note5,
    table_5_1_headings: { FKIQ: pb.checks.FKIQ.heading, FKIL: pb.checks.FKIL.heading },
    years_checked_against_table_5_1: { FKIQ: pb.checks.FKIQ.years_compared, FKIL: pb.checks.FKIL.years_compared }
  },
  payments: { cdid: fkiq.cdid, title: fkiq.title, file: fkiq.file, values: fkiq.values },
  receipts: { cdid: fkil.cdid, title: fkil.title, file: fkil.file, values: fkil.values }
};

// 2. State Bank of Pakistan -----------------------------------------------------------

const sbp = JSON.parse(readFileSync("data/manual/sbp-workers-remittances-uk.json", "utf8"));
for (const v of sbp.values) {
  if (Math.abs(Number(v.stored_value) - v.value) > 0.005 + 1e-9) {
    throw new Error(`SBP ${v.fiscal_year}: value ${v.value} is not the stored ${v.stored_value} to two decimals`);
  }
}
const pakistan = {
  publisher: sbp.publisher,
  document: sbp.document,
  listing_title: sbp.listing_title,
  listing_page: sbp.listing_page,
  listing_date: sbp.listing_date,
  file: sbp.file,
  read: sbp.read,
  unit: sbp.unit,
  period: sbp.period,
  counts: sbp.counts,
  breaks: sbp.breaks,
  notes_verbatim: sbp.notes_verbatim,
  record: "data/manual/sbp-workers-remittances-uk.json",
  values: sbp.values.map((v) => ({ fiscal_year: v.fiscal_year, value: v.value, ref: { sheet: v.sheet.trim(), cell: v.cell } }))
};

// 3. Eurostat -------------------------------------------------------------------------

const { json: es, file: esFile } = held("eurostat_bop_rem6_d752_uk");
const dim = es.dimension;
for (const [d, want] of [["bop_item", "D752"], ["partner", "UK"], ["stk_flow", "CRE"], ["currency", "MIO_EUR"]]) {
  const got = Object.keys(dim[d].category.index);
  if (got.length !== 1 || got[0] !== want) throw new Error(`Eurostat ${d} is ${got}, expected ${want}`);
}
const geoIndex = dim.geo.category.index;
const timeIndex = dim.time.category.index;
const nTime = Object.keys(timeIndex).length;
const years = Object.keys(timeIndex).sort();
const statusLabels = es.extension?.status?.label ?? {};
function esValues(geo) {
  return years
    .map((year) => {
      const k = String(geoIndex[geo] * nTime + timeIndex[year]);
      const value = es.value[k];
      const status = es.status?.[k];
      if (value === undefined && !status) return null;
      const entry = { year: Number(year), value: value ?? null };
      if (status) entry.status = String(statusLabels[status] ?? status).replace(/^\|/, "");
      return entry;
    })
    .filter(Boolean);
}
const countries = Object.keys(geoIndex)
  .filter((g) => !/^EU|^EA|^UK$/.test(g))
  .map((geo) => ({ geo, label: dim.geo.category.label[geo].replace(/\*$/, ""), values: esValues(geo) }));
const latestYear = Math.max(...countries.flatMap((c) => c.values.filter((v) => v.value).map((v) => v.year)));
const eurostat = {
  publisher: "Eurostat",
  dataset: "bop_rem6",
  title: es.label,
  item: "Personal transfers (D752), credits, partner United Kingdom",
  updated: es.updated.slice(0, 10),
  unit: "euro million, current prices",
  counts:
    "Personal transfers recorded by each reporting country's balance of payments as received from residents of the United Kingdom. A country that does not report, or reports nothing, has no figure; the EU total covers only the countries that report.",
  file: esFile,
  latest_year: latestYear,
  // Eurostat labels the aggregate with a spaced hyphen; the page uses the same words with a comma.
  eu27_label: dim.geo.category.label.EU27_2020.replace(/\s-\s/, ", "),
  eu27: esValues("EU27_2020"),
  countries,
  confidential_latest: countries
    .filter((c) => c.values.some((v) => v.year === latestYear && v.status === "confidential"))
    .map((c) => c.label)
    .sort(),
  no_figure_latest: countries
    .filter((c) => !c.values.some((v) => v.year === latestYear && (v.value || v.status === "confidential")))
    .map((c) => c.label)
    .sort()
};

// 4. DWP State Pension abroad ---------------------------------------------------------

const observed = JSON.parse(readFileSync("src/data/live/fiscal-observed-lines.json", "utf8"));
const dwp = observed.series.find((s) => s.id === "dwp_state_pension_abroad");
const pension = {
  publisher: dwp.publisher,
  document: dwp.document,
  file_title: dwp.file_title,
  table: dwp.tables[0],
  landing: dwp.landing,
  edition_updated_at: dwp.edition_updated_at.slice(0, 10),
  unit: "£ million, nominal",
  counts:
    "State Pension paid by DWP to people whose address is outside Great Britain or not known, by financial year. Public money, unlike the other series on this page.",
  from: "src/data/live/fiscal-observed-lines.json",
  values: dwp.values
    .filter((v) => /^overseas_and_unknown\.\d{4}\/\d{2}$/.test(v.id))
    .map((v) => ({ period: v.period, value: v.value, ref: v.ref }))
};

const out = {
  dataset: "money_sent_abroad",
  built_by: "scripts/build/build-money-sent-abroad.mjs",
  note: "Four published series, each in its own unit. None is converted, deflated or added to another.",
  ons,
  pakistan,
  eurostat,
  pension
};
writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
console.log(
  `ONS ${ons.payments.values.length} years; SBP ${pakistan.values.length} years; Eurostat ${countries.length} countries to ${latestYear}; DWP ${pension.values.length} years`
);
