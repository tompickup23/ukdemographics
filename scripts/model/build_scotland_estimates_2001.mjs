/**
 * Write data/model/nations/scotland/backtest/estimates_2001.json (not in git) from the held
 * PHS copy of NRS's council mid-year estimates.
 *
 *   node scripts/model/build_scotland_estimates_2001.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest } from "./lib/inputs.mjs";
import { estimates2001File, loadPhsEstimates, PHS_ESTIMATES_INPUT_ID } from "./lib/scotland-estimates.mjs";

const manifest = loadManifest();
const input = manifest.inputs.find((i) => i.id === PHS_ESTIMATES_INPUT_ID);
const out = estimates2001File(loadPhsEstimates(2001, manifest), { input });
const file = path.resolve("data/model/nations/scotland/backtest/estimates_2001.json");
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out) + "\n");
const persons = Object.values(out.areas).reduce((t, a) => t + [...a.M, ...a.F].reduce((s, v) => s + v, 0), 0);
console.log(`wrote ${file}: ${Object.keys(out.areas).length} councils, ${persons} persons`);
