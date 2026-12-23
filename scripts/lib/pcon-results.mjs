// The 2024 result of one constituency, one entry per candidate, for
// scripts/build/build-pcon-dataset.mjs. Kept apart so tests can import it
// without the build reading files.
//
// Until 15 December 2026 the dataset held UK Elections' party shares
// (la-ge2024-shares.json), which add every independent candidate, and a few
// small parties with "Independent" in their name, into one "Independent"
// share. Where independents came first or second the page named the wrong
// winner, runner up or majority (Birmingham Hall Green and Moseley and Bradford
// West showed an independent winning; Labour won both).

/** Commons candidacies.csv columns read here. */
const COL = {
  code: "Constituency geographic code",
  valid: "Election valid vote count",
  votes: "Candidate vote count",
  position: "Candidate result position",
  party: "Main party name",
  independent: "Candidate is standing as independent",
  family: "Candidate family name",
};

export const INDEPENDENT = "Independent";

/**
 * One entry per candidate, largest vote first: { party, share, votes }.
 *
 * `rows` are the seat's rows of the House of Commons Library candidacies.csv;
 * `ukeShares` are UK Elections' party shares for the same seat, whose labels
 * the site has always shown. A candidate who stood for a party takes the UK
 * Elections label whose share equals the candidate's vote over the valid vote.
 * A candidate the Commons file marks as standing as an independent is labelled
 * "Independent", with no name. A party candidate that UK Elections had put in
 * its "Independent" share takes the party name the Commons file gives (for
 * example "Independent Network" or "Ashfield Independents").
 *
 * Throws unless every UK Elections share is accounted for and the candidates it
 * had added into "Independent" sum to its share, so a change upstream stops the
 * build rather than mislabelling a party.
 */
export function resultsFromCandidates(rows, ukeShares, seat = rows[0]?.[COL.code]) {
  if (!rows.length) throw new Error(`${seat}: no candidates`);
  const valid = Number(rows[0][COL.valid]);
  const sum = rows.reduce((s, r) => s + Number(r[COL.votes]), 0);
  if (sum !== valid) throw new Error(`${seat}: candidate votes sum to ${sum}, the valid vote count is ${valid}`);

  const pool = Object.entries(ukeShares).filter(([label]) => label !== INDEPENDENT);
  const ordered = [...rows].sort((a, b) => Number(b[COL.votes]) - Number(a[COL.votes]) || Number(a[COL.position]) - Number(b[COL.position]));
  const results = [];
  let movedOut = 0;
  for (const r of ordered) {
    const votes = Number(r[COL.votes]);
    const share = votes / valid;
    if (r[COL.independent] === "true") {
      results.push({ party: INDEPENDENT, share, votes });
      movedOut += share;
      continue;
    }
    const i = pool.findIndex(([, v]) => Math.abs(v - share) < 1e-12);
    if (i >= 0) {
      results.push({ party: pool.splice(i, 1)[0][0], share, votes });
    } else {
      const party = r[COL.party].trim();
      if (!party) throw new Error(`${seat}: candidate ${r[COL.family]} has no party and is not marked independent`);
      results.push({ party, share, votes });
      movedOut += share;
    }
  }
  if (pool.length) throw new Error(`${seat}: UK Elections shares with no matching candidate: ${pool.map(([l]) => l).join(", ")}`);
  const held = ukeShares[INDEPENDENT] ?? 0;
  if (Math.abs(held - movedOut) > 1e-9) throw new Error(`${seat}: UK Elections "Independent" is ${held}, the candidates it held sum to ${movedOut}`);
  return results;
}

/**
 * Northern Ireland's seats (from 23 December 2026): one entry per candidate, largest
 * vote first, labelled with the party name the House of Commons Library file prints
 * ("Main party name", so "Sinn Féin" keeps its accent), or "Independent" for a
 * candidate it marks as standing as one. UK Elections' labels are not used: for these
 * seats they are the Electoral Commission register's names ("Democratic Unionist
 * Party - D.U.P."), not the names the Commons file prints.
 *
 * UK Elections' shares are still read, as a second source: every one of its party
 * shares must equal one party candidate's share and its "Independent" share must equal
 * the independents' shares added together, or this throws.
 */
export function resultsFromCommonsNames(rows, ukeShares, seat = rows[0]?.[COL.code]) {
  const results = commonsCandidateResults(rows, seat);
  const pool = results.filter((r) => r.party !== INDEPENDENT).map((r) => r.share);
  for (const [label, share] of Object.entries(ukeShares)) {
    if (label === INDEPENDENT) continue;
    const i = pool.findIndex((v) => Math.abs(v - share) < 1e-12);
    if (i < 0) throw new Error(`${seat}: UK Elections share ${label} ${share} matches no party candidate`);
    pool.splice(i, 1);
  }
  if (pool.length) throw new Error(`${seat}: ${pool.length} party candidates have no UK Elections share`);
  const independents = results.filter((r) => r.party === INDEPENDENT).reduce((s, r) => s + r.share, 0);
  if (Math.abs((ukeShares[INDEPENDENT] ?? 0) - independents) > 1e-9) throw new Error(`${seat}: UK Elections "Independent" is ${ukeShares[INDEPENDENT] ?? 0}, the independents sum to ${independents}`);
  return results;
}

/** The Commons file's candidates for one seat, largest vote first, with no second source: the first step of resultsFromCommonsNames. */
export function commonsCandidateResults(rows, seat = rows[0]?.[COL.code]) {
  if (!rows.length) throw new Error(`${seat}: no candidates`);
  const valid = Number(rows[0][COL.valid]);
  const sum = rows.reduce((s, r) => s + Number(r[COL.votes]), 0);
  if (sum !== valid) throw new Error(`${seat}: candidate votes sum to ${sum}, the valid vote count is ${valid}`);
  const ordered = [...rows].sort((a, b) => Number(b[COL.votes]) - Number(a[COL.votes]) || Number(a[COL.position]) - Number(b[COL.position]));
  const results = ordered.map((r) => {
    const votes = Number(r[COL.votes]);
    if (r[COL.independent] === "true") return { party: INDEPENDENT, share: votes / valid, votes };
    const party = r[COL.party].trim();
    if (!party) throw new Error(`${seat}: candidate ${r[COL.family]} has no party and is not marked independent`);
    return { party, share: votes / valid, votes };
  });
  return results;
}
