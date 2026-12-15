/**
 * The release diary: one entry per change a reader would want to know about, and the
 * feed built from it.
 *
 * Each entry is a module of its own under src/lib/release-entries/ (see ENTRY_MODULES
 * below and "Adding a release entry" in CLAUDE.md).
 *
 * Entries are verbatim history. A release note records what was published at the time,
 * so an old entry is not edited when the site changes; a correction is a new entry.
 * That is why tests/coverage.test.ts leaves src/lib/release-entries/ out of its sweep for
 * stale coverage counts (the launch entry says 320, which was the count published that day).
 *
 * The page at /releases/ and the feed at /feed.xml both read RELEASES, so an entry
 * written there appears in both. The feed carries releases only: a new finding gets a
 * release entry of its own, which is how it reaches the feed.
 */
import { FEED_PATH, FEED_TITLE, RELEASES_PATH, SITE_URL, buildAbsoluteUrl, type ReleaseEntry } from "./site";

export { FEED_PATH, FEED_TITLE, RELEASES_PATH };
export const RELEASES_DESCRIPTION =
  "Release diary for UK Demographics covering model updates, data refreshes, and new features.";

/**
 * One module per entry under src/lib/release-entries/, named <date>-<nn>-<slug>.ts, where
 * <date> is the entry's date and <nn> orders entries that share a date: the higher number
 * is listed first. Each file holds one entry and nothing else, so two branches that each add
 * an entry never touch the same file.
 */
const ENTRY_MODULES = import.meta.glob<{ default: ReleaseEntry }>("./release-entries/*.ts", { eager: true });

/** The file name of each entry, which orders entries that share a date. */
export const RELEASE_ENTRY_FILES: ReadonlyMap<ReleaseEntry, string> = new Map(
  Object.entries(ENTRY_MODULES).map(([file, mod]) => [mod.default, file.replace(/^.*\//, "")])
);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Newest first. Entries that share a date are ordered by file name, highest first, so the
 * order never depends on the order the files are read in.
 */
export const RELEASES: readonly ReleaseEntry[] = [...RELEASE_ENTRY_FILES.keys()].sort((a, b) => {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const fa = RELEASE_ENTRY_FILES.get(a)!;
  const fb = RELEASE_ENTRY_FILES.get(b)!;
  return fa < fb ? 1 : fa > fb ? -1 : 0;
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The id of an entry on /releases/, and so the fragment of its permanent address. */
export function releaseAnchor(release: ReleaseEntry): string {
  return `${release.date}-${slugify(release.title)}`;
}

/** The permanent address of one entry: the feed's link and guid. */
export function releaseUrl(release: ReleaseEntry): string {
  return `${buildAbsoluteUrl(RELEASES_PATH)}#${releaseAnchor(release)}`;
}

/**
 * The link shown under an entry on /releases/: the page the entry is about, or the
 * outside source it names. Entries that only point at the homepage get none.
 */
export function releaseLink(release: ReleaseEntry): { href: string; label: string; external: boolean } | null {
  let url: URL;
  try {
    url = new URL(release.sourceUrl);
  } catch {
    return null;
  }
  const site = new URL(SITE_URL);
  if (url.host !== site.host) {
    return { href: url.toString(), label: `Source: ${url.host.replace(/^www\./, "")}`, external: true };
  }
  const path = `${url.pathname}${url.hash}`;
  if (path === "/" || path === "") return null;
  return { href: path, label: `See ${path}`, external: false };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * RSS 2.0 wants RFC 822 dates. Entries carry a day and no time, so each is stamped
 * 09:30 UTC, the hour ONS publishes at, which keeps the order within a day stable.
 */
function rfc822(date: string): string {
  if (!ISO_DATE.test(date)) throw new Error(`Release date is not YYYY-MM-DD: ${date}`);
  return new Date(`${date}T09:30:00Z`).toUTCString();
}

/** /feed.xml: RSS 2.0, one item per release entry, newest first. */
export function buildReleasesFeed(releases: readonly ReleaseEntry[] = RELEASES): string {
  const feedUrl = buildAbsoluteUrl(FEED_PATH);
  const items = releases
    .map((release) => {
      const url = escapeXml(releaseUrl(release));
      return (
        `    <item>\n` +
        `      <title>${escapeXml(release.title)}</title>\n` +
        `      <link>${url}</link>\n` +
        `      <guid isPermaLink="true">${url}</guid>\n` +
        `      <pubDate>${rfc822(release.date)}</pubDate>\n` +
        `      <description>${escapeXml(release.summary)}</description>\n` +
        `    </item>`
      );
    })
    .join("\n");
  const newest = releases[0];

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n` +
    `  <channel>\n` +
    `    <title>${escapeXml(FEED_TITLE)}</title>\n` +
    `    <link>${escapeXml(buildAbsoluteUrl(RELEASES_PATH))}</link>\n` +
    `    <description>${escapeXml(RELEASES_DESCRIPTION)}</description>\n` +
    `    <language>en-GB</language>\n` +
    (newest ? `    <lastBuildDate>${rfc822(newest.date)}</lastBuildDate>\n` : "") +
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />\n` +
    (items ? `${items}\n` : "") +
    `  </channel>\n` +
    `</rss>\n`
  );
}
