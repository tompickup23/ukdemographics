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
/**
 * Council level. DWP renamed the geography between April and December 2026: the held
 * nationality cubes (fetched April 2026) used UK_COA:V_C_MASTERGEOG11_LA_TO_REGION_NI,
 * which the API now answers with QUERY_SCHEMA_COMPONENT_NOT_FOUND (checked 23 December
 * 2026 against /schema/str:field:Ninos:V_F_NINOS:UK_COA_CODE).
 */
export const GEOGRAPHY = "str:valueset:Ninos:V_F_NINOS:UK_COA_CODE:V_C_MASTERGEOG21_LA_TO_REGION_NI";
export const GEOGRAPHY_2011 = "str:valueset:Ninos:V_F_NINOS:UK_COA:V_C_MASTERGEOG11_LA_TO_REGION_NI";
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

/**
 * Stat-Xplore quarter codes are YYYYMM, MM being the last month of the quarter.
 * `lastQuarter` (YYYYMM) stops the list at the newest quarter DWP publishes, so a
 * part year can be asked for without naming quarters that do not exist yet.
 */
export function quarterCodes(fromYear, toYear, lastQuarter) {
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < FIRST_YEAR || toYear < fromYear) {
    throw new Error(`bad year range ${fromYear} to ${toYear}; the series starts in ${FIRST_YEAR}`);
  }
  if (lastQuarter !== undefined && !/^\d{4}(03|06|09|12)$/.test(String(lastQuarter))) {
    throw new Error(`bad last quarter ${lastQuarter}; give YYYYMM with MM 03, 06, 09 or 12`);
  }
  const out = [];
  for (let y = fromYear; y <= toYear; y++) for (const m of ["03", "06", "09", "12"]) out.push(`${y}${m}`);
  return lastQuarter === undefined ? out : out.filter((q) => q <= String(lastQuarter));
}

const qtrValue = (q) => `${QTR_VALUE_PREFIX}${q}`;

function quarterRecode(fromYear, toYear, lastQuarter) {
  return {
    [QTR_FIELD]: {
      map: quarterCodes(fromYear, toYear, lastQuarter).map((q) => [qtrValue(q)]),
      total: false
    }
  };
}

/**
 * Calendar years: each item of the recode groups a year's four quarters, so Stat-Xplore
 * returns one cell for the year, perturbed once, the way DWP's own annual figure is
 * "found direct from a tabulation" (DWP Stat-Xplore, Data Confidentiality).
 */
export function calendarYearGroups(fromYear, toYear) {
  return quarterCodes(fromYear, toYear).reduce((acc, q, i) => {
    if (i % 4 === 0) acc.push([]);
    acc[acc.length - 1].push(q);
    return acc;
  }, []);
}

/** The year ending in `lastQuarter`: that quarter and the three before it. */
export function yearEndingGroup(lastQuarter) {
  const all = quarterCodes(FIRST_YEAR, Number(String(lastQuarter).slice(0, 4)), lastQuarter);
  if (all.length < 4) throw new Error(`no year ends in ${lastQuarter}`);
  return all.slice(-4);
}

function groupRecode(groups) {
  return { [QTR_FIELD]: { map: groups.map((g) => g.map(qtrValue)), total: false } };
}

/** Every council, region-coded geography row (including abroad and unknown) by quarter. */
export function councilByQuarterBody(fromYear, toYear, lastQuarter) {
  return {
    database: DATABASE,
    measures: [MEASURE],
    dimensions: [[GEOGRAPHY], [QTR_FIELD]],
    recodes: quarterRecode(fromYear, toYear, lastQuarter)
  };
}

/** The UK by quarter: no geography and no nationality, so each quarter is one cell. */
export function ukByQuarterBody(fromYear, toYear, lastQuarter) {
  return {
    database: DATABASE,
    measures: [MEASURE],
    dimensions: [[QTR_FIELD]],
    recodes: quarterRecode(fromYear, toYear, lastQuarter)
  };
}

/** Every geography row by period, each period a group of quarters returned as one cell. */
export function councilByPeriodBody(groups) {
  return { database: DATABASE, measures: [MEASURE], dimensions: [[GEOGRAPHY], [QTR_FIELD]], recodes: groupRecode(groups) };
}

/** The UK by period, each period a group of quarters returned as one cell. */
export function ukByPeriodBody(groups) {
  return { database: DATABASE, measures: [MEASURE], dimensions: [[QTR_FIELD]], recodes: groupRecode(groups) };
}

/** Cells a body asks for, given the geography row count (363 in the held cubes). */
export function cellCount(body, geographyRows = 363) {
  const periods = body.recodes[QTR_FIELD].map.length;
  return body.dimensions.some((d) => d[0] === GEOGRAPHY) ? periods * geographyRows : periods;
}
