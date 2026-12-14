/**
 * MODEL_CANDIDATE names a model candidate folder (the output of `npm run model:v81`,
 * default data/model/v81, git-ignored), so a build can draw flagged features from a
 * candidate run before it is published. It is read only where a feature flag is on:
 * the scenario explorer (SCENARIO_EXPLORER=1, src/lib/projection-scenarios.ts) and
 * projected map years (MAPS_PROJECTIONS=1, src/lib/map/indicators.ts). A default build
 * never reads it.
 *
 * Candidate numbers are scratch: a build with MODEL_CANDIDATE set is for checking, never
 * for deploying, and every surface that reads one says so on the page.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const MODEL_CANDIDATE_ENV = "MODEL_CANDIDATE";

/** The candidate folder, resolved, or null when none is named. */
export function candidateDir(): string | null {
  const v = process.env[MODEL_CANDIDATE_ENV];
  return v ? path.resolve(v) : null;
}

/**
 * A file in the candidate's live/ folder (the files a publishing run would copy into
 * src/data/live). Throws if the folder is named and the file is not there.
 */
export function candidateLiveFile(name: string): string | null {
  const dir = candidateDir();
  if (!dir) return null;
  const file = path.join(dir, "live", name);
  if (!existsSync(file)) throw new Error(`${MODEL_CANDIDATE_ENV}=${process.env[MODEL_CANDIDATE_ENV]}: ${file} not found. Run npm run model:v81 first.`);
  return file;
}

const cache = new Map<string, unknown>();
export function readJsonOnce<T>(file: string): T {
  if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(file, "utf8")));
  return cache.get(file) as T;
}
