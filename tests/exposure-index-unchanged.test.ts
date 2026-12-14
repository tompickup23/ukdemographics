import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import rawProjections from "../src/data/live/ethnic-projections.json";

// Taking the country of birth projection off the pages (December 2026) must not move the
// exposure index. Its fifth component reads impactProjections.housingDemand.foreignBornGrowthPp,
// the same trend carried forward; the pages now describe it as that, and the scores stay as
// published until the owner decides whether to drop or replace the component.
// The hash is fiscal-resilience.json at main d19d490. A deliberate rebuild of the index
// changes it here, in the same PR, with the reason.
const PUBLISHED_SHA256 = "fb23a5c7d75ce6fb401d52b7e0d01862bf59d811edf41c4c2f1e619abf8f7259";

describe("exposure index", () => {
  it("publishes byte-identical scores and bands", () => {
    const sha = createHash("sha256").update(readFileSync("src/data/live/fiscal-resilience.json")).digest("hex");
    expect(sha).toBe(PUBLISHED_SHA256);
  });

  it("keeps the input its foreign-born component is built from", () => {
    // If a rebuild dropped this field, generate_national_dashboards.mjs would score the
    // component 0 for every council and silently lower every score.
    const areas = (rawProjections as any).areas as Record<string, any>;
    const held = Object.values(areas).filter((a) => typeof a.impactProjections?.housingDemand?.foreignBornGrowthPp === "number");
    expect(held.length).toBe(318);
  });
});
