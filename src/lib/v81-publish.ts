/**
 * The day model v8.1 is published: the one edit that sets it.
 *
 * Every dated correction that v8.1 brings, the findings' `updated` field and the release
 * entry read it from here. In a finding's text the token V81_PUBLISH_TOKEN stands for the
 * long form ("14 December 2026"), filled in by src/lib/markdown-publish-date.ts at build;
 * in `updated:` it stands for the ISO date (src/content.config.ts). tests/v81-publish.test.ts
 * fails if the token survives into a built page.
 */
export const V81_PUBLISH_DATE = "2026-12-14";

export const V81_PUBLISH_TOKEN = "{{v81-publish-date}}";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The publish date in the form the copy uses: "14 December 2026". */
export function v81PublishDay(iso = V81_PUBLISH_DATE): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`V81_PUBLISH_DATE is not an ISO date: ${iso}`);
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** Replaces the token in a string with the long form of the publish date. */
export const fillPublishDate = (text: string): string => text.split(V81_PUBLISH_TOKEN).join(v81PublishDay());
