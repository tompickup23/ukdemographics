// Fails when the built site shows a projected country of birth or religion figure,
// or labels either as projected from the Hamilton-Perry model. Run after `npm run build`.
//
// Why (December 2026, audit D1): scripts/model/project_religion_nativity.mjs compounds
// each council's 2011 to 2021 ratio three times, with no ages, births or deaths and no
// link to the ethnic model. In 226 of 307 councils its 2051 foreign-born share plus the
// model's 2051 White British share exceeds 100%. The site shows the 2011 and 2021
// Censuses for both and no projected year; whether to rebuild them is the owner's call.
//
// A sentence (text between . ; ! ?) fails when it names country of birth or religion and,
// within 80 characters either side of that name, a year from 2031 to 2061 and a figure (a
// % or pp, or "majority"). The window keeps a long run of link text ("Related findings
// ... by 2051 ... country of birth") from failing on words that are not about each other.
// A sentence that names either beside "projected from the Hamilton-Perry" fails on the
// label alone. A CSV row fails when it names either and its period is a projected year.
// Pages, JSON-LD, CSV rows, /llms.txt, the feed and other text files are read. Dated
// corrections (blockquotes, the section with id "correction") and the release history
// (/releases/, /feed.xml) record what was published and are left out. HELD lists finding
// sentences that quote one of these figures: they are not rewritten here, they are the
// owner's to decide, and the check prints them on every run so they are not forgotten.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { visibleText } from './published-spacing.mjs';

const TOPIC_G = /\b(?:foreign[- ]born|born (?:outside|abroad|in the UK)|non-UK[- ]born|UK[- ]born|country of birth|nativity|religio(?:n|us)|Muslim|Christian|Hindu|Sikh|Jewish|Buddhist)\b/gi;
const YEAR = /\b20[3-6]1\b/;
const FIGURE = /\d(?:\.\d+)?\s?(?:%|pp\b|per cent|percentage points?)|\bmajority\b/i;
const LABEL = /projected from the Hamilton-Perry/i;
const TOPIC = new RegExp(TOPIC_G.source, 'i');
const WINDOW = 80;

/** Finding sentences that quote a projected religion figure, held for the owner. */
export const HELD = [
  {
    page: 'findings/birmingham-demographic-transformation/index.html',
    clause: 'The projection puts Muslim at 47.5% in 2041 and 53.5% in 2051, so the Muslim share passes half between 2041 and 2051',
  },
  {
    page: 'findings/birmingham-demographic-transformation/index.html',
    clause: 'Barking and Dagenham, Luton and Redbridge pass half a decade earlier, between 2031 and 2041',
  },
];

const HISTORY = new Set(['releases/index.html', 'feed.xml']);

const clauses = (text) => text.split(/[.;!?](?:\s|$)/).map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'pagefind' || e.name === '_astro') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function withoutCorrections(html) {
  return html
    .replace(/<blockquote\b[\s\S]*?<\/blockquote>/gi, ' ')
    .replace(/<section\b[^>]*\bid="correction"[^>]*>[\s\S]*?<\/section>/gi, ' ');
}

// Block elements end a sentence: link lists and cards are otherwise read as one run of
// text in which a year from one item sits beside a topic word from the next. Spans are
// left joined, so a label and its value ("Foreign-born (2051 projected)" "53.9%") stay one.
const blocks = (html) =>
  html.replace(/<\/(?:p|li|a|h[1-6]|td|th|tr|dd|dt|div|figcaption|caption|summary|label|section|article)>/gi, '$&\u0000');

const jsonLd = (html) =>
  [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join(' ');

/** Every string value in a JSON document; the raw text if it does not parse. */
export function jsonStrings(raw) {
  let doc;
  try { doc = JSON.parse(raw); } catch { return [raw]; }
  const out = [];
  const visit = (v) => {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(doc);
  return out;
}

/** The rule a clause breaks, or null. */
export function breaks(clause) {
  const hits = [...clause.matchAll(TOPIC_G)];
  if (hits.length === 0) return null;
  if (LABEL.test(clause)) return 'country of birth or religion labelled as projected from the Hamilton-Perry model';
  for (const h of hits) {
    const near = clause.slice(Math.max(0, h.index - WINDOW), h.index + h[0].length + WINDOW);
    if (YEAR.test(near) && FIGURE.test(near)) return 'projected country of birth or religion figure';
  }
  return null;
}

const held = (rel, clause) => HELD.some((h) => h.page === rel && clause.includes(h.clause.slice(0, 60)));

export function scan(dist) {
  const failures = [];
  const heldSeen = [];
  let pages = 0, csvs = 0, other = 0;
  for (const file of walk(dist)) {
    const rel = path.relative(dist, file).split(path.sep).join('/');
    if (HISTORY.has(rel)) continue;
    let texts = [];
    if (file.endsWith('.html')) {
      pages++;
      const html = withoutCorrections(fs.readFileSync(file, 'utf8'));
      // The label rule reads a whole block, since the label often follows a semicolon.
      const parts = visibleText(blocks(html)).split('\u0000');
      for (const b of parts) {
        if (TOPIC.test(b) && LABEL.test(b)) failures.push(`${rel}: country of birth or religion labelled as projected from the Hamilton-Perry model: "${b.replace(/\s+/g, ' ').trim().slice(0, 220)}"`);
      }
      texts = parts.flatMap(clauses).concat(clauses(jsonLd(html)));
    } else if (file.endsWith('.csv')) {
      csvs++;
      texts = fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(1);
      // A CSV row is its own clause: a topic word, a projected period and a value.
      for (const row of texts) {
        if (TOPIC.test(row) && /(?:^|,)"?20[3-6]1 (?:projection|projected)/.test(row)) {
          failures.push(`${rel}: projected country of birth or religion row: "${row.slice(0, 200)}"`);
        }
      }
      continue;
    } else if (/\.(xml|txt|json)$/.test(file)) {
      other++;
      const raw = fs.readFileSync(file, 'utf8');
      // A JSON file is read one string value at a time. Read as running text, a minified
      // index is one long clause in which a year from one entry sits beside a topic word
      // from the next (the search index names every finding and every page).
      texts = file.endsWith('.json') ? jsonStrings(raw).flatMap(clauses) : clauses(raw);
    } else continue;
    for (const c of texts) {
      const rule = breaks(c);
      if (!rule) continue;
      if (held(rel, c)) { heldSeen.push(`${rel}: "${c.slice(0, 200)}"`); continue; }
      failures.push(`${rel}: ${rule}: "${c.slice(0, 220)}"`);
    }
  }
  return { failures, heldSeen, pages, csvs, other };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const DIST = path.resolve(process.argv[2] ?? 'dist');
  if (!fs.existsSync(DIST)) {
    console.error(`published-birthplace-religion: no build at ${DIST}; run npm run build first`);
    process.exit(1);
  }
  const { failures, heldSeen, pages, csvs, other } = scan(DIST);
  for (const h of heldSeen) console.log(`  held for the owner: ${h}`);
  if (failures.length) {
    console.error(`published-birthplace-religion: ${failures.length} problem(s)`);
    for (const f of failures.slice(0, 50)) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log(`published-birthplace-religion: ${pages} pages, ${csvs} CSVs and ${other} other files checked; no projected country of birth or religion figure`);
}
