/**
 * The second calculation behind publish_uk.mjs: every share, folded group, stopped year,
 * reason, weight and total of the three release files, worked out again from the run's people,
 * the census tables and the control totals.
 *
 * It imports nothing from build_uk_projections.mjs, annotate_withheld_years.mjs or
 * horizon-design.mjs, so a mistake there does not repeat itself here. The limits are passed in.
 */
const UK4 = ["asian", "black", "mixed", "other"], TESTED = ["white_other", ...UK4];
const EW = { WBI: "white_british", WIR: "white_other", WGT: "white_other", WRO: "white_other", WHO: "white_other", IND: "asian", PAK: "asian", BAN: "asian", CHI: "asian", OAS: "asian", BAF: "black", BCA: "black", OBL: "black", MWA: "mixed", MWF: "mixed", MWC: "mixed", MOM: "mixed", ARB: "other", OOT: "other" };
const FLOOR = 1000;
const plus = (o, g, n) => { o[g] = (o[g] ?? 0) + n; };
const total = (o) => { let t = 0; for (const k in o) t += o[k]; return t; };
const pct = (o) => { const t = total(o), out = {}; for (const k in o) out[k] = Math.round((o[k] / t) * 10000) / 100; return out; };
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Equal key by key, whatever the order. */
export function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => Object.hasOwn(b, x) && same(a[x], b[x]));
}

function group(eth, map) { const out = {}; for (const c in eth) { if (!map[c]) throw new Error(`no group for ${c}`); plus(out, map[c], eth[c]); } return out; }
const whole = (p) => { const out = {}; for (const g in p) plus(out, g.startsWith("white") ? "white" : g, p[g]); return out; };
const rounded = (p) => { const out = {}; for (const g in p) out[g] = Math.round(p[g]); return out; };
const inLine = (p, line) => { const out = {}; for (const g in p) plus(out, line.includes(g) ? "all_other" : g, p[g]); return out; };

/** The groups in one line: fewer than 1,000 people, or none given by decision, and never one alone. */
function lineOf(counts, decided) {
  const line = Object.keys(counts).filter((g) => counts[g] < FLOOR || decided.includes(g));
  if (line.length === 1) {
    let next = null;
    for (const g in counts) if (g !== line[0] && (next === null || counts[g] < counts[next])) next = g;
    line.push(next);
  }
  return line;
}

/** The stopped years and reasons of one forecast. */
function stopsOf(shares, start, limits, Y) {
  const why = [];
  for (const y of Y) for (const g of TESTED) {
    const now = shares[y][g], base = shares[2021][g];
    if (now === undefined) continue;
    if (now >= limits.ceilingPct && now >= limits.multiple * base) why.push({ year: +y, group: g, test: "quarter", multiple: +(now / base).toFixed(4), limit: null });
    const before = shares[+y - 20]?.[g];
    if (+y === 2031 || start[g] < FLOOR || !(before > 0)) continue;
    let limit; limits.startingSharePct.forEach((s, i) => { if (before >= s) limit = limits.byGroup[g][i]; });
    if (+(now / before).toFixed(4) > limit) why.push({ year: +y, group: g, test: "counted-growth", multiple: +(now / before).toFixed(4), limit });
  }
  const first = why.length ? Math.min(...why.map((w) => w.year)) : null;
  return { years: first === null ? [] : Y.map(Number).filter((y) => y >= first), first, why };
}

/**
 * The further year, from the runs made to it. Every count to the last year must be the run's own;
 * each council must keep its share of its nation by sex and age after that year; and the
 * councils stopped, those with neither figure and the three totals are found again.
 */
