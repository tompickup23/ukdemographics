// The sitemap dates the council population pyramid pages by
// src/data/lookups/council-pyramid-pages.json, not by the last commit to the shared
// pyramid code, so that a change to that code which leaves these pages as they were
// (the UK observed layer, PR 214) does not move 318 lastmod dates and resubmit them
// to IndexNow. This check holds the date to the output: it fingerprints what each
// built page says (title, description, JSON-LD and <main>, leaving out the header,
// footer and image tags that site-wide changes or BUILD_OG alter) and fails when the
// fingerprint differs from the one recorded with the date.
//
//   node scripts/check/council-pyramid-revision.mjs           check, after a build
//   node scripts/check/council-pyramid-revision.mjs --update  record today's date and the new fingerprint
import fs from "node:fs";
import { createHash } from "node:crypto";

const RECORD = "src/data/lookups/council-pyramid-pages.json";
const record = JSON.parse(fs.readFileSync(RECORD, "utf8"));
const councils = Object.keys(JSON.parse(fs.readFileSync("src/data/live/age-pyramids.json", "utf8")).areas).length;

// A council pyramid page sits below its council's profile; the UK, Great Britain, Scotland
// and Northern Ireland pyramids have no page above them, so they are not counted here.
// The 43 councils of Scotland and Northern Ireland (age-pyramids-uk.json) have pages of
// their own, dated by the sitemap from their own code, so they are left out too: the
// fingerprint covers the councils of England and Wales only. Their slugs follow
// slugifyAreaName() in src/lib/site.ts.
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const ukCouncilSlugs = new Set(
  Object.values(JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8")).areas).map((a) => slugify(a.name))
);
const pages = fs.readdirSync("dist/places", { withFileTypes: true })
  .filter((e) => e.isDirectory() && !ukCouncilSlugs.has(e.name) && fs.existsSync(`dist/places/${e.name}/population-pyramid/index.html`) && fs.existsSync(`dist/places/${e.name}/index.html`))
  .map((e) => e.name)
  .sort();
if (pages.length !== councils) throw new Error(`found ${pages.length} council pyramid pages, expected ${councils} (one per council in age-pyramids.json)`);

const pick = (html, re, what, slug) => {
  const found = html.match(re);
  if (!found) throw new Error(`${slug}: no ${what}`);
  return found.join("\n");
};
// The copyright line in a page's JSON-LD carries the year of the build (BaseLayout.astro), so
// on 1 January it changes on every page with nothing a reader sees having changed. The year
// is left out of the fingerprint, so that a new year alone does not re-date these pages.
const withoutCopyrightYear = (jsonLd) => jsonLd.replace(/("copyrightNotice":"© ukdemographics\.co\.uk) \d{4}/g, "$1");
const hash = createHash("sha256");
for (const slug of pages) {
  const html = fs.readFileSync(`dist/places/${slug}/population-pyramid/index.html`, "utf8");
  hash.update(`/places/${slug}/population-pyramid/\n`);
  hash.update(pick(html, /<title>[\s\S]*?<\/title>/g, "title", slug));
  hash.update(pick(html, /<meta name="description"[^>]*>/g, "description", slug));
  hash.update(withoutCopyrightYear(pick(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "JSON-LD", slug)));
  hash.update(pick(html, /<main[\s\S]*?<\/main>/g, "main", slug));
}
const sha256 = hash.digest("hex");

if (process.argv.includes("--update")) {
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(RECORD, JSON.stringify({ ...record, revised: today, sha256 }, null, 2) + "\n");
  console.log(`${RECORD}: revised ${today}, ${pages.length} pages, sha256 ${sha256}`);
} else if (sha256 !== record.sha256) {
  throw new Error(
    `The ${pages.length} council pyramid pages changed, but ${RECORD} still dates them ${record.revised}.\n` +
    `If the change is meant, run: node scripts/check/council-pyramid-revision.mjs --update\n` +
    `(recorded ${record.sha256}, built ${sha256})`
  );
} else {
  console.log(`council pyramid pages: ${pages.length} pages unchanged since ${record.revised}.`);
}
