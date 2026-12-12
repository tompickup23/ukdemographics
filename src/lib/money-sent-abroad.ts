/**
 * Money sent abroad: readers and charts for /migration/money-sent-abroad/.
 *
 * Reads src/data/live/money-sent-abroad.json (scripts/build/build-money-sent-abroad.mjs).
 * Four series, each in the unit its publisher uses: ONS in £ million by calendar year,
 * the State Bank of Pakistan in US$ million by Pakistan fiscal year, Eurostat in euro
 * million by calendar year, DWP in £ million by UK financial year. Nothing here converts
 * a currency, adjusts for prices or adds one series to another.
 */
import data from "../data/live/money-sent-abroad.json";

export type YearValue = { year: number; value: number };
export type EsValue = { year: number; value: number | null; status?: string };

export const ons = data.ons;
export const pakistan = data.pakistan;
export const eurostat = data.eurostat;
export const pension = data.pension;

const r1 = (n: number) => Math.round(n * 10) / 10;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Whole millions with thousands separators. */
export const fmtM = (n: number) => Math.round(n).toLocaleString("en-GB");
export const gbpM = (n: number) => `£${fmtM(n)} million`;
export const usdM = (n: number) => `US$${fmtM(n)} million`;
export const eurM = (n: number) => `€${n.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} million`;
export const eurOne = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const sbpM = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ONS ---------------------------------------------------------------------------------

export const onsPayments: YearValue[] = ons.payments.values;
export const onsReceipts: YearValue[] = ons.receipts.values;
export const onsLatest = (() => {
  const p = onsPayments[onsPayments.length - 1];
  const r = onsReceipts.find((v) => v.year === p.year)!;
  return { year: p.year, paid: p.value, received: r.value };
})();
export const onsFirst = { year: onsPayments[0].year, paid: onsPayments[0].value, received: onsReceipts[0].value };

// Pakistan ----------------------------------------------------------------------------

export type SbpValue = { fiscal_year: string; value: number; ref: { sheet: string; cell: string } };
export const pakistanValues: SbpValue[] = pakistan.values;
export const pakistanLatest = pakistanValues[pakistanValues.length - 1];
export const pakistanBreak = pakistan.breaks[0];
export const pakistanBeforeBreak = pakistanValues[pakistanValues.findIndex((v) => v.fiscal_year === pakistanBreak.from) - 1];
export const pakistanAtBreak = pakistanValues.find((v) => v.fiscal_year === pakistanBreak.from)!;
/** "2025/26" read as "July 2025 to June 2026". */
export function fiscalLong(fy: string): string {
  const [start, end] = fy.split("/");
  return `July ${start} to June ${start.slice(0, 2)}${end}`;
}

// Eurostat ----------------------------------------------------------------------------

export const esLatestYear: number = eurostat.latest_year;
export const esEu27Latest = (eurostat.eu27 as EsValue[]).find((v) => v.year === esLatestYear)!;
export const esEu27: EsValue[] = eurostat.eu27 as EsValue[];
/** The number of member states in Eurostat's EU aggregate, read from its label. */
export const esEuCount = Number(/(\d+) countries/.exec(eurostat.eu27_label)?.[1]);
export const esCountriesLatest = (eurostat.countries as { geo: string; label: string; values: EsValue[] }[])
  .map((c) => ({ geo: c.geo, label: c.label, value: c.values.find((v) => v.year === esLatestYear)?.value ?? null }))
  .filter((c): c is { geo: string; label: string; value: number } => typeof c.value === "number" && c.value > 0)
  .sort((a, b) => b.value - a.value);
export function esSeries(geo: string): EsValue[] {
  const c = (eurostat.countries as { geo: string; values: EsValue[] }[]).find((x) => x.geo === geo);
  return c ? c.values : [];
}
export const esLabel = (geo: string) =>
  (eurostat.countries as { geo: string; label: string }[]).find((c) => c.geo === geo)?.label ?? geo;

// DWP ---------------------------------------------------------------------------------

export type PensionValue = { period: string; value: number };
export const pensionValues: PensionValue[] = pension.values;
export const pensionLatest = pensionValues[pensionValues.length - 1];
export const pensionFirst = pensionValues[0];

// Context quoted on the page ----------------------------------------------------------

/** How the Migration Advisory Committee's fiscal model allows for remittances. */
export const MAC_REMITTANCES = {
  author: "Migration Advisory Committee",
  title: "The Fiscal Impact of Immigration: Static and Dynamic Estimates for the UK",
  date: "December 2025",
  year: 2025,
  url: "https://assets.publishing.service.gov.uk/media/6938108633c7ace9c4a41e42/The_Fiscal_Impact_of_Immigration_Final__1_.pdf",
  quote: "for migrants we reduce disposable income by a further 1.5% to account for remittances",
  locator: "p.13; the method is in Appendix A.4, p.53",
  share_quote: "23.7% reported sending any remittance abroad over the last 12 months",
  share_locator: "Appendix A.4, p.53, from Understanding Society Wave 13"
} as const;

