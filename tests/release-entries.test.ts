/**
 * The release diary keeps one entry per module under src/lib/release-entries/, so two
 * branches that each add an entry never touch the same file. These tests hold the file
 * names to the rule the order depends on: <date>-<nn>-<slug>.ts, where <date> is the
 * entry's own date and <nn> orders entries that share a date (the higher number first).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RELEASES, RELEASE_ENTRY_FILES } from "../src/lib/releases";

const DIR = path.resolve("src/lib/release-entries");
const NAME = /^(\d{4}-\d{2}-\d{2})-(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.ts$/;

describe("release entries, one module each", () => {
  const files = fs.readdirSync(DIR).sort();

  it("loads every file in the folder, and nothing else", () => {
    expect(files.length).toBeGreaterThan(0);
    expect(RELEASES.length).toBe(files.length);
    expect([...RELEASE_ENTRY_FILES.values()].sort()).toEqual(files);
  });

  it("names every file <date>-<nn>-<slug>.ts with the entry's own date", () => {
    for (const [entry, file] of RELEASE_ENTRY_FILES) {
      const m = NAME.exec(file);
      expect(m, `${file} does not follow <date>-<nn>-<slug>.ts`).not.toBeNull();
      expect(m![1], `${file} is named for ${m![1]} but its entry is dated ${entry.date}`).toBe(entry.date);
    }
  });

  it("gives entries that share a date different numbers", () => {
    const keys = files.map((f) => f.slice(0, 13));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("holds one default export per file and no other export", () => {
    for (const file of files) {
      const text = fs.readFileSync(path.join(DIR, file), "utf8");
      expect(text.match(/^export /gm), file).toEqual(["export "]);
      expect(text, file).toMatch(/^export default entry;$/m);
    }
  });

  it("lists entries newest first, and by file name, highest first, within a date", () => {
    for (let i = 1; i < RELEASES.length; i++) {
      const a = RELEASES[i - 1];
      const b = RELEASES[i];
      expect(a.date >= b.date).toBe(true);
      if (a.date === b.date) expect(RELEASE_ENTRY_FILES.get(a)! > RELEASE_ENTRY_FILES.get(b)!).toBe(true);
    }
  });
});
