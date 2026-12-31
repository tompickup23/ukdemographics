/**
 * The ethnic group categories each nation's census uses, and the groups a UK
 * figure may be given in.
 *
 * Each nation asked its own question and printed its own categories, so a UK
 * figure for a group is only possible where every nation has that group. This
 * file holds that rule in one place and refuses everything else.
 *
 * WHAT IS HELD AND WHAT IS NOT
 * England and Wales is the list coded in scripts/model/build_single_year_base.mjs,
 * in its order, with the labels of Census 2021 table RM032 as read by
 * lib/rm032-fallback.mjs. The code calls it "20 groups" in many places; the list
 * has 19 codes, and it is the list that is reproduced here.
 *
 * Scotland and Northern Ireland are empty slots marked "awaiting source". Their
 * categories must be supplied from the printed census table through withScheme();
 * nothing here guesses them, and every use of an empty slot throws.
 *
 * THE UK RULE
 * A UK figure is given for the whole of White, Mixed, Asian, Black and Other at
 * most, and for each of those only when every nation has it. White British is
 * never given for the UK, even if every nation were to supply it. Sums are of
 * persons, never of shares, and only for one year at a time.
 */

export const AWAITING_SOURCE = "awaiting source";
export const SUPPLIED = "supplied";

/** The most a UK figure can be split into, in the order it is shown. */
export const UK_GROUPS = Object.freeze(["white", "mixed", "asian", "black", "other"]);

/** Names a caller might use for White British. None is ever given for the UK. */
const WHITE_BRITISH_NAMES = new Set(["whitebritish", "wbi", "wbr", "britishwhite"]);
const isWhiteBritish = (group) => WHITE_BRITISH_NAMES.has(String(group).toLowerCase().replace(/[^a-z]/g, ""));

const NAMES = Object.freeze({
  "england-wales": "England and Wales",
  scotland: "Scotland",
  "northern-ireland": "Northern Ireland",
});

/** The nations a UK figure needs, by the ids lib/nation-config.mjs uses. */
export const UK_NATIONS = Object.freeze(Object.keys(NAMES));

function nationName(nation) {
  if (!Object.hasOwn(NAMES, nation)) throw new Error(`unknown nation "${nation}": expected one of ${UK_NATIONS.join(", ")}`);
  return NAMES[nation];
}

const text = (v) => typeof v === "string" && v.trim() !== "";

// Words that mark a list as not yet read from a census table.
const PLACEHOLDER = /\b(tbc|tbd|todo|unknown|placeholder|awaiting|guess(ed)?|assumed)\b|\?/i;

/**
 * Categories England and Wales counts inside White ("Gypsy or Irish Traveller",
 * "Roma"). Northern Ireland prints Irish Traveller and Roma outside White, so a
 * list that followed its own headings would put them in Other and a UK figure for
 * White would add unlike things without saying so.
 */
const WHITE_IN_ENGLAND_AND_WALES = /\b(travell?ers?|gyps(y|ies)|roma|show ?(person|people|men|man))\b/i;

/**
 * Check a supplied category list and freeze it.
 *
 * input: {
 *   nation:     an id from UK_NATIONS,
 *   source:     { publisher, title, table, edition } of the printed table, all required,
 *   categories: [{ code, label, broad, uk }]
 *     code   a short code, unique in the nation
 *     label  the category exactly as the census table prints it
 *     broad  the group the nation's own pages show it in
 *     uk     the UK group it counts towards, one of UK_GROUPS
 *     ukNote needed only where a category counted inside White in England and
 *            Wales (Irish Traveller, Gypsy, Roma, Showperson) has to go elsewhere
 * }
 *
 * Every category goes in exactly one UK group, so the groups add up to the
 * nation's population and nobody is dropped. A category that covers more than one
 * UK group cannot be placed, and must be settled with the source, not split here.
 */