function furtherAgain({ further, areas, runs, site, uk, aliases, limits, Y, say }) {
  const y = String(further.year), last = String(further.after), all = [...Y, y], councils = [], own = runs.englandWales;
  for (const [raw, made] of Object.entries(further.published.areas)) {
    const code = aliases[raw] ?? raw, people = {}, stopped = {}, record = site.areas[code];
    if (!record) { say(`${code}: a forecast to ${y} and no record`); continue; }
    for (const [role, source, before] of [["published", made, own.published.areas[raw]], ["second", further.second.areas[raw], own.second.areas[raw]]]) {
      for (const k of Y) if (!same(source[k].eth, before?.[k]?.eth)) say(`${code} ${k}: the ${role} forecast to ${y} is not the run's`);
      const shares = Object.fromEntries(all.map((k) => [k, pct(group(source[k].eth, EW))]));
      people[role] = group(source[y].eth, EW);
      stopped[role] = stopsOf({ 2021: record.current.groups, ...shares }, record.current.groups_absolute, limits, all).years.includes(+y);
    }
    councils.push({ code, nation: code[0], people, stopped });
  }
  if (councils.length !== areas.filter((a) => /^[EW]/.test(a.code)).length) say(`${y}: ${councils.length} councils were forecast`);

  for (const [nation, name, id] of [["E", "England", "E92000001"], ["W", "Wales", "W92000004"]]) {
    const mine = Object.entries(further.controls.areas).filter(([c]) => c[0] === nation), held = further.national.nations[name];
    const people = mine.reduce((t, [, a]) => t + total(a.M[y]) + total(a.F[y]), 0);
    if (!(Math.abs(people - further.ons[id][y]) <= 1)) say(`${name} ${y}: the control totals add up to ${people.toFixed(1)} and ONS has ${further.ons[id][y]}`);
    for (const [c, a] of mine) {
      const before = own.controls.areas[c] ?? own.controls.areas[aliases[c] ?? c];
      for (const s of ["M", "F"]) a[s][y].forEach((v, x) => {
        if (a[s][last][x] !== before[s][last][x]) say(`${c} ${s} ${x}: the ${last} control total is not the run's`);
        // Both cells are kept to a thousandth of a person, so the ratio can carry that rounding with it.
        const ratio = held[s][y][x] / held[s][last][x];
        if (!(Math.abs(v - a[s][last][x] * ratio) <= 0.0006 * (1 + ratio))) say(`${c} ${s} ${x}: does not keep its ${last} share of ${name} in ${y}`);
      });
    }
  }

  for (const code of further.codes) for (const role of ["published", "second"]) {
    const mine = councils.filter((c) => code === "K04000001" || c.nation === code[0]), sums = {}, got = uk.totals[code]?.[role]?.years[y];
    for (const c of mine) for (const [g, n] of Object.entries(c.people[role === "second" || c.stopped.published ? "second" : "published"])) plus(sums, g, n);
    const want = {
      groups: pct(sums), complete: true, areasShown: mine.length, areasInTotal: mine.length, populationShownPct: 100,
      filledFromSecond: role === "second" ? [] : mine.filter((c) => c.stopped.published).map((c) => c.code).sort(),
      neitherFigure: mine.filter((c) => c.stopped.second && (role === "second" || c.stopped.published)).map((c) => c.code).sort(),
    };
    if (!same(got, want)) say(`${code} ${y}: the ${role} total is not the one found again`);
  }
}

const reasonKey = (r) => `${r.year} ${r.group} ${r.test} ${r.limit} ${r.multiple.toFixed(3)}`;

/**
 * @param {object} x
 * @param {object} x.files     the three release files, by name
 * @param {object} x.runs      { englandWales, scotland|null, northernIreland }, each { published, second, controls }
 * @param {object} x.census    by nation code: { year, labels, areas: { [code]: { counts } } }
 * @param {object} x.ons       people by nation code and year
 * @param {object} x.expected  number of areas by nation code
 * @param {object} x.aliases   area codes to the ones the files use
 * @param {object} x.limits    { ceilingPct, multiple, startingSharePct, byGroup, through }
 * @param {number[]} x.years    the projected years
 * @param {object} [x.further]  the step past the last year for some totals: { year, after, codes, published, second, controls, national, ons }
 * @returns {string[]} every difference
 */
