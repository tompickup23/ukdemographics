// The growth study's rules are written into two programs: the back-test script and
// the engine the forecasts run on. Here both are run on the same decade for every
// variant and have to agree in all 318 councils. Skipped without the held inputs (CI).
import { describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { VARIANTS } from "../scripts/model/lib/growth-variants.mjs";
import { ENGLAND_AND_WALES } from "../scripts/model/lib/nation-config.mjs";
import { backTest } from "../scripts/model/lib/nation-run.mjs";
import { PUBLISHED_SETTINGS } from "../scripts/model/run_nation.mjs";
import { groupList, haveHeld, HELD, load } from "./held-census.mjs";

describe.skipIf(!haveHeld)("England and Wales through both programs", () => {
  it("agrees with the back-test script on every growth variant, council by council", async () => {
    const { start, base, actual } = load();
    const nation = { ...ENGLAND_AND_WALES, roundCells: false, zeroBirthRatioIsMissing: false };
    const script = (v) => new Promise((ok, no) => execFile(process.execPath, ["scripts/model/validate_out_of_sample.mjs", "--countries", "E,W", "--successors", "on", "--actual", HELD.base, "--cap-mode", "age-sex", "--json",
      ...(v.movement === "ratio" ? [] : ["--ratio-mode", v.movement]), "--births", v.births, "--growth-detail"], { maxBuffer: 2 ** 27 }, (e, out) => (e ? no(e) : ok(JSON.parse(out)))));
    const names = Object.keys(VARIANTS).filter((k) => k !== "RO");
    const written = await Promise.all(names.map((k) => script(VARIANTS[k])));
    names.forEach((k, i) => {
      const run = backTest({ nation, start, base, actual, groupList, settings: PUBLISHED_SETTINGS, capMode: "age-sex", variant: VARIANTS[k] });
      const by = new Map(written[i].areas.map((r) => [r.code, r]));
      expect(run.areas).toHaveLength(318);
      expect(Math.max(...run.areas.flatMap((r) => Object.keys(r.error).map((g) => Math.abs(r.error[g] - by.get(r.code).error[g])))), k).toBeLessThan(0.0101); // both are rounded to 0.01
      // The Mixed children aged 0 to 9 that the rule for the next model version reads (next-version-rule.mjs).
      for (const key of ["counted2011", "projected2021", "counted2021"]) expect(Math.max(...run.areas.map((r) => Math.abs(r.mixedChildren[key] - by.get(r.code).growth.mixedChildren[key]))), `${k} ${key}`).toBeLessThan(0.01);
    });
  }, 600_000);
});
