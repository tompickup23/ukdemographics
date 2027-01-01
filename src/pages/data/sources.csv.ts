import type { APIRoute } from "astro";
import { csvResponse, projectionSourceRows, SOURCES, toCsv } from "../../lib/place-downloads";
import { projectionSourceRows as nationProjectionSourceRows } from "../../lib/nation-projections";
import {
  PYRAMID_BASE_YEAR,
  PYRAMID_PUBLISHED_DAY,
  PYRAMID_SOURCE,
  PYRAMID_SOURCE_ID,
  UK_PYRAMID_PUBLISHED_DAY,
  UK_PYRAMID_SOURCE_DATA,
  UK_PYRAMID_SOURCE_ID,
  UK_COUNCIL_PYRAMID_SOURCE_ID
} from "../../lib/age-pyramid";
import { UK_COUNCIL_TOTAL_SOURCE_ID } from "../../lib/uk-councils";
import { NI_ETHNIC_SOURCE_ROWS } from "../../lib/ni-ethnic-group";
import { SCOTLAND_ETHNIC_SOURCE_ROWS } from "../../lib/scotland-ethnic-group";
import { projectionRanges, projectionRangesSource } from "../../lib/projection-ranges";
import { CHANGE_BASE_YEAR, CHANGE_PUBLISHED_DAY, CHANGE_SOURCE, CHANGE_SOURCE_ID } from "../../lib/population-change";

export const prerender = true;

const COLUMNS = ["id", "publisher", "title", "table", "edition", "url", "file", "sha256", "note"];

/**
 * The age pyramid files (/data/pyramids/) draw on one more workbook. Its row is added
 * here and not to SOURCES, because SOURCES also writes the place page citation.
 */
const PYRAMID_ROW = {
  id: PYRAMID_SOURCE_ID,
  publisher: PYRAMID_SOURCE.publisher,
  title: PYRAMID_SOURCE.title,
  table: PYRAMID_SOURCE.table,
  edition: PYRAMID_PUBLISHED_DAY ? `published ${PYRAMID_PUBLISHED_DAY}` : "",
  url: PYRAMID_SOURCE.sourceUrl,
  file: PYRAMID_SOURCE.fileName,
  sha256: PYRAMID_SOURCE.fileSha256,
  note: `Estimated usual resident population at 30 June by sex and single year of age, every year from mid-${PYRAMID_BASE_YEAR}. Used by the age pyramid pages and their CSV files.`
};

/** The population change files (/data/population-change/) read table MYEB3 of the same workbook. */
const CHANGE_ROW = {
  id: CHANGE_SOURCE_ID,
  publisher: CHANGE_SOURCE.publisher,
  title: CHANGE_SOURCE.title,
  table: CHANGE_SOURCE.table,
  edition: CHANGE_PUBLISHED_DAY ? `published ${CHANGE_PUBLISHED_DAY}` : "",
  url: CHANGE_SOURCE.sourceUrl,
  file: CHANGE_SOURCE.fileName,
  sha256: CHANGE_SOURCE.fileSha256,
  note: `Components of population change (births, deaths, internal and international moves in and out, other changes) for each twelve months to 30 June from mid-${CHANGE_BASE_YEAR}. Used by the population change pages and their CSV files.`
};

/** The pyramids of the United Kingdom, Great Britain, Northern Ireland and Scotland read table MYEB4 of ONS's UK edition. */
const UK_PYRAMID_ROW = {
  id: UK_PYRAMID_SOURCE_ID,
  publisher: UK_PYRAMID_SOURCE_DATA.publisher,
  title: UK_PYRAMID_SOURCE_DATA.title,
  table: "MYEB4",
  edition: UK_PYRAMID_PUBLISHED_DAY ? `published ${UK_PYRAMID_PUBLISHED_DAY}` : "",
  url: UK_PYRAMID_SOURCE_DATA.sourceUrl,
  file: UK_PYRAMID_SOURCE_DATA.fileName,
  sha256: UK_PYRAMID_SOURCE_DATA.fileSha256,
  note: `Estimated usual resident population at 30 June by sex and single year of age, every year from mid-${PYRAMID_BASE_YEAR}, for the United Kingdom, Great Britain and its four countries. Used by the pyramid pages and CSV files for the United Kingdom, Great Britain, Northern Ireland and Scotland.`
};

/** The Scottish and Northern Irish councils read tables MYEB1 and MYEB3 of the same UK edition (src/lib/uk-councils.ts). */
const UK_COUNCIL_ROWS = [
  {
    ...UK_PYRAMID_ROW,
    id: UK_COUNCIL_PYRAMID_SOURCE_ID,
    table: "MYEB1",
    note: `Estimated usual resident population at 30 June by sex and single year of age, every year from mid-${PYRAMID_BASE_YEAR}, for the 32 Scottish and 11 Northern Irish councils. Used by their pyramid pages, pyramid CSV files and, summed into age bands, their place CSV files; the median age in those files is worked out by UK Demographics from these single years of age.`
  },
  {
    ...UK_PYRAMID_ROW,
    id: UK_COUNCIL_TOTAL_SOURCE_ID,
    table: "MYEB3",
    note: `Estimated usual resident population at 30 June of every year from mid-${PYRAMID_BASE_YEAR}, all ages, for the 32 Scottish and 11 Northern Irish councils. Used by their place pages and place CSV files. Its components of change are not used.`
  }
];

/** The model's projection ranges (src/lib/projection-ranges.ts). */
const RANGES_ROW = [projectionRangesSource(projectionRanges().meta)];

/** The ids the nation downloads (/data/projections/<slug>.csv) cite. Empty while the UK release is off. */
const NATION_ROWS = nationProjectionSourceRows() as unknown as Array<Record<string, string>>;

export const GET: APIRoute = () =>
  csvResponse(toCsv(COLUMNS, [...(SOURCES as unknown as Array<Record<string, string>>), PYRAMID_ROW, CHANGE_ROW, UK_PYRAMID_ROW, ...UK_COUNCIL_ROWS, ...NI_ETHNIC_SOURCE_ROWS, ...SCOTLAND_ETHNIC_SOURCE_ROWS, ...RANGES_ROW, ...(projectionSourceRows() as unknown as Array<Record<string, string>>), ...NATION_ROWS]));