export function recheck({ files, runs, census, ons, expected, aliases, limits, years, further = null }) {
  const Y = years.map(String), late = years.filter((y) => y > limits.through);
  if (late.length) return [`${late.join(", ")}: no limit is approved for a year after ${limits.through}`];
  const out = [], say = (m) => out.push(m);
  const site = files["ethnic-projections.json"], second = files["projections-second.json"], uk = files["uk-projections.json"];
  const areas = [];
  const load = (run, mapOf, nationOf, yearsOf, decided) => {
    const map = mapOf(run.published);
    for (const [raw, years] of Object.entries(yearsOf(run.published))) {
      const code = aliases[raw] ?? raw, people = {}, control = run.controls.areas[raw] ?? run.controls.areas[code];
      for (const [role, source] of [["published", years], ["second", yearsOf(run.second)[raw]]]) people[role] = Object.fromEntries(["2021", ...Y].map((y) => [y, group(source[y].eth, map)]));
      const weight = Object.fromEntries(Y.map((y) => [y, control ? total(control.M[y]) + total(control.F[y]) : NaN]));
      areas.push({ code, nation: nationOf(code), people, weight, decided });
    }
  };
  load(runs.englandWales, () => EW, (c) => (c[0] === "W" ? "W92000004" : "E92000001"), (d) => d.areas, []);
  const listed = (d) => Object.fromEntries(d.groups.map((g) => [g.code, g.broad]));
  const decidedInScotland = runs.scotland?.published.treatment?.noFigure ?? [];
  if (runs.scotland) load(runs.scotland, listed, () => "S92000003", (d) => d.workings.areas, decidedInScotland);
  load(runs.northernIreland, listed, () => "N92000002", (d) => d.workings.areas, []);

  for (const a of areas) {
    const ew = a.nation[0] === "E" || a.nation[0] === "W", record = ew ? site.areas[a.code] : uk.areas[a.code], other = second.areas[a.code];
    if (!record || !other) { say(`${a.code}: a forecast was made and there is no record of it`); continue; }
    const filed = ew ? record : record.published;
    let start = a.people.published[2021], base = pct(start);
    if (ew) { start = record.current.groups_absolute; base = record.current.groups; a.line = []; } else {
      const from = (a.code[0] === "S" ? runs.scotland : runs.northernIreland).published.groups, c = census[a.nation], counts = {};
      for (const g of from) for (const l of g.from[c.year]) plus(counts, g.broad, c.areas[a.code].counts[c.labels.findIndex((x) => squash(x) === squash(l))]);
      a.line = lineOf(counts, a.decided);
      if (!same([...a.line].sort(), [...record.noFigure].sort())) say(`${a.code}: the groups with no figure are ${a.line.join(", ") || "none"} and the file says ${record.noFigure.join(", ") || "none"}`);
      if (!same(pct(inLine(counts, a.line)), record.census.groups)) say(`${a.code}: the census shares are not the published counts`);
      if (!same(rounded(inLine(counts, a.line)), record.census.groups_absolute)) say(`${a.code}: the census counts are not the published ones`);
      if (record.census.total_population !== c.areas[a.code].total) say(`${a.code}: the census total is not the published one`);
      // Where the base is the census itself, the counts shown are the published ones. The run starts from
      // tables by age, which NISRA's own noise leaves a few people apart, so only the shares are held to it.
      const shown = record.base2021.basis === "census" ? counts : start;
      if (!same(rounded(inLine(shown, a.line)), record.base2021.groups_absolute)) say(`${a.code}: the 2021 counts are not the ${record.base2021.basis === "census" ? "published ones" : "run's"}`);
      if (!same(pct(inLine(start, a.line)), record.base2021.groups)) say(`${a.code}: the mid-2021 base is not the run's`);
    }
    a.stop = {};
    for (const [role, f] of [["published", filed], ["second", other]]) {
      const shares = Object.fromEntries(Y.map((y) => [y, pct(a.people[role][y])]));
      for (const y of Y) if (!same(pct(inLine(a.people[role][y], a.line)), f.projections[y])) say(`${a.code} ${y}: the ${role} shares are not the run's people`);
      const s = stopsOf({ 2021: base, ...shares }, start, limits, Y);
      a.stop[role] = s.years;
      if (!same(s.years, f.withheldYears)) say(`${a.code}: the ${role} figure stops in ${s.years.join(", ") || "no year"} and the file says ${f.withheldYears.join(", ") || "no year"}`);
      const w = f.withheldBecause;
      if (!!w !== s.years.length > 0) say(`${a.code}: the ${role} figure ${w ? "gives a reason and is not stopped" : "is stopped with no reason"}`);
      else if (w) {
        if (w.firstYear !== s.first || !same([...w.groups].sort(), [...new Set(s.why.filter((r) => r.year === s.first).map((r) => r.group))].sort())) say(`${a.code}: the ${role} figure's first year or groups are wrong`);
        if (!same((w.reasons ?? []).map(reasonKey).sort(), s.why.map(reasonKey).sort())) say(`${a.code}: the ${role} figure's reasons are not the ones found again`);
      }
    }
    for (const y of Y) if (!(Math.abs(a.weight[y] - (uk.weights[a.code]?.[y] ?? NaN)) <= 0.01)) say(`${a.code} ${y}: the weight is not the control total`);
  }
  for (const c of Object.keys(uk.weights)) if (!areas.some((a) => a.code === c)) say(`${c}: a weight with no forecast`);

  if (further) furtherAgain({ further, areas, runs, site, uk, aliases, limits, Y, say });

  const parts = { K02000001: "EWSN", K03000001: "EWS", K04000001: "EW", E92000001: "E", W92000004: "W", S92000003: "S" };
  for (const [code, letters] of Object.entries(parts)) {
    const t = uk.totals[code], five = code === "K02000001" || code === "K03000001";
    if (!t) { say(`${code}: no total`); continue; }
    const mine = areas.filter((a) => letters.includes(a.nation[0])), nations = Object.keys(expected).filter((n) => letters.includes(n[0]));
    const all = nations.reduce((n, k) => n + expected[k], 0), people = (a, role, y) => (five ? whole(a.people[role][y]) : a.people[role][y]);
    const decided = [...new Set([...(letters.includes("S") ? decidedInScotland : []), ...(letters.includes("N") ? mine.filter((a) => a.nation[0] === "N").flatMap((a) => a.line) : [])])];
    let line = [];
    if (decided.length) {
      const base = {}; for (const a of mine) for (const [g, n] of Object.entries(people(a, "published", "2021"))) plus(base, g, n);
      line = [...decided];
      if (line.length === 1) line.push(Object.keys(base).filter((g) => g !== line[0]).sort((x, y) => base[x] - base[y])[0]);
    }
    for (const role of ["published", "second"]) for (const y of Y) {
      const got = t[role]?.years[y], sums = {}, filled = [];
      let n = 0, weight = 0;
      for (const a of mine) {
        let use = a.stop?.[role]?.includes(+y) ? null : role;
        if (!use && role === "published" && !a.stop?.second?.includes(+y)) { use = "second"; filled.push(a.code); }
        if (!use) continue;
        n++; weight += a.weight[y];
        for (const [g, v] of Object.entries(people(a, use, y))) plus(sums, g, v);
      }
      if (!n) { if (got) say(`${code} ${y}: a ${role} total with no area in it`); continue; }
      const shownPct = n === all ? 100 : Math.round((weight / nations.reduce((s, k) => s + ons[k][y], 0)) * 10000) / 100;
      if (!got) say(`${code} ${y}: no ${role} total`);
      else if (!same(got.groups, pct(inLine(sums, line))) || got.complete !== (n === all) || got.areasShown !== n || got.areasInTotal !== all || got.populationShownPct !== shownPct || !same(got.filledFromSecond, filled.sort())) say(`${code} ${y}: the ${role} total is not the one found again`);
    }
  }
  return out;
}
