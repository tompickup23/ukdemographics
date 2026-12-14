/**
 * Hub and static pages are dated in the sitemap by their own file, the data they read and
 * their content modules (src/lib/static-page-sources.ts), never by the build date.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { getIndexableSitePaths } from "../src/lib/site";
import { pageDataFiles, staticPageSources } from "../src/lib/static-page-sources";

const STATIC = getIndexableSitePaths().filter((p) =>
  !/^\/(places|constituencies)\/.+\/$/.test(p) && !/^\/findings\/.+\/$/.test(p) && !/population-(pyramid|change)\/$/.test(p)
);

describe("static page sources", () => {
  it("finds the source file of every hub and static page", () => {
    for (const p of STATIC) {
      const files = staticPageSources(p);
      expect(files, p).not.toBeNull();
      for (const f of files!) expect(fs.existsSync(f), `${p}: ${f}`).toBe(true);
    }
  });

  it("follows data imports through a lib module", () => {
    expect(pageDataFiles("src/pages/national.astro")).toEqual(expect.arrayContaining([
      "src/data/live/nino-historical.json",
      "src/data/live/births-history-national.json",
      "src/data/live/ethnic-projections.json"
    ]));
  });

  it("dates every one from git history when history is there", () => {
    const shallow = execFileSync("git", ["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim();
    if (shallow !== "false") return;
    for (const p of STATIC) {
      const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...staticPageSources(p)!], { encoding: "utf8" }).trim();
      expect(date, p).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
