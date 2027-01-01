// The rules of docs/model/UK_RELEASE_CONTRACT.md, section 6.2, for one built page or CSV.
// Called by published-projection-levels.mjs, which walks the build. Rules 1 to 8 need the
// two UK files and are off while uk-projections.json is absent or "awaiting"; rule 9 is
// always on.
//
// Figures are found in tables: a cell belongs to a year, a group and an area through its own
// row heading, column heading and caption, and on an area's own page to that area. Figures in
// a chart's drawing are not read, except the labels of ranges, so every chart needs the table
// the site already gives it.
import { visibleText } from './published-spacing.mjs';

export const TOKENS = ['{{uk-publish-date}}', 'INVENTED VALUES, NOT A PROJECTION'];
const SIX = { white_british: /^white british\b/i, white_other: /^(white other|other white)\b/i, white: /^(?:all )?white\b(?! (british|other))/i, asian: /^asian\b/i, black: /^black\b/i, mixed: /^mixed\b/i, other: /^other\b(?! white)/i, all_other: /^all other/i };
const DENIES = /\b(?:no|not|none|never|without|neither|nor|cannot)\b/i;
const RANGE = /\b(?:range|ranges|interval|intervals|whiskers?|bands?|stated level)\b/i;
const LEVEL = /\b(?:50|66|67|68|80|90|95|99)(?: per cent|%) (?:range|interval|band|confidence|prediction|chance|level|of (?:areas|councils|boroughs))/i;
const PROJECTED = /\b(?:20[3-9]1|project(?:ed|ion|ions)|forecasts?|figures?|total)\b/i;
const TWO = /\b(?:two (?:figures|ways|lines|rules)|both figures|second figure|same (?:rate|number)|between the (?:two|lines))\b/i;
const CLAIM = /\b(?:ranges?|highest|lowest|upper|lower|limits?|likel(?:y|iest)|cautious|conservative|best estimate|central estimate|most probable)\b/i;
// Sentences from UK_HORIZON_DESIGN.md and the contract that deny it, taken out before rule 3 is read.
export const APPROVED = [
  'They are not a highest and a lowest, and the outcome can fall outside both.',
  'The one that is shown is not a best estimate.',
  'No range is given for this total. The ranges on council pages are for one council at a time, and there is none for Scotland or Northern Ireland.',
];
// The words a year must have on the page, by what the file says the year rests on.
const LABEL = { 'carried-on': /carried on/i, illustration: /illustration/i, 'fifty-years': /fifty years on/i };
// Rule 10: the one further year, for England and Wales, England, and Wales only (contract, section 13.5).
const FURTHER_AREAS = /\b(?:England|Wales)\b/, OTHER_NATIONS = /\b(?:UK(?! Demographics)|United Kingdom|Great Britain|Scotland|Northern Ireland)\b/;
// Rule 11: the label of the two groups Scotland carries forward another way (contract, section 13.2).
export const NOT_TESTED = /not tested in scotland/i;
const GIVES_FURTHER = /^(?:index\.html$|national\/|methodology\/|findings\/)/;
const HALF = /\b(?:fewer than half|less than half|below half|under half|half or less|(?:below|under|fewer than|less than) 50(?:%| per cent)?|minority)\b/i;
const NATION_PAGE = { 'united-kingdom': 'K02000001', 'great-britain': 'K03000001', scotland: 'S92000003', 'northern-ireland': 'N92000002' };

