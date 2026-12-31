/**
 * Scotland's 32 council areas, from the area registry (src/data/lookups/area-registry.json),
 * and name matching for tables that give council names without codes.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export const SCOTLAND_CODE = "S92000003";

export function scottishCouncils(registry = path.resolve("src/data/lookups/area-registry.json")) {
  const { councils } = JSON.parse(readFileSync(registry, "utf8"));
  const out = new Map(
    Object.values(councils)
      .filter((c) => c.country === SCOTLAND_CODE)
      .map((c) => [c.code, c.name])
  );
  if (out.size !== 32) throw new Error(`area registry holds ${out.size} Scottish councils, not 32`);
  return out;
}

const key = (name) =>
  String(name).toLowerCase().replace(/&/g, "and").replace(/\bcity of\b|\bcity\b|\bcouncil\b/g, "").replace(/[^a-z]/g, "");

/** Older names and forms the census and NRS tables have used for the same councils. */
const OTHER_NAMES = { "Na h-Eileanan Siar": ["Eilean Siar", "Western Isles"], "City of Edinburgh": ["Edinburgh, City of"] };

/**
 * A function from a printed council name or code to the registry code, or null. Codes are
 * matched exactly: the S12 codes of Fife, Glasgow, Perth and Kinross and North Lanarkshire
 * changed in 2018 and 2019, so a table with older codes is matched by name instead.
 */
export function councilMatcher(councils = scottishCouncils()) {
  const byName = new Map();
  for (const [code, name] of councils) {
    byName.set(key(name), code);
    for (const other of OTHER_NAMES[name] ?? []) byName.set(key(other), code);
  }
  return (value) => {
    const v = String(value).trim();
    if (councils.has(v)) return v;
    return byName.get(key(v)) ?? null;
  };
}
