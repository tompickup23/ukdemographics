/**
 * Path options for the model scripts that used to read and write fixed paths.
 *
 *   const SITE_OUTPUT = pathFlag("--file", "src/data/live/ethnic-projections.json");
 *
 * With the flag absent the default is resolved exactly as the script resolved
 * its fixed path before (path.resolve against the working directory), so a run
 * with no flags reads and writes what it always did. The v8.1 candidate run
 * (scripts/model/run_v81.mjs) passes these flags so that nothing under
 * src/data/live is written.
 */
import path from "node:path";

export function pathFlag(name, fallback, argv = process.argv.slice(2)) {
  const i = argv.indexOf(name);
  if (i === -1) return path.resolve(fallback);
  const value = argv[i + 1];
  if (!value || value.startsWith("--")) {
    console.error(`${name} needs a path`);
    process.exit(2);
  }
  return path.resolve(value);
}
