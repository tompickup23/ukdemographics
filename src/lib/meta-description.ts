/**
 * Meta descriptions: an answer first, then as much of the rest as fits.
 *
 * Search engines cut a description at about 160 characters, so a longer one loses its
 * end at a point nobody chose. PR 211 brought place pages to 160 by adding Census topics
 * only while they fit; this does the same for every other template. The first sentence
 * is the answer (usually the figure the page itself leads with, from the same module),
 * and each further part is added whole only if it still fits. A part that cannot fit is
 * left out, never cut, and a first sentence over the limit is shortened at a sentence or
 * clause end, never inside a word. tests/meta-descriptions.test.ts reads every built page.
 */

export const DESCRIPTION_MAX = 160;
export const DESCRIPTION_MIN = 70;

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Ends a fragment as a sentence: a full stop unless it already ends with one, ? or !. */
function closeSentence(s: string): string {
  const t = s.replace(/[\s,;:]+$/, "");
  return /[.?!]$/.test(t) ? t : `${t}.`;
}

/**
 * The longest start of text that ends at a sentence end, or failing that at a clause end
 * (comma, semicolon or colon), and is at most max characters once closed with a full stop.
 * Returns null when no such break exists.
 */
export function trimAtBreak(text: string, max = DESCRIPTION_MAX): string | null {
  const t = collapse(text);
  if (t.length <= max) return t;
  // Sentence ends first: a full stop, ? or ! followed by a space and a capital or digit.
  const sentenceEnds: number[] = [];
  for (const m of t.matchAll(/[.?!](?=\s+["'‘“(]?[A-Z0-9])/g)) sentenceEnds.push(m.index! + 1);
  const bestSentence = sentenceEnds.filter((i) => i <= max).at(-1);
  if (bestSentence != null && bestSentence >= DESCRIPTION_MIN) return t.slice(0, bestSentence);
  // Then clause ends, closed with a full stop (one extra character).
  const clauseEnds: number[] = [];
  for (const m of t.matchAll(/[,;:](?=\s)/g)) clauseEnds.push(m.index!);
  const bestClause = clauseEnds.filter((i) => i + 1 <= max).at(-1);
  if (bestClause != null && bestClause + 1 >= DESCRIPTION_MIN) return closeSentence(t.slice(0, bestClause));
  if (bestSentence != null) return t.slice(0, bestSentence);
  return null;
}

type Part = string | null | undefined | false;

/**
 * The first part, then each later part in order if the whole still fits in max. A later
 * part may be a list of alternatives, longest first: the first that fits is added.
 * Parts are sentences; each is closed with a full stop if it has none.
 */
export function fitDescription(parts: Array<Part | Part[]>, max = DESCRIPTION_MAX): string {
  const norm = (p: Part): string | null => (typeof p === "string" && p.trim() !== "" ? closeSentence(collapse(p)) : null);
  const [first, ...rest] = parts;
  const lead = Array.isArray(first) ? first.map(norm).find((p) => p != null) : norm(first);
  if (lead == null) throw new Error("fitDescription: no first part");
  let out = lead;
  if (out.length > max) {
    const trimmed = trimAtBreak(out, max);
    if (trimmed == null) throw new Error(`fitDescription: first part has no sentence or clause end within ${max} characters: ${out}`);
    return trimmed;
  }
  for (const part of rest) {
    const options = (Array.isArray(part) ? part : [part]).map(norm).filter((p): p is string => p != null);
    const fits = options.find((p) => out.length + 1 + p.length <= max);
    if (fits) out = `${out} ${fits}`;
  }
  return out;
}
