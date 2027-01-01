// Fails when the built site says more about the projection ranges than the back-test
// supports, or brings back the withdrawn simulation bands. Run after `npm run build`.
//
// 1. A London borough's page or CSV states a level. The back-test missed London by
//    more, and 33 boroughs cannot support a stated chance, so London ranges carry none.
// 2. A 2041 figure carries a level. The back-test measured one ten-year step; 2041 is
//    that rule taken twice as far, an assumption with no level, on any page or CSV.
// 3. A page shows a simulation band or "Monte Carlo". Model v8.1 withdrew them. A dated
//    correction (a blockquote, or the section with id "correction") and the release
//    history (/releases/ and the feed) record them and are left out.
//    ONS's 95% confidence intervals on observed life expectancy are not projection ranges:
//    the life expectancy section of a page (id "life-expectancy") and the life
//    expectancy list and its CSV (/life-expectancy/, /data/life-expectancy-by-council.csv)
//    are left out of rules 1 to 3.
// 4. The publish-date token (src/lib/v81-publish.ts) reaches a built page unfilled.
//
// 5. The UK release (docs/model/UK_RELEASE_CONTRACT.md, section 6.2): nine rules on ranges,
//    totals, stopped figures, labels and notes, in uk-projection-rules.mjs. Eight of them are
//    off while src/data/live/uk-projections.json is absent or says "awaiting".
//
// Levels are read in clauses (text between . ; : ! ?), so a sentence that gives the
// 2031 level and then says 2041 has none passes, and one that ties a level to 2041 fails.
import fs from 'node:fs';
import path from 'node:path';
import { visibleText } from './published-spacing.mjs';
import { csvProblems, leftovers, pageProblems, slugOf, ukContext } from './uk-projection-rules.mjs';

const DIST = path.resolve(process.argv[2] ?? 'dist');
const LIVE = path.resolve(process.argv[3] ?? 'src/data/live');
const PROJECTIONS = path.join(LIVE, 'ethnic-projections.json');
const TOKEN = '{{v81-publish-date}}';

if (!fs.existsSync(DIST)) {
  console.error(`published-projection-levels: no build at ${DIST}; run npm run build first`);
  process.exit(1);
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const site = JSON.parse(fs.readFileSync(PROJECTIONS, 'utf8'));
const areas = site.areas;
const optional = (f) => (fs.existsSync(path.join(LIVE, f)) ? JSON.parse(fs.readFileSync(path.join(LIVE, f), 'utf8')) : null);
const UK = ukContext({ site, second: optional('projections-second.json'), uk: optional('uk-projections.json') });
// The 32 council areas and 11 districts: no range or level on their pages or CSVs.
const REGISTRY = JSON.parse(fs.readFileSync(path.resolve('src/data/lookups/area-registry.json'), 'utf8')).councils;
const NO_RANGE = new Set(Object.values(REGISTRY).filter((c) => /^[SN]/.test(c.code)).map((c) => slugOf(c.name)));
const LONDON = new Set(Object.entries(areas).filter(([code]) => code.startsWith('E09')).map(([, a]) => slug(a.areaName)));
if (LONDON.size !== 33) {
  console.error(`published-projection-levels: expected 33 London boroughs, found ${LONDON.size}`);
  process.exit(1);
}

// A level: a stated chance that the outcome falls inside a range.
const LEVEL = /\b(?:50|66|67|68|80|90|95|99) per cent\b|\b(?:50|66|67|68|80|90|95|99)% (?:range|interval|band|confidence|prediction|chance|level|of (?:areas|councils|boroughs))/i;
const RANGE_WORD = /\b(?:range|ranges|whisker|interval|intervals|band|bands|level)\b/i;
const SIMULATION = /Monte Carlo|simulation (?:band|interval)s?|stochastic (?:band|interval|projection)s?|\b(?:80|95)% (?:interval|band)s?\b|\b(?:80|95) per cent (?:simulation|interval|band)s?\b/i;

const clauses = (text) => text.split(/[.;:!?](?:\s|$)/).map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'pagefind' || e.name === '_astro') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** The page with ONS's observed life expectancy section taken out. */
function withoutObserved(html) {
  return html.replace(/<section\b[^>]*\bid="life-expectancy"[^>]*>[\s\S]*?<\/section>/gi, ' ');
}

