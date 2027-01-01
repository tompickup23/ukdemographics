#!/usr/bin/env node
/**
 * generate_national_dashboards.mjs
 *
 * Generates enriched data files for ALL areas from ethnic-projections.json
 * and existing dashboard data. Fills gaps in crime/SEND/ASC/economic data.
 *
 * Every area map below is keyed on the areas in ethnic-projections.json, so the
 * area count is whatever that file carries and is never hard-coded here.
 *
 * Outputs:
 *   - economic-profile.json (Census 2021 economic activity, tenure, qualifications)
 *   - school-pressure.json (DfE School Census pupil ethnicity + projections)
 *   - housing-demand.json (Census 2021 RM134 tenure, and 2041 from the projected mix of groups)
 *   - health-demand.json (socioeconomic proxy for health demand)
 *   - dependency-ratios.json (employment rate as a working-age proxy)
 *   - language-projections.json (Census 2021 English proficiency)
 *   - fiscal-resilience.json (demographic change and service exposure scoring)
 *
 * It no longer computes a correlation of area asylum rates against area crime
 * rates. This site does not set nationality or immigration data against crime
 * (decision D7, 12 October 2026); tests/no-crime-correlation.test.ts keeps it so.
 *
 * Run: node scripts/model/generate_national_dashboards.mjs [--only <file>.json]
 *
 * --only writes that one output and leaves the others as committed (added 23 December
 * 2026, so school-pressure.json could move to the School Census edition the model reads
 * without regenerating the six other files, last written on 7 September 2026).
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { canonicalAreaCode } from '../lib/area-codes.mjs';

const DATA_DIR = resolve('src/data/live');

function readJSON(name) {
  const p = resolve(DATA_DIR, name);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, 'utf8'));
}

const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg >= 0 ? process.argv[onlyArg + 1] : null;

function writeJSON(name, data) {
  if (ONLY && name !== ONLY) {
    console.log(`  - ${name} (not written: --only ${ONLY})`);
    return;
  }
  writeFileSync(resolve(DATA_DIR, name), JSON.stringify(data, null, 2));
  console.log(`  ✓ ${name}`);
}

// ─── Load source data ───
const ep = readJSON('ethnic-projections.json');
const scenarioSummaries = readJSON('scenario-summaries.json');
const schoolValidation = readJSON('school-validation.json');
const localRoute = readJSON('local-route-latest.json');
const existingSend = readJSON('send-dashboard.json');
const existingAsc = readJSON('asc-dashboard.json');
const censusEnglish = readJSON('census-english-proficiency.json');

if (!ep) { console.error('ERROR: ethnic-projections.json not found'); process.exit(1); }

const areaCodes = Object.keys(ep.areas);
console.log(`Loaded ${areaCodes.length} areas from ethnic-projections.json\n`);

// Build region lookup from local-route-latest.
// Home Office local route data files Barnsley and Sheffield under the codes
// ONS reissued in 2025, while the area map here is keyed on the codes the
// Census 2021 model uses. Resolving on the way in is what keeps those two
// authorities from silently losing their region and their asylum rate.
const regionLookup = new Map();
if (localRoute?.areas) {
  for (const a of localRoute.areas) {
    regionLookup.set(canonicalAreaCode(a.areaCode), { regionName: a.regionName, countryName: a.countryName });
  }
}

// Build asylum rate lookup
const asylumLookup = new Map();
if (localRoute?.areas) {
  for (const a of localRoute.areas) {
    asylumLookup.set(canonicalAreaCode(a.areaCode), {
      supportedAsylum: a.supportedAsylum ?? 0,
      supportedAsylumRate: a.supportedAsylumRate ?? 0,
    });
  }
}

const NOW = new Date().toISOString().split('T')[0];

// ─── 1. Economic Profile ───
console.log('1. Generating economic-profile.json...');
{
  const areas = {};
  let populated = 0;

  for (const [code, data] of Object.entries(ep.areas)) {
    const ea = data.economicActivity;
    const ht = data.housingTenure;
    const qu = data.qualifications;
    const pop = data.current?.total_population;

    if (!ea && !ht && !qu) {
      areas[code] = { areaName: data.areaName, dataAvailable: false };
      continue;
    }
    populated++;

    // Compute weighted averages using ethnic composition
    const groups = data.current?.groups || {};
    let totalWeight = 0;
    let avgEmployment = 0, avgOwnership = 0, avgSocialRent = 0, avgDegree = 0, avgNoQuals = 0;

    for (const [group, pct] of Object.entries(groups)) {
      const w = pct / 100;
      totalWeight += w;
      const gKey = group.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        .replace('White British', 'White British')
        .replace('White Other', 'White Other');

      // Try multiple key formats
      const eaEntry = ea?.[gKey] || ea?.[group] || null;
      const htEntry = ht?.[gKey] || ht?.[group] || null;
      const quEntry = qu?.[gKey] || qu?.[group] || null;

      if (eaEntry) avgEmployment += (eaEntry.employmentRate ?? 0) * w;
      if (htEntry) {
        avgOwnership += (htEntry.ownershipRate ?? 0) * w;
        avgSocialRent += (htEntry.socialRentRate ?? 0) * w;
      }
      if (quEntry) {
        avgDegree += (quEntry.degreeOrAbovePct ?? 0) * w;
        avgNoQuals += (quEntry.noQualsPct ?? 0) * w;
      }
    }

    areas[code] = {
      areaName: data.areaName,
      population: pop,
      economicActivity: ea,
      housingTenure: ht,
      qualifications: qu,
      summary: {
        avgEmploymentRate: Math.round(avgEmployment * 10) / 10,
        avgOwnershipRate: Math.round(avgOwnership * 10) / 10,
        avgSocialRentRate: Math.round(avgSocialRent * 10) / 10,
        avgDegreeRate: Math.round(avgDegree * 10) / 10,
        avgNoQualsRate: Math.round(avgNoQuals * 10) / 10,
      }
    };
  }

  writeJSON('economic-profile.json', {
    source: 'Census 2021 via ethnic-projections.json (economicActivity, housingTenure, qualifications)',
    methodology: 'Ethnic group-level Census 2021 data extracted per local authority',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    populatedAreas: populated,
    areas
  });
}

// ─── 2. School Pressure ───
console.log('2. Generating school-pressure.json...');
{
  const areas = {};
  let withData = 0;

  for (const [code, data] of Object.entries(ep.areas)) {
    const school = data.schoolEthnicity;
    const impact = data.impactProjections;

    if (!school) {
      areas[code] = { areaName: data.areaName, dataAvailable: false };
      continue;
    }
    withData++;

    const wbiPupilsPct = school.groups?.['White British'] ?? null;
    const minorityPupilsPct = wbiPupilsPct != null ? (100 - wbiPupilsPct) : null;

    areas[code] = {
      areaName: data.areaName,
      dataAvailable: true,
      year: school.year,
      totalPupils: school.totalPupils,
      wbiPupilsPct,
      minorityPupilsPct,
      ealDemandGrowthPp: impact?.schoolDiversity?.ealDemandGrowthPp ?? null,
      projectedMinorityPupils2041Pct: impact?.schoolDiversity?.projectedMinorityPupils2041Pct ?? null,
      currentMinorityPupilsPct: impact?.schoolDiversity?.currentMinorityPupilsPct ?? null,
      wbiGap: school.wbiGap,
      insight: school.insight,
      pupilGroups: school.groups,
      schoolDiversityImplication: impact?.schoolDiversity?.implication ?? null,
    };
  }

  const schoolYears = [...new Set(Object.values(areas).filter((a) => a.dataAvailable).map((a) => a.year))].sort();
  if (schoolYears.length !== 1) {
    console.error(`ERROR: school-pressure.json would mix School Census editions: ${schoolYears.join(', ')}`);
    process.exit(1);
  }
  writeJSON('school-pressure.json', {
    source: `DfE School Census ${schoolYears[0]} via ethnic-projections.json`,
    methodology: 'School ethnic composition from DfE data, projected minority growth from Hamilton-Perry model',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    areasWithData: withData,
    caveat: `School data available for ${withData} areas with DfE calibration. Others pending data expansion.`,
    areas
  });
}

// ─── 3. Housing Demand ───
// 2021 is the council's own row in Census 2021 table RM134 (households by tenure and ethnic
// group of the Household Reference Person). 2041 holds each group's 2021 tenure fixed and
// scales its households by the change in its projected share of the population.
// Until January 2027 this section read housingTenure in ethnic-projections.json, which holds
// rates for four of the six groups, so the Asian and Black groups added nothing.
console.log('3. Generating housing-demand.json...');
{
  const rm134 = readJSON('census-tenure-ethnic.json');
  const successors = JSON.parse(readFileSync(resolve('src/data/lookups/lad22-to-lad23.json'), 'utf8')).successors;

  const TENURES = {
    ownership: 'Owned',
    socialRent: 'Rented: Social rented',
    privateRent: 'Rented: Private rented or lives rent free',
  };
  const TENURE_KEYS = Object.keys(TENURES);
  const GROUP_ROWS = {
    white_british: ['White: English, Welsh, Scottish, Northern Irish or British'],
    white_other: ['White: Irish', 'White: Gypsy or Irish Traveller, Roma or Other White'],
    asian: ['Asian, Asian British or Asian Welsh'],
    black: ['Black, Black British, Black Welsh, Caribbean or African'],
    mixed: ['Mixed or Multiple ethnic groups'],
    other: ['Other ethnic group'],
  };

  const round1 = (n) => Math.round(n * 10) / 10;
  const sum = (list) => list.reduce((s, n) => s + n, 0);

  /** Households by tenure, added over whole RM134 areas and group rows. Stops on a missing cell. */
  function households(sources, rows) {
    const cell = (code, row, key) => {
      const n = rm134.areas[code].byEthnic[row]?.[key];
      if (!Number.isInteger(n)) throw new Error(`RM134 ${code}: no count for "${row}", "${key}"`);
      return n;
    };
    const add = (key) => sum(sources.flatMap((code) => rows.map((row) => cell(code, row, key))));
    const out = { total: add('Total') };
    for (const t of TENURE_KEYS) out[t] = add(TENURES[t]);
    if (sum(TENURE_KEYS.map((t) => out[t])) !== out.total) {
      throw new Error(`RM134 ${sources.join('+')}: tenures do not add up to the total for ${rows.join(', ')}`);
    }
    return out;
  }

  const shares = (h) => {
    const total = sum(TENURE_KEYS.map((t) => h[t]));
    return Object.fromEntries(TENURE_KEYS.map((t) => [t, (h[t] / total) * 100]));
  };
  const published = (s) => ({
    ownershipPct: round1(s.ownership),
    socialRentPct: round1(s.socialRent),
    privateRentPct: round1(s.privateRent),
  });

  const areas = {};
  let withData = 0;

  for (const [code, data] of Object.entries(ep.areas)) {
    // The council's own row, or every one of the 2022 districts it replaced. Never an estimate.
    const predecessors = successors[code]?.predecessors;
    const sources = rm134.areas[code] ? [code] : (predecessors ?? []).map((p) => p.code);
    if (!sources.length || sources.some((c) => !rm134.areas[c])) {
      areas[code] = { areaName: data.areaName, dataAvailable: false };
      continue;
    }
    withData++;

    const total = households(sources, ['Total']);
    const byGroup = Object.fromEntries(Object.entries(GROUP_ROWS).map(([g, rows]) => [g, households(sources, rows)]));
    for (const key of ['total', ...TENURE_KEYS]) {
      const added = sum(Object.values(byGroup).map((h) => h[key]));
      if (added !== total[key]) throw new Error(`RM134 ${code} ${data.areaName}: six groups add up to ${added} for ${key}, not ${total[key]}`);
    }
    const now = shares(total);

    // No 2041 tenure where the council's 2041 figure is stopped (withheldYears in the projection file).
    const proj2041 = (data.withheldYears ?? []).includes(2041) ? null : data.projections?.['2041'];
    let then = null;
    if (proj2041) {
      const scaled = Object.fromEntries(TENURE_KEYS.map((t) => [t, 0]));
      for (const [group, h] of Object.entries(byGroup)) {
        if (h.total === 0) continue;
        const from = data.current.groups[group];
        const to = proj2041[group];
        if (!(from > 0) || !Number.isFinite(to)) {
          throw new Error(`${code} ${data.areaName}: ${h.total} ${group} households but shares of ${from} in 2021 and ${to} in 2041`);
        }
        for (const t of TENURE_KEYS) scaled[t] += h[t] * (to / from);
      }
      then = shares(scaled);
    }

    const impact = data.impactProjections;
    areas[code] = {
      areaName: data.areaName,
      dataAvailable: true,
      population: data.current?.total_population,
      households: total.total,
      ...(sources[0] === code ? {} : { derivedFrom: predecessors.map((p) => ({ code: p.code, name: p.name })) }),
      currentTenure: published(now),
      projectedTenure2041: then ? published(then) : null,
      socialRentChangePp: then ? round1(then.socialRent - now.socialRent) : null,
      foreignBornGrowthPp: impact?.housingDemand?.foreignBornGrowthPp ?? null,
      housingImplication: impact?.housingDemand?.implication ?? null,
    };
  }

  writeJSON('housing-demand.json', {
    source: "ONS, Census 2021, RM134 Tenure by ethnic group, Household Reference Persons; 2041 from this site's projected shares by ethnic group (ethnic-projections.json)",
    methodology: "2021: the council's households in each tenure as a share of all its households, from the Total row of RM134. A council formed in April 2023 is the sum of the districts it replaced. 2041: each ethnic group's households in 2021, by the ethnic group of the Household Reference Person, are scaled by the change in the group's projected share of the population between 2021 and 2041, with the group's 2021 tenure held fixed, and the shares are worked out again from the sum.",
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    areasWithData: withData,
    caveat: 'The 2041 figures are an assumption about the mix of groups, not a forecast of housing. They take no account of house building, prices, policy, household size or any change in tenure within a group. Private rent includes households living rent free. No 2041 figure is given where the projected shares for 2041 are stopped.',
    areas
  });
}

