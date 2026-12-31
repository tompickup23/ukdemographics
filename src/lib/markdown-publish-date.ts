/**
 * Fills the v8.1 publish date (src/lib/v81-publish.ts) and the UK release date
 * (src/lib/uk-release.ts) into a finding's text, so the dated corrections of each release
 * carry one date set in one place. A Sätteri mdast plugin: Astro 7
 * renders Markdown with Sätteri (astro.config.mjs, markdown.processor).
 */
import { defineMdastPlugin } from "satteri";
import { UK_PUBLISH_TOKEN, fillUkPublishDate } from "./uk-release";
import { V81_PUBLISH_TOKEN, fillPublishDate } from "./v81-publish";

export const publishDatePlugin = defineMdastPlugin({
  name: "v81-publish-date",
  text(node) {
    if (![V81_PUBLISH_TOKEN, UK_PUBLISH_TOKEN].some((token) => node.value.includes(token))) return undefined;
    return { type: "text", value: fillUkPublishDate(fillPublishDate(node.value)) };
  },
});
