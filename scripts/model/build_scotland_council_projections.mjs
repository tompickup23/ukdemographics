/**
 * Write data/model/nations/scotland/council_projections.json (not in git) from the held
 * PHS copy of NRS's 2022-based council projections.
 *
 *   node scripts/model/build_scotland_council_projections.mjs [--out <file>]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadManifest } from "./lib/inputs.mjs";
import { councilProjectionsFile } from "./lib/scotland-council-projections-file.mjs";
import { scottishCouncils } from "./lib/scotland-councils.mjs";
import { loadPhsProjections, PHS_INPUT_ID } from "./lib/scotland-projections.mjs";

const manifest = loadManifest();
const input = manifest.inputs.find((i) => i.id === PHS_INPUT_ID);
const out = councilProjectionsFile(loadPhsProjections(manifest), { names: scottishCouncils(), input });
const at = process.argv.indexOf("--out");
const file = path.resolve(at > 0 ? process.argv[at + 1] : "data/model/nations/scotland/council_projections.json");
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out) + "\n");
console.log(`wrote ${file}: ${Object.keys(out.areas).length} councils, ${out.years[0]} to ${out.years.at(-1)}`);