// ─── 4. Health Demand ───
console.log('4. Generating health-demand.json...');
{
  // Health data in ethnic-projections has sentinel values (100/0).
  // Use qualifications + economic activity as proxies for health demand.
  // Areas with low employment + low qualifications = higher health demand.
  const areas = {};
  let withData = 0;

  for (const [code, data] of Object.entries(ep.areas)) {
    const ea = data.economicActivity;
    const qu = data.qualifications;
    const impact = data.impactProjections;

    if (!ea && !qu) {
      areas[code] = { areaName: data.areaName, dataAvailable: false };
      continue;
    }
    withData++;

    // Compute health demand proxy from socioeconomic factors
    const groups = data.current?.groups || {};
    let weightedEmployment = 0, weightedNoQuals = 0;

    for (const [group, pct] of Object.entries(groups)) {
      const w = pct / 100;
      const gKey = group.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        .replace('White British', 'White British').replace('White Other', 'White Other');
      const eaEntry = ea?.[gKey] || ea?.[group];
      const quEntry = qu?.[gKey] || qu?.[group];
      if (eaEntry) weightedEmployment += (eaEntry.employmentRate ?? 0) * w;
      if (quEntry) weightedNoQuals += (quEntry.noQualsPct ?? 0) * w;
    }

    // Health demand score: inverse of employment + education (higher = more demand)
    const healthDemandScore = Math.round((100 - weightedEmployment) * 0.5 + weightedNoQuals * 0.5);

    areas[code] = {
      areaName: data.areaName,
      dataAvailable: true,
      population: data.current?.total_population,
      healthDemandScore,
      avgEmploymentRate: Math.round(weightedEmployment * 10) / 10,
      avgNoQualsRate: Math.round(weightedNoQuals * 10) / 10,
      interpreterDemandGrowthPp: impact?.interpreterDemand?.nonEnglishGrowthPp ?? null,
      interpreterImplication: impact?.interpreterDemand?.implication ?? null,
      note: 'Health demand score is a proxy computed from economic activity and qualification levels. Direct NHS cost data by ethnicity at LA level is not publicly available.',
    };
  }

  writeJSON('health-demand.json', {
    source: 'Census 2021 economic activity and qualifications as health demand proxy',
    methodology: 'Health demand score = f(employment rate, qualification levels) by ethnic group, weighted by composition',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    areasWithData: withData,
    caveat: 'Direct NHS cost data by ethnicity at LA level is not available. This uses socioeconomic proxies (employment, qualifications) correlated with health outcomes.',
    areas
  });
}

