/**
 * Fills the v8.1 publish date into a finding's text (src/lib/v81-publish.ts), so the
 * dated corrections carry one date set in one place. A Sätteri mdast plugin: Astro 7
 * renders Markdown with Sätteri (astro.config.mjs, markdown.processor).
 */
import { defineMdastPlugin } from "satteri";
import { V81_PUBLISH_TOKEN, fillPublishDate } from "./v81-publish";

export const publishDatePlugin = defineMdastPlugin({
  name: "v81-publish-date",
  text(node) {
    if (!node.value.includes(V81_PUBLISH_TOKEN)) return undefined;
    return { type: "text", value: fillPublishDate(node.value) };
  },
});