export const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const clausesOf = (text) => text.split(/[.;:!?](?:\s|$)/).map(squash).filter(Boolean);
// Sentences are read a block at a time, with tables and drawings taken out, so that a heading, a
// legend or a card never runs into the text beside it.
const BLOCK = /<\/?(?:p|div|li|ul|ol|dl|dt|dd|h[1-6]|section|article|aside|figure|figcaption|blockquote|details|summary|button|a|label|option|select|main|br)\b[^>]*>/gi;
const sentences = (html) => clausesOf(visibleText(html.replace(/<(svg|table)\b[\s\S]*?<\/\1>/gi, '. ').replace(BLOCK, '$&<i>. </i>')).replace(/\.(\s*\.)+/g, '.'));
const main = (html) => html.replace(/<(header|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ');
const without = (html, ids) => ids.reduce((h, id) => h.replace(new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?<\\/section>`, 'gi'), ' '), html);

/** Every data cell of every table: { caption, row, column, text }. Column spans are opened out. */
export function tableCells(html) {
  const out = [];
  for (const [, table] of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const caption = squash(visibleText(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i.exec(table)?.[1] ?? '')), heads = [];
    for (const [, row] of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row.matchAll(/<(t[hd])\b([^>]*)>([\s\S]*?)<\/\1>/gi)].flatMap(([, tag, attrs, inner]) => {
        const span = Number(/\bcolspan="?(\d+)/i.exec(attrs)?.[1] ?? 1), cell = { head: tag.toLowerCase() === 'th', text: squash(visibleText(inner)) };
        return Array.from({ length: span }, () => cell);
      });
      if (!cells.length) continue;
      if (cells.every((c) => c.head)) { cells.forEach((c, i) => { heads[i] = squash(`${heads[i] ?? ''} | ${c.text}`); }); continue; }
      cells.forEach((c, i) => { if (i > 0 || !c.head) out.push({ caption, row: i > 0 ? cells[0].text : '', column: heads[i] ?? '', text: c.text }); });
    }
  }
  return out;
}

const groupIn = (heading) => { for (const part of heading.split('|').map(squash)) for (const [g, re] of Object.entries(SIX)) if (re.test(part)) return g; return null; };
const yearIn = (heading) => /\b(20[3-9]1)\b/.exec(heading)?.[1] ?? null;
/** The one share a cell gives, with its decimal places. A cell of several numbers is not one figure. */
function shareIn(text) {
  const m = /^(?:about )?(\d{1,3}(?:\.\d+)?)\s*(?:%|per cent)?$/i.exec(text);
  return m && Number(m[1]) <= 100 ? { value: m[1], places: m[1].split('.')[1]?.length ?? 0 } : null;
}

/** A projected share in a table, with what its headings say it is. */
export function projectedCells(html) {
  return tableCells(html).flatMap((c) => {
    const share = shareIn(c.text), year = yearIn(c.column) ?? yearIn(c.row) ?? yearIn(c.caption), group = groupIn(c.row) ?? groupIn(c.column) ?? groupIn(c.caption);
    return share && year && group ? [{ ...c, share, year, group }] : [];
  });
}

/** True for a group that is Mixed or Other in Scotland, or the line that holds them: notTestedInScotland() in src/lib/uk-projections.ts. */
const untestedGroup = (group, noFigure = []) => ['mixed', 'other'].includes(group) || (group === 'all_other' && ['mixed', 'other'].some((g) => noFigure.includes(g)));

/** What the rules need to know, from the three files. */
export function ukContext({ site, second, uk }) {
  if (uk?.status !== 'published') return null;
  // The projected years are the ones the file names.
  const YEARS = Object.keys(uk.yearBasis), labels = Object.fromEntries(YEARS.map((y) => [y, LABEL[uk.yearBasis[y]]]));
  const further = uk.furtherTotals ? Object.keys(uk.furtherTotals.yearBasis)[0] : null;
  if (further) labels[further] = LABEL[uk.furtherTotals.yearBasis[further]];
  const areas = new Map();
  const put = (code, name, published) => {
    const other = second.areas[code], shown = [], stopped = [];
    for (const [role, f] of [['published', published], ['second', other]]) for (const y of YEARS) if (f?.projections[y]) ((f.withheldYears ?? []).includes(Number(y)) ? stopped : shown).push({ role, year: y, shares: f.projections[y] });
    areas.set(slugOf(name), { code, name, shown, stopped, notes: uk.areas[code]?.notes ?? [], noFigure: uk.areas[code]?.noFigure ?? [] });
  };
  for (const [code, a] of Object.entries(site.areas)) put(code, a.areaName, a);
  for (const [code, a] of Object.entries(uk.areas)) put(code, a.areaName, a.published);
  return { years: YEARS, further, labels, areas, stoppedAreas: [...areas.values()].filter((a) => a.stopped.length), noted: [...areas.values()].filter((a) => a.notes.length), totals: uk.totals };
}

/** True where a share is a stopped figure of this area and not also one that may be shown. */
function isStopped(area, year, group, { value, places }, least = 1) {
  const at = (list) => list.some((f) => f.year === year && f.shares[group] !== undefined && f.shares[group].toFixed(places) === Number(value).toFixed(places));
  return places >= least && at(area.stopped) && !at(area.shown);
}

/**
 * Ranges given as labels, wherever they are on the page: the site writes each one as a title in the
 * chart drawing ("Asian, 2041: 5.1% to 16.6%", src/lib/range-floor.ts).
 */
export const rangeLabels = (html) => [...squash(visibleText(html)).matchAll(/\b(20[3-9]1): (?:up to \d[\d.]*%|\d[\d.]*%? to \d[\d.]*%)/g)].map((m) => ({ year: m[1], text: m[0] }));

/** Every stat card (StatCard.astro) that gives one share: its words hold the year and the group. */
export const cardShares = (html) => [...html.matchAll(/<article\b[^>]*\bclass="[^"]*\bstat-card\b[^"]*"[^>]*>([\s\S]*?)<\/article>/gi)].flatMap(([, inner]) => {
  const share = shareIn(squash(visibleText(/<span\b[^>]*\bclass="[^"]*\bstat-card-value\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(inner)?.[1] ?? '')));
  const label = squash(visibleText(/<span\b[^>]*\bclass="[^"]*\bstat-card-label\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(inner)?.[1] ?? '')), year = yearIn(label), group = year && Object.keys(SIX).find((g) => new RegExp(`\\b${g.replace('_', ' ')}\\b`, 'i').test(label));
  return share && year && group ? [{ share, year, group, label }] : [];
});

const placeSlug = (rel) => /^places\/([^/]+)\/index\.html$/.exec(rel)?.[1] ?? /^data\/places\/([^/]+)\.csv$/.exec(rel)?.[1] ?? null;
const nationSlug = (rel) => /^places\/([^/]+)\/population-projection\/index\.html$/.exec(rel)?.[1] ?? /^data\/projections\/([^/]+)\.csv$/.exec(rel)?.[1] ?? null;

/** Rule 9, on any file, whatever the switch says. */
export const leftovers = (body) => TOKENS.filter((t) => body.includes(t)).map((t) => ['fixture marker or unfilled date', t]);

/** Rules 1 to 8 and 10 to 12 on one page. Returns [rule, text] pairs. */
export function pageProblems(rel, html, ctx, scottishOrNorthernIrish) {
  if (!ctx) return [];
  const out = [], say = (rule, text) => out.push([rule, text]), body = main(html), slug = placeSlug(rel), nation = nationSlug(rel);
  const total = nation ? ctx.totals[NATION_PAGE[nation]] : null, area = nation === 'northern-ireland' ? ctx.areas.get(nation) : slug ? ctx.areas.get(slug) : null;
  const noRange = !!nation || (slug !== null && scottishOrNorthernIrish.has(slug)), history = rel === 'releases/index.html';
  const text = squash(visibleText(body)), said = sentences(body), read = sentences(without(body, ['life-expectancy', 'back-test']));

  // 1. No range or level in Scotland, Northern Ireland or beside a total.
  const nearTotal = rel === 'index.html' || rel === 'national/index.html';
  for (const c of read) {
    if (DENIES.test(c)) continue;
    if (noRange && (LEVEL.test(c) || (RANGE.test(c) && PROJECTED.test(c)))) say('range or level where there is none', c);
    if (nearTotal && RANGE.test(c) && /\b(?:national share|total|England and Wales)\b/i.test(c) && /\b20[3-9]1\b/.test(c)) say('range or level beside a total', c);
  }
  const cells = tableCells(body);
  if (noRange) for (const c of cells) if (/\b(?:range|low|high|lower|upper)\b/i.test(c.column) && /\d/.test(c.text) && !/life expectancy/i.test(c.caption)) say('range column where there is none', `${c.caption} ${c.row} ${c.column} ${c.text}`);

  const labels = rangeLabels(body);
  if (noRange) for (const l of labels) say('range label where there is none', l.text);

  // 2. No range for 2051 or later.
  if (slug || nation) {
    for (const l of labels) if (l.year >= '2051') say('range for 2051 or later', l.text);
    for (const c of read) if (/\b20[5-9]1\b/.test(c) && !DENIES.test(c) && RANGE.test(c)) say('range for 2051 or later', c);
    for (const c of cells) if (/\b20[5-9]1\b/.test(`${c.row} ${c.column}`) && /\b(?:range|low|high)\b/i.test(`${c.row} ${c.column}`) && /\d/.test(c.text)) say('range for 2051 or later', `${c.row} ${c.column} ${c.text}`);
  }

  // 3. The two figures are never a range, a highest and lowest, or a best estimate.
  if (!history) {
    let plain = body.replace(/\s+/g, ' ');
    for (const a of APPROVED) plain = plain.replaceAll(a, ' ');
    for (const c of sentences(plain)) if (TWO.test(c) && CLAIM.test(c) && !DENIES.test(c)) say('two figures described as a range or an estimate', c);
  }

  // 4. White British is never given for the UK, Great Britain or Northern Ireland.
  const ukPage = nation && nation !== 'scotland';
  for (const c of said) {
    if (!/white british/i.test(c) || DENIES.test(c)) continue;
    if (ukPage || (/\d(?:%| per cent)/.test(c) && /\b(?:20[3-9]1|project)/i.test(c) && /\b(?:of|in|across|for) (?:the )?(?:UK(?! Demographics)|United Kingdom|Great Britain|Northern Ireland)(?:'s)?\b/.test(c) && !history)) say('White British for the UK, Great Britain or Northern Ireland', c);
  }

  // The same in a table on any page, where the caption or a heading names the area.
  const projected = projectedCells(body);
  if (!history) for (const c of projected) if (c.group === 'white_british' && (ukPage || /\b(?:UK(?! Demographics)|United Kingdom|Great Britain|Northern Ireland)\b/.test(`${c.caption} ${c.row} ${c.column}`))) say('White British for the UK, Great Britain or Northern Ireland', `${c.caption} ${c.row} ${c.column} ${c.text}`);

  // 5. A total with an area missing is "the areas shown", never the nation.
  if (total?.published) for (const y of ctx.years) for (const role of ['published', 'second']) {
    if (total[role]?.years[y]?.complete !== false) continue;
    if (!/the areas shown/i.test(text)) say(`${y} total is not complete and the page does not say "the areas shown"`, total.name);
    for (const c of said) if (c.includes(y) && c.includes(total.name) && /\d(?:%| per cent)/.test(c) && !/areas shown/i.test(c)) say(`${y} total carries the nation's name and is not complete`, c);
  }

  if (!nation) for (const c of projected) {
    const named = Object.values(ctx.totals).find((t) => t.published && [c.row, c.column, c.caption].some((h) => h.split('|').some((x) => x.trim() === t.name || x.trim().startsWith(`${t.name}:`))));
    if (named && !/areas shown/i.test(`${c.caption} ${c.row} ${c.column}`) && ['published', 'second'].some((r) => named[r]?.years[c.year]?.complete === false && named[r].years[c.year].groups[c.group]?.toFixed(c.share.places) === Number(c.share.value).toFixed(c.share.places))) say(`${c.year} total carries the nation's name and is not complete`, `${c.caption} ${c.row} ${c.text}`);
  }

  // 6. A stopped figure, in a table on any page or in a sentence on the area's own.
  for (const c of projected) {
    const owner = area ?? ctx.stoppedAreas.find((a) => c.row === a.name || c.row.startsWith(`${a.name} `) || c.column === a.name || c.caption.startsWith(`${a.name}:`));
    if (owner && isStopped(owner, c.year, c.group, c.share)) say('stopped figure', `${owner.name} ${c.year} ${c.group} ${c.text}`);
  }
  // The same in a card, where a figure may be rounded to a whole number.
  if (area) for (const c of cardShares(body)) if (isStopped(area, c.year, c.group, c.share, 0)) say('stopped figure', `${area.name} card: ${c.label} ${c.share.value}`);
  // A range left in the file for a stopped year (Enfield's 2041) is never shown.
  const stoppedYear = (y) => area?.stopped.some((f) => f.role === 'published' && f.year === y);
  for (const l of labels) if (stoppedYear(l.year)) say('range in a stopped year', `${area.name} ${l.text}`);
  if (area) for (const c of cells) {
    const year = yearIn(c.column) ?? yearIn(c.row) ?? yearIn(c.caption);
    if (year && /\d(?:\.\d+)?\s*(?:%|per cent)? to \d/i.test(c.text) && stoppedYear(year)) say('range in a stopped year', `${area.name} ${c.row} ${c.column} ${c.text}`);
  }
  if (area) for (const c of said) {
    const year = yearIn(c), group = year && Object.keys(SIX).find((g) => new RegExp(`\\b${g.replace('_', ' ')}\\b`, 'i').test(c));
    if (group) for (const [, v] of c.matchAll(/(\d{1,2}\.\d{1,2})(?:%| per cent)/g)) if (isStopped(area, year, group, { value: v, places: v.split('.')[1].length })) say('stopped figure', c);
  }

  // 7. Every year from 2041 says what it rests on.
  if (!history) {
    const shown = new Map(projected.map((c) => [c.year, c.caption]));
    for (const c of said) if (/project|forecast/i.test(c) && /\d(?:%| per cent)/.test(c) && /\b(?:white (?:british|other)|asian|black|mixed|other group)\b/i.test(c)) for (const [y] of c.matchAll(/\b20[4-9]1\b/g)) if (!shown.has(y)) shown.set(y, c);
    for (const [y, where] of shown) if (ctx.labels[y] && !ctx.labels[y].test(text)) say(`${y} figure on a page with no year label`, where);
  }

  // 10. The further year is for three totals, with no range, and the crossing is a decade on both figures.
  if (ctx.further && !history) {
    const y = ctx.further, ends = !GIVES_FURTHER.test(rel);
    for (const c of projected) if (c.year === y) {
      const heads = `${c.caption} | ${c.row} | ${c.column}`, council = [c.row, c.column].some((h) => h.split('|').some((x) => ctx.areas.has(slugOf(x)) && !/^(?:england|wales)/i.test(x.trim())));
      if (ends || council || !FURTHER_AREAS.test(heads) || OTHER_NATIONS.test(heads)) say(`${y} figure for an area that ends before it`, `${heads} ${c.text}`);
    }
    for (const c of said) if (c.includes(y)) {
      const figure = /\d(?:%| per cent)/.test(c);
      if (figure && (ends || OTHER_NATIONS.test(c)) && /\b(?:white|asian|black|mixed|other)\b/i.test(c)) say(`${y} figure for an area that ends before it`, c);
      if (RANGE.test(c) && !DENIES.test(c) && (figure || PROJECTED.test(c))) say(`range for ${y}`, c);
    }
    for (const l of labels) if (l.year === y) say(`range for ${y}`, l.text);
    said.forEach((c, i) => {
      if (!/white british/i.test(c) || !HALF.test(c) || !FURTHER_AREAS.test(c) || !/\b20[3-9]\d\b/.test(c) || /\b(?:councils?|boroughs?|areas?|places?|seats?|(?:local )?authorit(?:y|ies))\b/i.test(c)) return;
      if (/\b(?:not|never|still)\b/i.test(c)) return; // says that it does not cross
      const decade = /\bbetween (20\d1) and (20\d1)\b/i.exec(c);
      if (!decade || Number(decade[2]) - Number(decade[1]) !== 10) say('crossing not given as the decade between two projected years', c);
      if (!/\b(?:same number|second figure)\b/i.test(said.slice(Math.max(0, i - 2), i + 3).join('. '))) say('crossing given on one figure', c);
    });
  }

  // 11. Mixed and Other carry "Not tested in Scotland" wherever Scotland is part of the figure.
  const withScotland = nation ? nation !== 'northern-ireland' : area?.code.startsWith('S');
  if (!history) for (const c of projected) {
    const heads = `${c.caption} | ${c.row} | ${c.column}`, named = heads.split('|').some((h) => /^(?:UK|United Kingdom|Great Britain|Scotland)\b(?! (?:Demographics|council))/i.test(h.trim()));
    if ((withScotland || named) && untestedGroup(c.group, (nation ? total : area)?.noFigure) && !NOT_TESTED.test(`${c.row} | ${c.column}`)) say('Mixed or Other without "Not tested in Scotland"', `${heads} ${c.text}`);
  }

  // 12. Scotland's Other, or the line that holds it, goes with where its growth comes from (contract, section 13.7).
  if ((nation === 'scotland' || area?.code.startsWith('S')) && projected.some((c) => ['other', 'all_other'].includes(c.group)) && !/nearly all the growth projected for the Other group by 20\d1 is the Arab group/.test(text)) say("Scotland's Other without where its growth comes from", rel);

  // 8. Mixed or Other for Scotland, Great Britain or the UK goes with the note.
  const notes = nation && nation !== 'northern-ireland' ? total?.notes ?? [] : area?.notes ?? [];
  for (const c of nation || area ? [] : projected.filter((x) => ['mixed', 'other'].includes(x.group))) {
    const headings = [c.row, c.column, c.caption].flatMap((h) => h.split('|')).map((x) => x.trim()), names = (name) => headings.some((h) => h === name || h.startsWith(`${name}:`));
    const owner = Object.values(ctx.totals).find((t) => t.notes && t.published && names(t.name)) ?? ctx.noted.find((a) => names(a.name));
    const lacking = owner?.notes.find((n) => n.groups.includes(c.group) && !text.includes(squash(n.text)));
    if (lacking) say(`${c.group} figure for ${owner.name} without its note`, lacking.text);
  }
  if (notes.length) for (const n of notes) if (projected.some((c) => n.groups.includes(c.group)) && !text.includes(squash(n.text))) say(`${n.groups.join(' and ')} figure without its note`, n.text);
  return out;
}

/** Rules 1, 2, 4, 5, 6, 10 and 11 on one CSV. */
export function csvProblems(rel, body, ctx, scottishOrNorthernIrish) {
  const slug = placeSlug(rel), nation = nationSlug(rel);
  if (ctx?.further) { const late = body.split(/\r?\n/).filter((l) => new RegExp(`\\b${ctx.further}\\b`).test(l) && /project/i.test(l)); if (late.length) return late.map((l) => [`${ctx.further} figure in a download that ends before it`, l]); }
  if (!ctx || (!slug && !nation)) return [];
  const out = [], say = (rule, text) => out.push([rule, text]), lines = body.split(/\r?\n/).filter(Boolean), split = (l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replaceAll('""', '"'));
  const head = split(lines[0]), area = ctx.areas.get(slug ?? nation), total = nation ? ctx.totals[NATION_PAGE[nation]] : null, noRange = !!nation || scottishOrNorthernIrish.has(slug);
  for (const line of lines.slice(1)) {
    const cells = split(line), get = (...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return cells[i]; } return ''; };
    const measure = get('measure'), year = get('year', 'period').match(/20[3-9]1/)?.[0], isProjection = /project/i.test(measure);
    if (!isProjection) continue;
    const range = /range=([^;,"]+)/.exec(line)?.[1], level = /level=([^;,"]+)/.exec(line)?.[1], ranged = /_(?:low|high|range)\b|\brange\b/i.test(measure) || (range !== undefined && range !== 'none');
    if (noRange && (ranged || (level !== undefined && level !== 'none'))) say('range or level where there is none', line);
    if (year >= '2051' && ranged) say('range for 2051 or later', line);
    const category = get('group', 'category').replaceAll('_', ' ');
    if (nation && nation !== 'scotland' && /white british/i.test(line)) say('White British for the UK, Great Britain or Northern Ireland', line);
    if (!year) continue;
    if (/share/i.test(measure) && (nation ? nation !== 'northern-ireland' : area?.code.startsWith('S')) && untestedGroup(groupIn(category), (nation ? total : area)?.noFigure) && !NOT_TESTED.test(line)) say('Mixed or Other without "Not tested in Scotland"', line);
    const role = /same_number/.test(measure) || /same-number/.test(line) ? 'second' : 'published';
    if (total?.[role]?.years[year]?.complete === false && !/areas shown/i.test(line)) say(`${year} total is not complete and the row does not say "the areas shown"`, line);
    if (area?.stopped.some((f) => f.role === role && f.year === year) && /ethnic|share|group/i.test(measure) && groupIn(category)) say('stopped figure', line);
  }
  return out;
}