/** Sources looked at and not charted, with the reason for each. */
export const NOT_CHARTED = [
  {
    name: "India",
    reason: "The Reserve Bank of India gives the UK's share of money received only in occasional surveys, not a yearly amount from the UK."
  },
  {
    name: "Bangladesh and the Philippines",
    reason: "Their central banks' sites refuse automated reading, so their figures were not read for this page."
  },
  {
    name: "Nigeria, Sri Lanka and Ghana",
    reason: "No table by sending country was found from their central banks."
  },
  {
    name: "World Bank bilateral estimates",
    reason: "These are modelled from the number of migrants in each country and their incomes, not measured, so they are not used."
  }
] as const;

// Charts ------------------------------------------------------------------------------

function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const tickText = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString("en-GB")}bn` : `${v}m`);

/** ONS: paid abroad and received from abroad, two lines, £ million. */
export function renderOnsSvg(idBase: string): string {
  const W = 480, H = 270, L = 46, R = 12, T = 14, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const y0 = onsPayments[0].year, y1 = onsPayments[onsPayments.length - 1].year;
  const hi = niceMax(Math.max(...onsPayments.map((v) => v.value), ...onsReceipts.map((v) => v.value)));
  const x = (yr: number) => r1(L + ((yr - y0) / (y1 - y0)) * pw);
  const y = (v: number) => r1(T + ph - (v / hi) * ph);
  const path = (vals: YearValue[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(v.year)} ${y(v.value)}`).join(" ");
  const parts: string[] = [];
  parts.push(`<svg class="ms-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">Transfers by UK households paid abroad and received from abroad, ${y0} to ${y1}, £ million</title>`);
  parts.push(
    `<desc id="${idBase}-d">${esc(
      `Paid abroad rose from ${gbpM(onsFirst.paid)} in ${y0} to ${gbpM(onsLatest.paid)} in ${y1}. Received from abroad rose from ${gbpM(onsFirst.received)} to ${gbpM(onsLatest.received)}. Every value is in the table below the chart.`
    )}</desc>`
  );
  for (let i = 0; i <= 4; i++) {
    const v = (hi / 4) * i;
    parts.push(`<line class="${i ? "ms-grid" : "ms-axis"}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" />`);
    parts.push(`<text class="ms-tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${i ? tickText(v) : "£0"}</text>`);
  }
  for (let yr = Math.ceil(y0 / 5) * 5; yr <= y1; yr += 5) {
    parts.push(`<text class="ms-tick" x="${x(yr)}" y="${H - B + 18}" text-anchor="middle">${yr}</text>`);
  }
  parts.push(`<path class="ms-line ms-line-out" d="${path(onsPayments)}" />`);
  parts.push(`<path class="ms-line ms-line-in" d="${path(onsReceipts)}" />`);
  parts.push(`<text class="ms-label ms-label-out" x="${x(y1) - 4}" y="${y(onsLatest.paid) - 8}" text-anchor="end">Paid abroad</text>`);
  parts.push(`<text class="ms-label ms-label-in" x="${x(y1) - 4}" y="${y(onsLatest.received) + 30}" text-anchor="end">Received from abroad</text>`);
  parts.push(`</svg>`);
  return parts.join("");
}

/** Vertical bars by period, with an optional break line before one period. */
function renderBars(
  idBase: string,
  vals: { label: string; value: number }[],
  opts: { title: string; desc: string; unitTick: (v: number) => string; breakAt?: string; breakText?: string; tickEvery: number }
): string {
  const W = 480, H = 270, L = 50, R = 10, T = 22, B = 40;
  const pw = W - L - R, ph = H - T - B;
  const hi = niceMax(Math.max(...vals.map((v) => v.value)));
  const step = pw / vals.length;
  const y = (v: number) => r1(T + ph - (v / hi) * ph);
  const parts: string[] = [];
  parts.push(`<svg class="ms-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">${esc(opts.title)}</title>`);
  parts.push(`<desc id="${idBase}-d">${esc(opts.desc)}</desc>`);
  for (let i = 0; i <= 4; i++) {
    const v = (hi / 4) * i;
    parts.push(`<line class="${i ? "ms-grid" : "ms-axis"}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" />`);
    parts.push(`<text class="ms-tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${opts.unitTick(v)}</text>`);
  }
  vals.forEach((v, i) => {
    const top = y(v.value);
    parts.push(`<rect class="ms-bar" x="${r1(L + i * step + step * 0.12)}" y="${top}" width="${r1(step * 0.76)}" height="${r1(Math.max(T + ph - top, 0.5))}" />`);
    if (i % opts.tickEvery === 0) {
      const tx = r1(L + i * step + step / 2);
      // A label that would run past the right edge is drawn ending at the edge instead.
      const nearEnd = tx + v.label.length * 3.6 > W - 2;
      parts.push(`<text class="ms-tick" x="${nearEnd ? W - 2 : tx}" y="${H - B + 18}" text-anchor="${nearEnd ? "end" : "middle"}">${esc(v.label)}</text>`);
    }
  });
  if (opts.breakAt) {
    const i = vals.findIndex((v) => v.label === opts.breakAt);
    if (i > 0) {
      const bx = r1(L + i * step);
      parts.push(`<line class="ms-break" x1="${bx}" x2="${bx}" y1="${T - 8}" y2="${T + ph}" />`);
      parts.push(`<text class="ms-label" x="${bx - 4}" y="${T - 10}" text-anchor="end">${esc(opts.breakText ?? "")}</text>`);
    }
  }
  parts.push(`</svg>`);
  return parts.join("");
}

