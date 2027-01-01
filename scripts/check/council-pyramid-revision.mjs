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
//   node scripts/check/council-pyramid-revision.mjs --update  record today's date and the new fingerprint, where it changed
import fs from "node:fs";
import { createHash } from "node:crypto";

const RECORD = "src/data/lookups/council-pyramid-pages.json";
const councils = Object.keys(JSON.parse(fs.readFileSync("src/data/live/age-pyramids.json", "utf8")).areas).length;

// A council pyramid page sits below its council's profile; the UK, Great Britain, Scotland
// and Northern Ireland pyramids have no page above them, so they are not counted here.
// The 43 councils of Scotland and Northern Ireland (age-pyramids-uk.json) have pages of
// their own, in a second set below, so they are left out of this one: its fingerprint
// covers the councils of England and Wales only. Their slugs follow
// slugifyAreaName() in src/lib/site.ts.
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const ukCouncils = JSON.parse(fs.readFileSync("src/data/live/age-pyramids-uk.json", "utf8")).areas;
const ukCouncilSlugs = new Set(Object.values(ukCouncils).map((a) => slugify(a.name)));
const pages = fs.readdirSync("dist/places", { withFileTypes: true })
  .filter((e) => e.isDirectory() && !ukCouncilSlugs.has(e.name) && fs.existsSync(`dist/places/${e.name}/population-pyramid/index.html`) && fs.existsSync(`dist/places/${e.name}/index.html`))
  .map((e) => e.name)
  .sort();
if (pages.length !== councils) throw new Error(`found ${pages.length} council pyramid pages, expected ${councils} (one per council in age-pyramids.json)`);

const pick = (html, re, what, page) => {
  const found = html.match(re);
  if (!found) throw new Error(`${page}: no ${what}`);
  return found.join("\n");
};
// The copyright line in a page's JSON-LD carries the year of the build (BaseLayout.astro), so
// on 1 January it changes on every page with nothing a reader sees having changed. The year
// is left out of the fingerprint, so that a new year alone does not re-date these pages. A
// page whose words change with the year (the population question on the council pages) still
// changes its <main>, and is re-dated.
const withoutCopyrightYear = (jsonLd) => jsonLd.replace(/("copyrightNotice":"© ukdemographics\.co\.uk) \d{4}/g, "$1");
/** One sha256 over what each page says. `paths` are site paths with both slashes. */
function fingerprint(paths) {
  const hash = createHash("sha256");
  for (const path of paths) {
    const html = fs.readFileSync(`dist${path}index.html`, "utf8");
    hash.update(`${path}\n`);
    hash.update(pick(html, /<title>[\s\S]*?<\/title>/g, "title", path));
    hash.update(pick(html, /<meta name="description"[^>]*>/g, "description", path));
    hash.update(withoutCopyrightYear(pick(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "JSON-LD", path)));
    hash.update(pick(html, /<main[\s\S]*?<\/main>/g, "main", path));
  }
  return hash.digest("hex");
}

// The other sets: the 32 Scottish council pages, the 11 Northern Irish district pages, and
// the 43 pyramids of both. They share their code, so each has its own date and fingerprint
// in one record and a change to one set does not re-date the others.
const slugsOf = (prefix, expected) => {
  const slugs = Object.entries(ukCouncils).filter(([code]) => code.startsWith(prefix)).map(([, a]) => slugify(a.name)).sort();
  if (slugs.length !== expected) throw new Error(`found ${slugs.length} councils with codes starting ${prefix}, expected ${expected}`);
  return slugs;
};
const UK_RECORD = "src/data/lookups/uk-council-pages.json";
const profiles = (slugs) => slugs.map((slug) => `/places/${slug}/`);
const pyramids = (slugs) => slugs.map((slug) => `/places/${slug}/population-pyramid/`);
const SETS = [
  { record: RECORD, what: "council pyramid pages", paths: pyramids(pages) },
  { record: UK_RECORD, key: "scotland", what: "Scottish council pages", paths: profiles(slugsOf("S12", 32)) },
  { record: UK_RECORD, key: "northernIreland", what: "Northern Irish district pages", paths: profiles(slugsOf("N09", 11)) },
  { record: UK_RECORD, key: "pyramids", what: "Scottish and Northern Irish pyramids", paths: pyramids([...ukCouncilSlugs].sort()) },
];

const update = process.argv.includes("--update");
const failures = [];
for (const set of SETS) {
  // A record holds one set, or several under their keys.
  const file = JSON.parse(fs.readFileSync(set.record, "utf8"));
  const entry = set.key ? file[set.key] : file;
  const sha256 = fingerprint(set.paths);
  if (sha256 === entry.sha256) {
    console.log(`${set.what}: ${set.paths.length} pages unchanged since ${entry.revised}.`);
  } else if (update) {
    const today = new Date().toISOString().slice(0, 10);
    Object.assign(entry, { revised: today, sha256 });
    fs.writeFileSync(set.record, JSON.stringify(file, null, 2) + "\n");
    console.log(`${set.record}: revised ${today}, ${set.paths.length} ${set.what}, sha256 ${sha256}`);
  } else {
    failures.push(
      `The ${set.paths.length} ${set.what} changed, but ${set.record} still dates them ${entry.revised}.\n` +
      `If the change is meant, run: node scripts/check/council-pyramid-revision.mjs --update\n` +
      `(recorded ${entry.sha256}, built ${sha256})`
    );
  }
}
if (failures.length) throw new Error(failures.join("\n"));
