/**
 * Fetch the ONS Open Geography Portal lookups the area registry is built from, and hold
 * each one as served, with a source record beside it.
 *
 *   node scripts/fetch/fetch-area-lookups.mjs
 *
 * Output: data/geography/lookups/<key>.json (the rows) and <key>.source.json (publisher,
 * title, service, retrieved, sha256, count). scripts/build/build-area-registry.mjs reads
 * them and checks each sha256 before it writes anything.
 *
 * These are attribute tables, no geometry. They change when ONS issues a new edition
 * (each December and after a reorganisation), so a refresh is a change of edition here,
 * a rerun, and a read of the registry diff.
 *
 * The council list itself is not fetched here: it is the 361 codes of
 * data/geography/lad26-uk-bsc.geojson, which the maps already hold.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ORG = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services";
const OUT = "data/geography/lookups";

/** Each lookup: the service name, the publisher's title, and the fields kept. */
export const LOOKUPS = [
  {
    key: "lad-to-country",
    service: "LAD26_CTRY26_UK_LU",
    title: "Local Authority District to Country (December 2026) Lookup in the UK",
    edition: "December 2026",
    extent: "United Kingdom"
  },
  {
    key: "lad-to-region",
    service: "LAD25_RGN25_EN_LU_v2",
    title: "Local Authority District to Region (April 2025) Lookup in EN (V2)",
    edition: "April 2025",
    extent: "England"
  },
  {
    key: "lad-to-county",
    service: "LAD26_CTY26_EN_LU",
    title: "Local Authority District to County (December 2026) Lookup in EN",
    edition: "December 2026",
    extent: "England"
  },
  {
    key: "lad-to-combined-authority",
    service: "LAD26_CAUTH26_EN_LU",
    title: "Local Authority District to Combined Authority (December 2026) Lookup in EN",
    edition: "December 2026",
    extent: "England"
  },
  {
    key: "lad-to-police-force-area",
    service: "LAD26_CSP26_PFA26_EW_LU",
    title: "Local Authority District to Community Safety Partnership to PFA (December 2026) Lookup in EW",
    edition: "December 2026",
    extent: "England and Wales"
  }
];

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "area-lookup-fetch" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = await r.json();
      if (json.error) throw new Error(JSON.stringify(json.error));
      return json;
    } catch (err) {
      if (attempt === 3) throw new Error(`${url}: ${err.message}`);
      await new Promise((done) => setTimeout(done, 1500 * attempt));
    }
  }
}

async function fetchLookup(lookup) {
  const layer = `${ORG}/${lookup.service}/FeatureServer/0`;
  const meta = await getJson(`${layer}?f=json`);
  // Code and name fields only: the object id and the Welsh names are dropped.
  const fields = meta.fields.map((f) => f.name).filter((n) => /(CD|NM)$/.test(n) && !/NMW$/.test(n));
  const order = fields[0];
  const rows = [];
  for (let offset = 0; ; ) {
    const url =
      `${layer}/query?where=1%3D1&outFields=${fields.join("%2C")}&returnGeometry=false` +
      `&orderByFields=${order}&resultRecordCount=1000&resultOffset=${offset}&f=json`;
    const page = await getJson(url);
    for (const f of page.features) rows.push(f.attributes);
    if (!page.exceededTransferLimit || page.features.length === 0) break;
    offset += page.features.length;
  }
  const body = JSON.stringify({ fields, rows }, null, 1) + "\n";
  const source = {
    publisher: "Office for National Statistics",
    title: lookup.title,
    edition: lookup.edition,
    extent: lookup.extent,
    service: layer,
    retrieved: new Date().toISOString(),
    sha256: createHash("sha256").update(body).digest("hex"),
    count: rows.length,
    fields,
    licence: "Open Government Licence v3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    attribution: "Source: Office for National Statistics licensed under the Open Government Licence v3.0."
  };
  writeFileSync(join(OUT, `${lookup.key}.json`), body);
  writeFileSync(join(OUT, `${lookup.key}.source.json`), JSON.stringify(source, null, 2) + "\n");
  console.log(`${lookup.key}: ${rows.length} rows, fields ${fields.join(", ")}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  for (const lookup of LOOKUPS) await fetchLookup(lookup);
}