export function defineScheme(input) {
  const name = nationName(input?.nation);
  const { source, categories } = input;
  for (const field of ["publisher", "title", "table", "edition"]) {
    if (!text(source?.[field]) || PLACEHOLDER.test(source[field])) {
      throw new Error(`${name}: the category list must name its census table (source.${field} is missing or a placeholder)`);
    }
  }
  if (!Array.isArray(categories) || categories.length === 0) throw new Error(`${name}: the category list is empty`);

  const codes = new Set(), labels = new Set(), ukOfBroad = new Map();
  for (const c of categories) {
    for (const field of ["code", "label", "broad", "uk"]) {
      if (!text(c?.[field])) throw new Error(`${name}: category ${JSON.stringify(c?.label ?? c?.code ?? c)} has no ${field}`);
    }
    if (PLACEHOLDER.test(c.label)) throw new Error(`${name}: "${c.label}" is not a printed category label`);
    if (codes.has(c.code)) throw new Error(`${name}: code ${c.code} is used twice`);
    if (labels.has(c.label)) throw new Error(`${name}: label "${c.label}" is used twice`);
    codes.add(c.code);
    labels.add(c.label);
    if (isWhiteBritish(c.uk)) throw new Error(`${name}: "${c.label}" is placed in White British for the UK, which is never given; its UK group is white`);
    if (!UK_GROUPS.includes(c.uk)) throw new Error(`${name}: "${c.label}" is placed in "${c.uk}", which is not a UK group (${UK_GROUPS.join(", ")})`);
    if (WHITE_IN_ENGLAND_AND_WALES.test(c.label) && c.uk !== "white" && !(text(c.ukNote) && !PLACEHOLDER.test(c.ukNote))) {
      throw new Error(`${name}: "${c.label}" counts towards white in England and Wales, so placing it in ${c.uk} for the UK needs a reason (ukNote)`);
    }
    if (ukOfBroad.has(c.broad) && ukOfBroad.get(c.broad) !== c.uk) {
      throw new Error(`${name}: its group "${c.broad}" is split between the UK groups ${ukOfBroad.get(c.broad)} and ${c.uk}`);
    }
    ukOfBroad.set(c.broad, c.uk);
  }
  return Object.freeze({
    nation: input.nation,
    name,
    status: SUPPLIED,
    source: Object.freeze({ ...source }),
    categories: Object.freeze(categories.map(({ code, label, broad, uk, ukNote }) => Object.freeze({ code, label, broad, uk, ...(ukNote ? { ukNote } : {}) }))),
  });
}

/** An empty slot. It holds no categories, so nothing can be read from it by mistake. */
function awaitingScheme(nation) {
  return Object.freeze({ nation, name: nationName(nation), status: AWAITING_SOURCE, source: null, categories: null });
}

export const ENGLAND_AND_WALES_SCHEME = defineScheme({
  nation: "england-wales",
  source: {
    publisher: "Office for National Statistics",
    title: "Ethnic group by sex by age",
    table: "RM032",
    edition: "Census 2021",
  },
  categories: [
    { code: "WBI", label: "English, Welsh, Scottish, Northern Irish or British", broad: "white_british", uk: "white" },
    { code: "WIR", label: "Irish", broad: "white_other", uk: "white" },
    { code: "WGT", label: "Gypsy or Irish Traveller", broad: "white_other", uk: "white" },
    { code: "WRO", label: "Roma", broad: "white_other", uk: "white" },
    { code: "WHO", label: "Other White", broad: "white_other", uk: "white" },
    { code: "MWA", label: "White and Asian", broad: "mixed", uk: "mixed" },
    { code: "MWF", label: "White and Black African", broad: "mixed", uk: "mixed" },
    { code: "MWC", label: "White and Black Caribbean", broad: "mixed", uk: "mixed" },
    { code: "MOM", label: "Other Mixed or Multiple ethnic groups", broad: "mixed", uk: "mixed" },
    { code: "IND", label: "Indian", broad: "asian", uk: "asian" },
    { code: "PAK", label: "Pakistani", broad: "asian", uk: "asian" },
    { code: "BAN", label: "Bangladeshi", broad: "asian", uk: "asian" },
    { code: "CHI", label: "Chinese", broad: "asian", uk: "asian" },
    { code: "OAS", label: "Other Asian", broad: "asian", uk: "asian" },
    { code: "BAF", label: "African", broad: "black", uk: "black" },
    { code: "BCA", label: "Caribbean", broad: "black", uk: "black" },
    { code: "OBL", label: "Other Black", broad: "black", uk: "black" },
    { code: "ARB", label: "Arab", broad: "other", uk: "other" },
    { code: "OOT", label: "Any other ethnic group", broad: "other", uk: "other" },
  ],
});

/** Every nation's scheme. Two are empty until their census tables are read. */
export const SCHEMES = Object.freeze({
  "england-wales": ENGLAND_AND_WALES_SCHEME,
  scotland: awaitingScheme("scotland"),
  "northern-ireland": awaitingScheme("northern-ireland"),
});