// ─── 5. Language Projections ───
console.log('5. Generating language-projections.json...');
{
  const areas = {};
  let withData = 0;

  for (const [code, data] of Object.entries(ep.areas)) {
    const proficiency = data.englishProficiency;
    const impact = data.impactProjections;

    if (!proficiency || typeof proficiency !== 'object') {
      areas[code] = { areaName: data.areaName, dataAvailable: false };
      continue;
    }
    withData++;

    // Extract proficiency levels
    const levels = {};
    for (const [k, v] of Object.entries(proficiency)) {
      if (k !== 'source') levels[k] = v;
    }

    // This file carries no projection of language. It used to publish
    // projectedNonEnglishIncrease, which was the fall in the White British
    // share 2021 to 2041 with its sign flipped: an ethnic group number under a
    // language label. The site models ethnic group and nothing else, so the
    // only honest language figures here are the Census 2021 observations.
    areas[code] = {
      areaName: data.areaName,
      dataAvailable: true,
      currentProficiency: levels,
      nonEnglishGrowthPp: impact?.interpreterDemand?.nonEnglishGrowthPp ?? null,
      interpreterImplication: impact?.interpreterDemand?.implication ?? null,
    };
  }

  writeJSON('language-projections.json', {
    source: 'Census 2021 English proficiency (TS029) via ethnic-projections.json',
    methodology: 'Observed Census 2021 proficiency in English per local authority. No projection of language is published: the site projects ethnic group and nothing else, and ethnic composition change is not a measure of language change. nonEnglishGrowthPp is null for every area because no upstream script writes it.',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    areasWithData: withData,
    areas
  });
}

