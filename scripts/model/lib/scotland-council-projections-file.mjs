/**
 * Scotland's council_projections.json in the shape docs/model/UK_NATION_INPUT_CONTRACT.md
 * sets: NRS's figures as read, 2022 to 2047, with no rescaling, extension or rounding.
 */
export function councilProjectionsFile(projections, { names, input }) {
  const ages = Array.from({ length: 91 }, (_, a) => a);
  /** @type {Record<string, { name: string, M: Record<string, number[]>, F: Record<string, number[]> }>} */
  const areas = {};
  for (const [code, rec] of projections.councils) {
    const name = names.get(code);
    if (!name) throw new Error(`no name for ${code}`);
    const bySex = (sex) => Object.fromEntries(projections.years.map((y) => [y, rec[sex][y]]));
    areas[code] = { name, M: bySex("M"), F: bySex("F") };
  }
  return {
    nation: "scotland",
    publisher: input.publisher,
    title: input.title,
    edition: input.edition,
    variant: "principal",
    years: projections.years,
    ages,
    areas,
    sources: [{ id: input.id, file: input.storePath, sha256: input.sha256, publisher: input.publisher, title: input.title, table: "Council Area Projections", edition: input.edition }],
  };
}
