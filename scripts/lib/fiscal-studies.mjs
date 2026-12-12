/**
 * Read the held studies behind /migration/fiscal-estimates/ (data/raw/fiscal_studies/,
 * listed in data/raw/manifests/fiscal_studies.json).
 *
 * Shared by scripts/build/build-fiscal-estimates-history.mjs and
 * tests/fiscal-estimates-history.test.ts, so the build and the check read every figure
 * the same way: PDF pages through pdftotext (poppler), HTML with tags stripped, and
 * spreadsheet cells through scripts/lib/published-cell.mjs.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const MANIFEST = "data/raw/manifests/fiscal_studies.json";

export function manifest() {
  return JSON.parse(readFileSync(MANIFEST, "utf8"));
}

/** The held file for a document id, or null when it is not on this machine (CI). */
export function heldFile(id) {
  const doc = manifest().documents[id];
  if (!doc?.current) return null;
  const file = path.resolve(doc.file);
  if (!existsSync(file)) return null;
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash !== doc.current.sha256) throw new Error(`${doc.file} does not match ${MANIFEST}`);
  return file;
}

export const squash = (s) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();

const pageCache = new Map();

/** Text of one PDF page (1 based), as pdftotext prints it; layout keeps table columns. */
export function pdfPage(id, page, { layout = false } = {}) {
  const key = `${id}|${page}|${layout}`;
  if (pageCache.has(key)) return pageCache.get(key);
  const file = heldFile(id);
  if (!file) return null;
  const args = [...(layout ? ["-layout"] : []), "-f", String(page), "-l", String(page), file, "-"];
  const text = execFileSync("pdftotext", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  pageCache.set(key, text);
  return text;
}

/** Visible text of a held HTML page, scripts and styles removed, entities decoded. */
export function htmlText(id) {
  const file = heldFile(id);
  if (!file) return null;
  const decode = (s) =>
    s
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&pound;/g, "£")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
      .replace(/&(rsquo|lsquo);/g, "'")
      .replace(/&(rdquo|ldquo);/g, '"')
      .replace(/&ndash;/g, "–")
      .replace(/&mdash;/g, "—");
  const html = readFileSync(file, "utf8")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decode(html);
}

/** True when the quote is on the stated PDF page (or anywhere in an HTML page). */
export function quoteFound(q) {
  const text = q.pdf_page ? pdfPage(q.source, q.pdf_page) : htmlText(q.source);
  if (text === null) return null;
  return squash(text).includes(squash(q.quote));
}

export const num = (s) => {
  const t = s.replace(/[£,\s]/g, "").replace(/^\((.*)\)$/, "-$1");
  if (!/^-?\d+(\.\d+)?$/.test(t)) throw new Error(`not a number: "${s}"`);
  return Number(t);
};

/**
 * One row of a layout table: the line starting with `label` (after leading spaces), cut
 * into the numbers that follow it. Throws unless exactly `count` numbers are found.
 */
export function layoutRow(text, label, count) {
  const lines = text.split("\n").filter((l) => l.trim().startsWith(label));
  if (lines.length !== 1) throw new Error(`row "${label}" found ${lines.length} times`);
  const rest = lines[0].trim().slice(label.length);
  const cells = rest.match(/-?£?-?\d[\d,]*(\.\d+)?/g) ?? [];
  if (cells.length !== count) throw new Error(`row "${label}": ${cells.length} numbers, expected ${count}: ${rest}`);
  return cells.map((c) => ({ printed: c, value: num(c.replace("-£", "-").replace("£", "")) }));
}