// ─── 6. Fiscal Resilience / Service Demand Scoring ───
console.log('6. Generating fiscal-resilience.json...');
{
  const areas = {};

  for (const [code, data] of Object.entries(ep.areas)) {
    const impact = data.impactProjections;
    const shift = data.shiftShare;
    const diversity = data.diversityIndex;
    const wbi2021 = data.current?.groups?.white_british ?? 100;
    const wbi2041 = data.projections?.['2041']?.white_british ?? wbi2021;
    const wbiChange = wbi2041 - wbi2021;
    const pop = data.current?.total_population ?? 0;
    const asylum = asylumLookup.get(code);

    // Service demand pressure score (0-100)
    // Higher = more pressure from demographic change
    let pressureScore = 0;

    // Rapid ethnic change (+20 max)
    pressureScore += Math.min(20, Math.abs(wbiChange) * 1.5);

    // High asylum concentration (+20 max)
    const asylumRate = asylum?.supportedAsylumRate ?? 0;
    pressureScore += Math.min(20, asylumRate * 0.5);

    // School diversity pressure (+20 max)
    const schoolPressure = impact?.schoolDiversity?.ealDemandGrowthPp ?? 0;
    pressureScore += Math.min(20, schoolPressure * 1.0);

    // Non-English main language (+20 max)
    // An observed level, not a projection. The site projects ethnic group and
    // nothing else, so there is no honest projection of language to read here:
    // the field this component used to read, impactProjections.interpreter-
    // Demand.nonEnglishGrowthPp, is written by no script and scored 0 for every
    // area. Census 2021 TS029 is the measured share of residents aged 3 and
    // over whose main language is not English, so 20 points is a 20% share.
    const nonEnglishPct = censusEnglish?.areas?.[code]?.nonEnglishPct ?? 0;
    pressureScore += Math.min(20, nonEnglishPct * 1.0);

    // Foreign-born growth / housing pressure (+20 max)
    const housingPressure = impact?.housingDemand?.foreignBornGrowthPp ?? 0;
    pressureScore += Math.min(20, housingPressure * 0.5);

    pressureScore = Math.round(Math.min(100, pressureScore));

    // Demographic change velocity
    const velocity = Math.round(Math.abs(wbiChange / 20 * 100)); // pp change / 20 years, normalized

    // Category
    let category = 'Stable';
    if (pressureScore >= 70) category = 'High Pressure';
    else if (pressureScore >= 45) category = 'Moderate Pressure';
    else if (pressureScore >= 25) category = 'Low Pressure';

    areas[code] = {
      areaName: data.areaName,
      population: pop,
      serviceDemandPressureScore: pressureScore,
      category,
      demographicChangeVelocity: velocity,
      wbiChange2021to2041: Math.round(wbiChange * 10) / 10,
      asylumRate: asylumRate,
      nonEnglishPct: nonEnglishPct,
      diversityIndex: diversity?.entropy ?? null,
      diversityLevel: diversity?.diversityLevel ?? null,
      components: {
        ethnicChangeContribution: Math.round(Math.min(20, Math.abs(wbiChange) * 1.5)),
        asylumConcentration: Math.round(Math.min(20, asylumRate * 0.5)),
        schoolPressure: Math.round(Math.min(20, schoolPressure * 1.0)),
        languagePressure: Math.round(Math.min(20, nonEnglishPct * 1.0)),
        housingPressure: Math.round(Math.min(20, housingPressure * 0.5)),
      }
    };
  }

  // Rank areas by pressure score
  const ranked = Object.entries(areas).sort((a, b) => b[1].serviceDemandPressureScore - a[1].serviceDemandPressureScore);
  ranked.forEach(([code, data], i) => { data.pressureRank = i + 1; });

  writeJSON('fiscal-resilience.json', {
    source: 'Composite scoring from ethnic-projections.json, local-route-latest.json, census-english-proficiency.json',
    methodology: 'Service demand pressure score (0-100) from 5 components: White British share change 2021 to 2041 times 1.5, supported asylum rate per 10,000 times 0.5, EAL demand growth in percentage points times 1.0, share of residents aged 3 and over whose main language is not English (Census 2021 TS029) times 1.0, foreign-born growth in percentage points times 0.5. Each component is capped at 20 points and the total is capped at 100. Two components are observed levels (asylum rate, non-English main language) and three are projected or observed changes.',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    highPressureAreas: ranked.filter(([_, d]) => d.category === 'High Pressure').length,
    moderatePressureAreas: ranked.filter(([_, d]) => d.category === 'Moderate Pressure').length,
    top10: ranked.slice(0, 10).map(([code, d]) => ({ code, name: d.areaName, score: d.serviceDemandPressureScore })),
    areas
  });
}

