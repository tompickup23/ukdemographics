#!/usr/bin/env node
/**
 * Checks that every built page carries the site shell from BaseLayout.astro: the site
 * header, the primary navigation landmark, the menu button that opens the mobile
 * navigation, and the footer.
 *
 *   node scripts/check/site-shell.mjs [dist]
 *
 * Until December 2026 (R851) the national map at /maps/ used a layout of its own and
 * shipped with no header, menu, search or footer. This check fails the build if any page
 * does that again, whatever layout it uses. It reads every index.html and 404.html under
 * dist. A redirect stub (a page whose only job is a meta refresh to another address) is
 * skipped and counted. Makes no network request.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The parts of the shell, each with the pattern that finds it in built HTML. */
export const SHELL_PARTS = [
  ["site header", /<header\b[^>]*\bclass="[^"]*\bsite-header\b[^"]*"/],
  ["primary navigation", /<nav\b[^>]*\baria-label="Primary"/],
  ["mobile menu button", /<button\b[^>]*\bdata-mobile-menu-toggle\b/],
  ["mobile navigation", /<nav\b[^>]*\baria-label="Mobile navigation"/],
  ["footer", /<footer\b[^>]*\bclass="[^"]*\bfooter\b[^"]*"/]
];

const REDIRECT = /<meta\b[^>]*\bhttp-equiv="refresh"/i;

function pageFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pageFiles(full));
    else if (name === "index.html" || name === "404.html") out.push(full);
  }
  return out;
}

/** Whether a built page is a redirect stub: a meta refresh and no main content. */
export function isRedirectStub(html) {
  return REDIRECT.test(html) && !/<main\b/i.test(html);
}

/** The shell parts a built page lacks, in SHELL_PARTS order. */
export function missingParts(html) {
  return SHELL_PARTS.filter(([, pattern]) => !pattern.test(html)).map(([name]) => name);
}

export function checkDist(distDir) {
  const problems = [];
  let pages = 0;
  let redirects = 0;
  for (const file of pageFiles(distDir)) {
    const route = `/${relative(distDir, file).split(sep).join("/")}`.replace(/index\.html$/, "");
    const html = readFileSync(file, "utf8");
    if (isRedirectStub(html)) {
      redirects += 1;
      continue;
    }
    pages += 1;
    const missing = missingParts(html);
    if (missing.length) problems.push(`${route}: no ${missing.join(", no ")}`);
  }
  return { problems, pages, redirects };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] || "dist";
  const { problems, pages, redirects } = checkDist(dist);
  console.log(`site shell: ${pages} pages checked, ${redirects} redirect stubs skipped`);
  if (problems.length) {
    console.error(`${problems.length} pages without the site shell:\n  ${problems.slice(0, 50).join("\n  ")}`);
    process.exit(1);
  }
  console.log("site shell: every page has the header, primary and mobile navigation, and footer");
}