/** State Bank of Pakistan, U.K. row, US$ million by fiscal year, with the July 2019 break. */
export function renderPakistanSvg(idBase: string): string {
  const first = pakistanValues[0];
  return renderBars(
    idBase,
    pakistanValues.map((v) => ({ label: v.fiscal_year, value: v.value })),
    {
      title: `Workers' remittances received in Pakistan from the UK, ${first.fiscal_year} to ${pakistanLatest.fiscal_year}, US$ million`,
      desc: `From ${usdM(first.value)} in ${first.fiscal_year} to ${usdM(pakistanLatest.value)} in ${pakistanLatest.fiscal_year}. A line marks July 2019, when the State Bank began recording each remittance by the sender's own country: ${usdM(pakistanBeforeBreak.value)} in ${pakistanBeforeBreak.fiscal_year} on the old basis, ${usdM(pakistanAtBreak.value)} in ${pakistanAtBreak.fiscal_year} on the new. Every value is in the table below the chart.`,
      unitTick: (v) => (v ? `$${tickText(v)}` : "$0"),
      breakAt: pakistanBreak.from,
      breakText: "New basis from July 2019",
      tickEvery: 12
    }
  );
}

/** DWP State Pension paid to people abroad, £ million by financial year. */
export function renderPensionSvg(idBase: string): string {
  return renderBars(
    idBase,
    pensionValues.map((v) => ({ label: v.period, value: v.value })),
    {
      title: `State Pension paid to people whose address was outside Great Britain or not known, ${pensionFirst.period} to ${pensionLatest.period}, £ million`,
      desc: `From ${gbpM(pensionFirst.value)} in ${pensionFirst.period} to ${gbpM(pensionLatest.value)} in ${pensionLatest.period}, in the money of each year. Every value is in the table below the chart.`,
      unitTick: (v) => (v ? `£${tickText(v)}` : "£0"),
      tickEvery: 6
    }
  );
}

/** Eurostat: each reporting country's receipts from the UK in the latest year, horizontal bars. */
export function renderEurostatSvg(idBase: string): string {
  const rows = esCountriesLatest;
  const rowH = 17, W = 480, L = 138, R = 64, T = 6;
  const H = T + rows.length * rowH + 8;
  const hi = niceMax(rows[0].value);
  const pw = W - L - R;
  const parts: string[] = [];
  parts.push(`<svg class="ms-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${idBase}-t ${idBase}-d">`);
  parts.push(`<title id="${idBase}-t">Personal transfers received from the UK by each reporting country, ${esLatestYear}, euro million</title>`);
  parts.push(
    `<desc id="${idBase}-d">${esc(
      `${rows.length} countries report a figure above zero for ${esLatestYear}. The largest is ${rows[0].label} at ${eurM(rows[0].value)}, then ${rows[1].label} at ${eurM(rows[1].value)} and ${rows[2].label} at ${eurM(rows[2].value)}. Every value is in the table below the chart.`
    )}</desc>`
  );
  rows.forEach((r, i) => {
    const yy = T + i * rowH;
    const w = r1((r.value / hi) * pw);
    parts.push(`<text class="ms-tick" x="${L - 6}" y="${yy + 12}" text-anchor="end">${esc(r.label)}</text>`);
    parts.push(`<rect class="ms-bar" x="${L}" y="${yy + 2}" width="${Math.max(w, 0.5)}" height="${rowH - 5}" />`);
    parts.push(`<text class="ms-tick" x="${r1(L + w + 4)}" y="${yy + 12}">${esc(r.value.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</text>`);
  });
  parts.push(`</svg>`);
  return parts.join("");
}