// ─── 8. Dependency Ratios ───
console.log('8. Generating dependency-ratios.json...');
{
  // We don't have age structure in ethnic-projections.json directly.
  // But scenario-summaries.json may have age data.
  // For now, compute from what we have: population + working-age proxy from economic activity.

  const areas = {};

  for (const [code, data] of Object.entries(ep.areas)) {
    const pop = data.current?.total_population ?? 0;
    const ea = data.economicActivity;

    // Use economically active population as a rough working-age proxy
    // Average employment rate across groups gives an indication of working-age share
    const groups = data.current?.groups || {};
    let weightedEmployment = 0;
    for (const [group, pct] of Object.entries(groups)) {
      const w = pct / 100;
      const gKey = group.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        .replace('White British', 'White British').replace('White Other', 'White Other');
      const entry = ea?.[gKey] || ea?.[group];
      if (entry) weightedEmployment += (entry.employmentRate ?? 0) * w;
    }

    areas[code] = {
      areaName: data.areaName,
      population: pop,
      avgEmploymentRate: Math.round(weightedEmployment * 10) / 10,
      // Dependency ratio requires age structure, so flag as estimate
      note: 'Full age-structure dependency ratios require ONS SNPP single-year-of-age data. This provides employment rate as a proxy.',
    };
  }

  writeJSON('dependency-ratios.json', {
    source: 'ethnic-projections.json economic activity data',
    methodology: 'Employment rate by ethnic group as proxy for working-age population share. Full dependency ratios require SNPP age structure data (pipeline pending).',
    lastUpdated: NOW,
    totalAreas: areaCodes.length,
    caveat: 'These are proxy estimates. Proper dependency ratios (ages 0-15 + 65+) / (16-64) require SNPP single-year-of-age data not yet integrated.',
    areas
  });
}

console.log(`\n✓ All dashboards generated. ${areaCodes.length} areas processed.`);