/** The schemes with one empty slot filled from a supplied list. Never replaces a list already held. */
export function withScheme(schemes, input) {
  const scheme = defineScheme(input);
  if (schemes[scheme.nation]?.status === SUPPLIED) throw new Error(`${scheme.name}: a category list is already held`);
  return Object.freeze({ ...schemes, [scheme.nation]: scheme });
}

/** The scheme, or an error naming the nation when its list has not been supplied. */
export function requireScheme(nation, schemes = SCHEMES) {
  const name = nationName(nation);
  const scheme = schemes[nation];
  if (scheme?.status !== SUPPLIED) throw new Error(`${name}: its census category list is ${AWAITING_SOURCE}, so its groups cannot be used`);
  return scheme;
}

/**
 * A nation's persons by census category, added up to its own groups ("broad") or
 * to the UK groups ("uk"). Every category must be there, and nothing else: a
 * missing one would lower a total without anyone seeing it. Groups the nation
 * lacks are absent from the result, not zero.
 */
export function rollUp(nation, counts, level, schemes = SCHEMES) {
  if (level !== "broad" && level !== "uk") throw new Error(`rollUp: level is "broad" or "uk", not "${level}"`);
  const { name, categories } = requireScheme(nation, schemes);
  const known = new Set(categories.map((c) => c.code));
  for (const code of Object.keys(counts ?? {})) {
    if (!known.has(code)) throw new Error(`${name}: "${code}" is not one of its census categories`);
  }
  const groups = {};
  for (const c of categories) {
    const n = counts?.[c.code];
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) {
      throw new Error(`${name}: no usable count of persons for ${c.code} (${c.label}), needed for ${c[level]}`);
    }
    groups[c[level]] = (groups[c[level]] ?? 0) + n;
  }
  return groups;
}

/**
 * Which UK groups every nation has, and which are withheld with the nations that
 * lack them. `notes` lists each category counted in a different UK group from
 * England and Wales's, to be printed with any UK figure for the groups it touches.
 */
export function ukGroupCoverage(schemes = SCHEMES) {
  const supplied = UK_NATIONS.map((n) => requireScheme(n, schemes));
  const given = [], withheld = [];
  for (const group of UK_GROUPS) {
    const lackedBy = supplied.filter((s) => !s.categories.some((c) => c.uk === group)).map((s) => s.name);
    if (lackedBy.length) withheld.push({ group, lackedBy });
    else given.push(group);
  }
  const notes = supplied.flatMap((s) => s.categories.filter((c) => c.ukNote).map((c) => ({ nation: s.name, label: c.label, uk: c.uk, note: c.ukNote })));
  return { given, withheld, notes };
}

/**
 * The UK figure for one group: persons in every nation, added up.
 *
 * parts: { [nation]: { year, counts } }, counts being persons by that nation's
 * own census category codes. Throws, naming the nation and the group, when a
 * nation has no such group, no list, no part, or a part for another year.
 */
export function sumUk(group, parts, schemes = SCHEMES) {
  if (isWhiteBritish(group)) {
    throw new Error('White British is never given for the UK. Use "white", which is the whole of White in each nation');
  }
  if (!UK_GROUPS.includes(group)) throw new Error(`"${group}" is not a group the UK can be given in (${UK_GROUPS.join(", ")})`);
  for (const nation of Object.keys(parts ?? {})) nationName(nation);

  let sum = 0, first = null;
  for (const nation of UK_NATIONS) {
    const name = nationName(nation);
    const scheme = schemes[nation];
    if (scheme?.status !== SUPPLIED) {
      throw new Error(`${name}: its census category list is ${AWAITING_SOURCE}, so no UK figure can be given for ${group}`);
    }
    if (!scheme.categories.some((c) => c.uk === group)) {
      throw new Error(`${name} has no ${group} group in its census categories, so no UK figure can be given for ${group}`);
    }
    const part = parts?.[nation];
    if (!part) throw new Error(`${name}: no figures were given, so no UK figure can be given for ${group}`);
    if (!Number.isInteger(part.year)) throw new Error(`${name}: its figures for ${group} do not say which year they are for`);
    if (first && part.year !== first.year) {
      throw new Error(`${name}: its figures for ${group} are for ${part.year} and those for ${first.name} are for ${first.year}`);
    }
    first ??= { name, year: part.year };
    sum += rollUp(nation, part.counts, "uk", schemes)[group];
  }
  return sum;
}
