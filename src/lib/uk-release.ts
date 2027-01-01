/**
 * The day the first UK release (version 8.2) is published: the one edit that sets it.
 *
 * Null until the owner has said yes and the day is known. In a finding's text the token
 * UK_PUBLISH_TOKEN stands for the long form ("7 January 2027"), filled in by
 * src/lib/markdown-publish-date.ts at build. A token with no date set stops the build, so a
 * correction cannot be published undated. V81_PUBLISH_DATE and its token stay as they are:
 * they date past corrections.
 */
import { v81PublishDay as longDay } from "./v81-publish";

export const UK_RELEASE_VERSION = "8.2";
export const UK_RELEASE_DATE: string | null = "2027-01-01";
export const UK_PUBLISH_TOKEN = "{{uk-publish-date}}";

/** The release date, or an error where something asks for it before it is set. */
export function ukReleaseDate(iso: string | null = UK_RELEASE_DATE): string {
  if (iso === null) throw new Error(`UK_RELEASE_DATE in src/lib/uk-release.ts is not set, and a page asks for it (${UK_PUBLISH_TOKEN})`);
  return iso;
}

/** The release date in the form the copy uses: "7 January 2027". */
export const ukReleaseDay = (iso: string | null = UK_RELEASE_DATE): string => longDay(ukReleaseDate(iso));

/** Replaces the token in a string with the long form of the release date. */
export const fillUkPublishDate = (text: string, iso: string | null = UK_RELEASE_DATE): string =>
  text.includes(UK_PUBLISH_TOKEN) ? text.split(UK_PUBLISH_TOKEN).join(ukReleaseDay(iso)) : text;
