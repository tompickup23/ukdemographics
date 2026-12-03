/**
 * Request bodies and the key guard for scripts/fetch/fetch-nino-totals.mjs.
 *
 * Kept apart from the fetch so tests can check the guard and the body shape without
 * loading a script that makes requests.
 *
 * Why this table exists: every NINo total on the site so far is a sum of Stat-Xplore
 * cells split by nationality. DWP applies random error to each cell for disclosure
 * control, and summing hundreds of small perturbed cells per council loses count: the
 * UK sum for 2025 is 569,659 against DWP's published 610,000 (audit in the Reports repo,
 * Website_Audits/ukd_nino_live_check_2026-12-02.md, section 6). These requests ask for
 * council by quarter and UK by quarter with no nationality dimension, so each total is
 * one cell, perturbed once.
 */

export const STATXPLORE_KEY_VAR = "STATXPLORE_API_KEY";
export const STATXPLORE_TABLE_URL = "https://stat-xplore.dwp.gov.uk/webapi/rest/v1/table";

export const DATABASE = "str:database:Ninos";
export const MEASURE = "str:count:Ninos:V_F_NINOS";
export const GEOGRAPHY = "str:valueset:Ninos:V_F_NINOS:UK_COA:V_C_MASTERGEOG11_LA_TO_REGION_NI";
export const QTR_FIELD = "str:field:Ninos:F_NINO_QTR:QTR_NAME";
export const QTR_VALUE_PREFIX = "str:value:Ninos:F_NINO_QTR:QTR_NAME:C_NINO_QTR:";
/** Never requested: its presence in a body is the defect this table fixes. */
export const NATIONALITY = "str:valueset:Ninos:V_F_NINOS:NEWNAT:C_NINO_COUNTRY";

export const FIRST_YEAR = 2002;

/**
 * Return the key from the environment, or stop the process with a message that names the
 * variable and nothing else. The key's value is never printed, logged or written.
 *
 * @param {Record<string, string | undefined>} [env]
 * @param {(code: number) => void} [exit]
 * @param {(message: string) => void} [log]
 * @returns {string | null}
 */
export function requireStatXploreKey(env = process.env, exit = (code) => process.exit(code), log = console.error) {
  const key = env[STATXPLORE_KEY_VAR];
  if (typeof key === "string" && key.trim() !== "") return key;
  log(
    `${STATXPLORE_KEY_VAR} is not set, so nothing was requested from Stat-Xplore. ` +
      `Export the key under that name (see docs/REFRESH.md) and run again, or pass --dry-run to print the request bodies.`
  );
  exit(2);
  return null;
}

/** Stat-Xplore quarter codes are YYYYMM, MM being the last month of the quarter. */
export function quarterCodes(fromYear, toYear) {
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < FIRST_YEAR || toYear < fromYear) {
    throw new Error(`bad year range ${fromYear} to ${toYear}; the series starts in ${FIRST_YEAR}`);
  }
  const out = [];
  for (let y = fromYear; y <= toYear; y++) for (const m of ["03", "06", "09", "12"]) out.push(`${y}${m}`);
  return out;
}

function quarterRecode(fromYear, toYear) {
  return {
    [QTR_FIELD]: {
      map: quarterCodes(fromYear, toYear).map((q) => [`${QTR_VALUE_PREFIX}${q}`]),
      total: false
    }
  };
}

/** Every council, region-coded geography row (including abroad and unknown) by quarter. */
export function councilByQuarterBody(fromYear, toYear) {
  return {
    database: DATABASE,
    measures: [MEASURE],
    dimensions: [[GEOGRAPHY], [QTR_FIELD]],
    recodes: quarterRecode(fromYear, toYear)
  };
}

/** The UK by quarter: no geography and no nationality, so each quarter is one cell. */
export function ukByQuarterBody(fromYear, toYear) {
  return {
    database: DATABASE,
    measures: [MEASURE],
    dimensions: [[QTR_FIELD]],
    recodes: quarterRecode(fromYear, toYear)
  };
}

/** Cells a body asks for, given the geography row count (363 in the held cubes). */
export function cellCount(body, geographyRows = 363) {
  const quarters = body.recodes[QTR_FIELD].map.length;
  return body.dimensions.some((d) => d[0] === GEOGRAPHY) ? quarters * geographyRows : quarters;
}