/** The page with dated corrections taken out: blockquotes and the correction section. */
function withoutCorrections(html) {
  return html
    .replace(/<blockquote\b[\s\S]*?<\/blockquote>/gi, ' ')
    .replace(/<section\b[^>]*\bid="correction"[^>]*>[\s\S]*?<\/section>/gi, ' ');
}

const failures = [];
const fail = (file, rule, text) => failures.push(`${path.relative(DIST, file)}: ${rule}: "${text.slice(0, 220)}"`);

const files = walk(DIST);
let pages = 0, csvs = 0;
for (const file of files) {
  const rel = path.relative(DIST, file).split(path.sep).join('/');
  if (file.endsWith('.html')) {
    pages++;
    const html = fs.readFileSync(file, 'utf8');
    for (const [rule, text] of [...leftovers(html), ...pageProblems(rel, html, UK, NO_RANGE)]) fail(file, rule, text);
    if (html.includes(TOKEN)) fail(file, 'publish-date token not filled', TOKEN);
    const text = visibleText(withoutObserved(html));
    const placeSlug = /^places\/([^/]+)\/index\.html$/.exec(rel)?.[1];
    for (const c of clauses(text)) {
      if (placeSlug && LONDON.has(placeSlug) && RANGE_WORD.test(c) && LEVEL.test(c)) fail(file, 'London range with a stated level', c);
      if (/\b2041\b/.test(c) && LEVEL.test(c)) fail(file, '2041 with a stated level', c);
    }
    const history = rel === 'releases/index.html';
    const observed = rel.startsWith('life-expectancy/');
    if (!history && !observed) {
      for (const c of clauses(visibleText(withoutCorrections(withoutObserved(html))))) {
        if (SIMULATION.test(c)) fail(file, 'simulation band or Monte Carlo outside a correction', c);
      }
    }
  } else if (file.endsWith('.csv')) {
    csvs++;
    const csv = fs.readFileSync(file, 'utf8');
    for (const [rule, text] of [...leftovers(csv), ...csvProblems(rel, csv, UK, NO_RANGE)]) fail(file, rule, text);
    const lines = csv.split(/\r?\n/);
    const head = lines[0].split(',');
    const yearAt = head.indexOf('year');
    const londonFile = /^data\/places\/([^/]+)\.csv$/.exec(rel)?.[1];
    for (const line of lines.slice(1)) {
      const level = /level=([^;,"]+)/.exec(line)?.[1];
      if (level == null) continue;
      const cells = line.split(',');
      if (level !== 'none' && londonFile && LONDON.has(londonFile)) fail(file, 'London CSV row with a stated level', line);
      if (level !== 'none' && /stratum=london/.test(line)) fail(file, 'London stratum row with a stated level', line);
      if (level !== 'none' && yearAt >= 0 && cells[yearAt] === '2041') fail(file, '2041 CSV row with a stated level', line);
    }
    if (rel !== 'data/life-expectancy-by-council.csv' && SIMULATION.test(lines.join('\n'))) fail(file, 'simulation band or Monte Carlo in a CSV', 'csv');
  } else if (/\.(xml|txt|json)$/.test(file)) {
    const body = fs.readFileSync(file, 'utf8');
    for (const [rule, text] of leftovers(body)) fail(file, rule, text);
    if (body.includes(TOKEN)) fail(file, 'publish-date token not filled', TOKEN);
  }
}

if (failures.length) {
  console.error(`published-projection-levels: ${failures.length} problem(s)`);
  for (const f of failures.slice(0, 50)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`published-projection-levels: ${pages} pages and ${csvs} CSVs checked; no London or 2041 level, no simulation band, publish date filled; ${UK ? 'UK release rules applied' : 'UK release rules off (awaiting)'}`);
