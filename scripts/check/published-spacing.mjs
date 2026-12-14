// Fails when built page text runs a word straight into a number, or a number
// straight into a word: "to49.2% in 2051", "the255", "runs56.0%".
//
// Astro 7 changed the default of `compressHTML` to "jsx", which joins a line
// of text to a following `{expression}` line with no space between them.
// astro.config.mjs sets `compressHTML: true`; this check catches the fault
// coming back, whatever brings it back.
//
// It reads the text a reader sees. Scripts, styles and comments are dropped.
// Where text meets an inline tag on one side only ("from<strong>77.9%" or
// "77.9%</strong>at") the tag is removed without a gap, because the words sit
// on one line. Every other run of tags becomes a space: a table cell, a block,
// or two inline elements side by side ("Labour</span><span>40.7%"), which the
// page lays out apart. Codes and labels such as E07000117, TS021, LAD24,
// mid-2025, v8.0, 2nd, 1990s and 11.7pp do not match, nor do web addresses
// and file names quoted in source lists.
import fs from 'node:fs';
import path from 'node:path';

const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var']);

// Labels that are written this way on purpose, with the page they appear on.
const ALLOWED = new Set([
  'Leeds1', // NEWETHPOP scenario names, findings/newethpop-validation-2021
  'Leeds2',
  'Population2021', // NEWETHPOP column name, same finding
  'sha256', // the hash named beside held inputs, methodology
]);

function joinTags(run) {
  const tags = [...run.matchAll(/<(\/?)([a-zA-Z][\w-]*)/g)];
  const allInline = tags.every((t) => INLINE.has(t[2].toLowerCase()));
  const oneWay = tags.every((t) => t[1] === tags[0][1]);
  return allInline && oneWay ? '' : ' ';
}

export function visibleText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/(?:<[^>]+>)+/g, joinTags)
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

// A word of two or more lower-case letters (an initial capital allowed) run
// into a digit, or a number run into such a word. Ordinals, decades and units
// written against a number are allowed. A token holding "/", "~", "_" or a
// web address is skipped.
const WORD_THEN_NUMBER = /(?<![\p{L}\p{N}_\-./~])\p{Lu}?\p{Ll}{2,}\d[\d.,]*/u;
const NUMBER_THEN_WORD = /(?<![\p{L}\p{N}_\-./~])\d[\d.,]*(?!(?:st|nd|rd|th|s|am|pm|pp|px|km|bn|m|k)\b)\p{Ll}{2,}/u;
const RUN_ON = new RegExp(`${WORD_THEN_NUMBER.source}|${NUMBER_THEN_WORD.source}`, 'gu');
const URLISH = /[/~_]|^https?:|^www\.|\.(?:pdf|xlsx?|csv|ods|json|html?|zip)\b/i;

export function findRunOns(text) {
  const hits = [];
  for (const match of text.matchAll(RUN_ON)) {
    const tokenStart = text.lastIndexOf(' ', match.index) + 1;
    const tokenEnd = text.indexOf(' ', match.index);
    const token = text.slice(tokenStart, tokenEnd === -1 ? undefined : tokenEnd);
    if (URLISH.test(token)) continue;
    if (ALLOWED.has(match[0].replace(/[.,]+$/, ''))) continue;
    const start = Math.max(0, match.index - 30);
    hits.push(text.slice(start, match.index + 30).replace(/\s+/g, ' ').trim());
  }
  return hits;
}

function pages(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'pagefind' || entry.name === '_astro') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) pages(file, out);
    else if (entry.name.endsWith('.html')) out.push(file);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2] ?? 'dist';
  const failures = [];
  let count = 0;
  for (const file of pages(root)) {
    const hits = findRunOns(visibleText(fs.readFileSync(file, 'utf8')));
    if (hits.length) {
      count += hits.length;
      failures.push(`${path.relative(root, file)}: ${hits.slice(0, 3).map((h) => JSON.stringify(h)).join('; ')}`);
    }
  }
  if (failures.length) {
    console.error(failures.slice(0, 40).join('\n'));
    throw new Error(`Words run into numbers: ${count} instances on ${failures.length} pages.`);
  }
  console.log('Published spacing check: no word runs straight into a number on any built page.');
}
