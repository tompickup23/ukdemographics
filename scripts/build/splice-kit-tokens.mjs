#!/usr/bin/env node
// Splices the Estate Kit's token block and alias block for this site into
// src/styles/global.css, from the vendored copy (src/vendor/estate-kit, written by the
// kit's scripts/vendor.mjs and held to its VERSION file by verify-vendor.mjs).
//
// The token block, generated/sites/ukdemographics.css, replaces everything from
// `/* estate-tokens:start` to `/* estate-tokens:end */`. The alias block,
// generated/aliases/ukdemographics.css, which maps the legacy names the stylesheet and
// templates still read, sits directly below it and is replaced from
// `/* estate-aliases:start` to `/* estate-aliases:end */` (added on the first run). The
// three font imports stay above the token block, because an @import must come before
// every rule. The method is the kit's (CHANGELOG "Adopting 0.10.1") and UK Council
// Tax's scripts/apply-brand.py.
//
// Refuses to write when:
//   * either kit file does not carry its markers, or holds an @import;
//   * an @import sits below the start of the token block;
//   * an alias block sits anywhere but directly below the token block, or has lost its
//     end marker;
//   * any custom property name defined before the splice is missing after it.
//
//   node scripts/build/splice-kit-tokens.mjs           # splice and write
//   node scripts/build/splice-kit-tokens.mjs --check   # exit 1 if the file is not current
//
// `npm run build` runs the check before building (prebuild), so a refresh of the
// vendored copy that is not spliced in stops the build.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const KIT = join(ROOT, "src/vendor/estate-kit");
export const CSS_PATH = join(ROOT, "src/styles/global.css");
export const TOKENS_PATH = join(KIT, "generated/sites/ukdemographics.css");
export const ALIASES_PATH = join(KIT, "generated/aliases/ukdemographics.css");

const START = "/* estate-tokens:start";
const END = "/* estate-tokens:end */";
const ALIAS_START = "/* estate-aliases:start";
const ALIAS_END = "/* estate-aliases:end */";
const NAME = /(--[a-z0-9-]+)\s*:/g;

/** Every custom property name a stylesheet defines. */
export const names = (css) => new Set([...css.matchAll(NAME)].map((m) => m[1]));

function marked(text, start, end, label) {
  const block = text.trim();
  if (!block.startsWith(start) || !block.endsWith(end)) throw new Error(`the kit ${label} file does not carry its markers`);
  if (block.includes("@import")) throw new Error(`the kit ${label} file holds an @import; it cannot sit below the font imports`);
  return block;
}

/**
 * The stylesheet with the kit's blocks spliced in. Throws with the reason when it refuses.
 * @param {string} css the current global.css
 * @param {string} tokens the kit's token block
 * @param {string} aliases the kit's alias block
 */
export function splice(css, tokens, aliases) {
  const block = marked(tokens, START, END, "token");
  const alias = marked(aliases, ALIAS_START, ALIAS_END, "alias");
  const start = css.indexOf(START);
  const endAt = css.indexOf(END);
  if (start < 0 || endAt < start) throw new Error("src/styles/global.css has no estate-tokens block");
  const end = endAt + END.length;
  if (css.slice(start).includes("@import")) throw new Error("an @import sits below the token block; move it above /* estate-tokens:start");
  if (css.slice(0, end).includes(ALIAS_START)) throw new Error("an alias block sits above /* estate-tokens:end */; move it directly below");
  let rest = css.slice(end);
  const aliasAt = rest.indexOf(ALIAS_START);
  if (aliasAt >= 0) {
    if (rest.slice(0, aliasAt).trim()) throw new Error("the alias block is not directly below /* estate-tokens:end */");
    const aliasEnd = rest.indexOf(ALIAS_END, aliasAt);
    if (aliasEnd < 0) throw new Error("the alias block has no /* estate-aliases:end */ marker");
    rest = rest.slice(aliasEnd + ALIAS_END.length);
  }
  const after = `${css.slice(0, start)}${block}\n\n${alias}\n\n${rest.replace(/^\s+/, "")}`;
  const kept = names(after);
  const lost = [...names(css)].filter((n) => !kept.has(n)).sort();
  if (lost.length) throw new Error(`custom properties lost in the splice: ${lost.join(" ")}; define them below /* estate-aliases:end */, or stop`);
  return after;
}

function main() {
  const check = process.argv.includes("--check");
  const css = readFileSync(CSS_PATH, "utf8");
  let after;
  try {
    after = splice(css, readFileSync(TOKENS_PATH, "utf8"), readFileSync(ALIASES_PATH, "utf8"));
  } catch (error) {
    console.error(`splice-kit-tokens: ${error.message}`);
    return 1;
  }
  if (check) {
    if (after !== css) {
      console.error("src/styles/global.css does not hold the vendored kit's token and alias blocks; run node scripts/build/splice-kit-tokens.mjs");
      return 1;
    }
    console.log("Estate Kit token and alias blocks in src/styles/global.css match the vendored copy.");
    return 0;
  }
  writeFileSync(CSS_PATH, after);
  console.log("Spliced the Estate Kit token and alias blocks into src/styles/global.css; no name lost.");
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
