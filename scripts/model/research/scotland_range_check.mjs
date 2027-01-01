#!/usr/bin/env node
/**
 * What ranges built from Scotland's own 32 back-test errors would be. Reads the committed
 * record of the one scored run and runs no model. Writes nothing.
 * For docs/model/SCOTLAND_FORECAST_PROPOSAL.md. Working figures, not for publication.
 *
 *   node scripts/model/research/scotland_range_check.mjs
 *
 * The recipe is London's (docs/model/RANGES.md): score = miss / (change in share 2001 to
 * 2011 + the middle change), and q is the k-th smallest score, k = ceil(33 x 0.8) = 27.
 */
import { readFileSync } from "node:fs";
import { conformalUpperStrict, median } from "../lib/error-bands.mjs";
import { scottishCouncils } from "../lib/scotland-councils.mjs";
const names = scottishCouncils(), rows = JSON.parse(readFileSync("docs/model/scotland-back-test-2026-12-31.json", "utf8")).runs.capped.corrected.areas;
const cal = JSON.parse(readFileSync("src/data/live/ethnic-projections.json", "utf8")).rangesMeta.calibration.rest;
const row = (...c) => console.log(`| ${c.join(" | ")} |`), head = (...c) => { row(...c); row(...c.map(() => "---")); };
const change = (r, g) => Math.abs(r.start.share2011[g] - r.start.share2001[g]);
const rule = (train, g) => { const o = median(train.map((r) => change(r, g))); return { o, q: conformalUpperStrict(train.map((r) => Math.abs(r.error[g]) / (change(r, g) + o)), 0.8) }; };
const half = (r, g, { q, o }) => q * (change(r, g) + o), inside = (test, g, k) => test.filter((r) => Math.abs(r.error[g]) <= half(r, g, k) + 1e-9).length;
const bySize = [...rows].sort((a, b) => b.total.counted - a.total.counted), big = bySize.slice(0, 16), small = bySize.slice(16);
const n2 = (v) => v.toFixed(2);
console.log(`Largest 16: ${big.map((r) => names.get(r.code)).join(", ")}\n`);
head("Group", "Too low in", "Inside England and Wales range", "Inside own range (same councils)", "Leave one council out", "Largest 16 set it, smallest 16 inside", "Smallest 16 set it, largest 16 inside", "Middle half-width, England and Wales rule", "own rule", "own half-width / 2011 share, middle", "own range reaches nought");
for (const g of ["white_british", "white_other", "asian", "black", "mixed", "other"]) {
  const own = rule(rows, g), ew = { q: cal[g].q, o: cal[g].backTestOffset };
  const loo = rows.filter((r) => inside([r], g, rule(rows.filter((x) => x !== r), g))).length;
  row(g, rows.filter((r) => r.error[g] < 0).length, inside(rows, g, ew), inside(rows, g, own), loo, `${inside(small, g, rule(big, g))} of 16`, `${inside(big, g, rule(small, g))} of 16`,
    n2(median(rows.map((r) => half(r, g, ew)))), n2(median(rows.map((r) => half(r, g, own)))), n2(median(rows.map((r) => half(r, g, own) / r.start.share2011[g]))), rows.filter((r) => r.predicted[g] - half(r, g, own) <= 0).length);
}
// How often a range set at the 27th of 32 really holds, over all the sets of 32 that could have been drawn: Beta(27, 6).
let seed = 1; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draws = Array.from({ length: 20000 }, () => Array.from({ length: 32 }, rnd).sort((a, b) => a - b)[26]).sort((a, b) => a - b);
console.log(`\nTrue rate of a range set at the 27th of 32 misses, if councils were alike and independent: 95 in 100 such ranges hold between ${(100 * draws[500]).toFixed(0)} and ${(100 * draws[19500]).toFixed(0)} per cent.`);
