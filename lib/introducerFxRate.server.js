import { introducerDeploymentStatus } from "./introducerRestrictedActions.server.js";

const HMRC_BASE = "https://www.trade-tariff.service.gov.uk/api/v2/exchange_rates/files";
const POLICY_TABLE = "professional_introducer_voice_policy";
const MAX_CSV_BYTES = 256_000;

export class IntroducerFxRateError extends Error {
  constructor(code = "fx_rate_unavailable") {
    super(code);
    this.name = "IntroducerFxRateError";
    this.code = code;
  }
}

function londonMonth(now) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  if (!year || !month) throw new IntroducerFxRateError();
  return {
    period: `${year}-${month}-01`,
    year,
    monthNumber: Number(month),
    monthKey: `${year}-${month}`,
  };
}

function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new IntroducerFxRateError();
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    if (row.some((value) => value.length)) rows.push(row);
  }
  return rows;
}

function parseHmrcDate(value) {
  const match = String(value || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

export function parseHmrcUsdPerGbpCsv(csv, expectedMonth) {
  if (typeof csv !== "string" || Buffer.byteLength(csv, "utf8") > MAX_CSV_BYTES) {
    throw new IntroducerFxRateError();
  }
  const rows = parseCsv(csv);
  const headers = rows.shift()?.map((value) => value.trim()) || [];
  const codeIndex = headers.indexOf("Currency Code");
  const rateIndex = headers.indexOf("Currency Units per £1");
  const startIndex = headers.indexOf("Start date");
  const endIndex = headers.indexOf("End date");
  if ([codeIndex, rateIndex, startIndex, endIndex].some((index) => index < 0)) {
    throw new IntroducerFxRateError();
  }

  const [year, month] = String(expectedMonth || "").split("-");
  if (!/^\d{4}$/.test(year || "") || !/^\d{2}$/.test(month || "")) {
    throw new IntroducerFxRateError();
  }
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  const expectedStart = `${year}-${month}-01`;
  const expectedEnd = `${year}-${month}-${String(lastDay).padStart(2, "0")}`;
  const usdRows = rows.filter((values) => values[codeIndex]?.trim().toUpperCase() === "USD");
  if (!usdRows.length) throw new IntroducerFxRateError();

  const rates = new Set();
  for (const values of usdRows) {
    const rawRate = String(values[rateIndex] || "").trim();
    if (!/^\d+(?:\.\d+)?$/.test(rawRate)) throw new IntroducerFxRateError();
    const rate = Number(rawRate);
    if (!Number.isFinite(rate) || rate < 0.1 || rate > 100) throw new IntroducerFxRateError();
    if (parseHmrcDate(values[startIndex]) !== expectedStart || parseHmrcDate(values[endIndex]) !== expectedEnd) {
      throw new IntroducerFxRateError();
    }
    rates.add(rate);
  }
  if (rates.size !== 1) throw new IntroducerFxRateError();
  return [...rates][0];
}

export function currentHmrcMonthlyUsdUrl(now = new Date()) {
  const month = londonMonth(now);
  return `${HMRC_BASE}/monthly_csv_${month.year}-${String(month.monthNumber).padStart(2, "0")}.csv`;
}

/**
 * Refresh only the isolated Introducer project's FX fields. This is demand
 * driven: a stale month is refreshed before any metered provider reservation.
 * Failure never falls back to an old rate for spending decisions.
 */
export async function ensureCurrentIntroducerFxRate({
  admin,
  now = new Date(),
  fetchImpl = fetch,
  env = process.env,
} = {}) {
  if (!admin || introducerDeploymentStatus(env) !== "introducer_verified") {
    throw new IntroducerFxRateError("fx_rate_unavailable");
  }
  const month = londonMonth(now);
  const policyResult = await admin
    .from(POLICY_TABLE)
    .select("usd_per_gbp,fx_period,fx_source")
    .eq("singleton", true)
    .maybeSingle();
  if (policyResult.error || !policyResult.data) throw new IntroducerFxRateError();

  const alreadyCurrent = String(policyResult.data.fx_period || "").slice(0, 10) === month.period;
  const currentRate = Number(policyResult.data.usd_per_gbp);
  const source = String(policyResult.data.fx_source || "").trim();
  if (alreadyCurrent && Number.isFinite(currentRate) && currentRate >= 0.1 && currentRate <= 100 && source) {
    return { refreshed: false, period: month.period };
  }

  const url = currentHmrcMonthlyUsdUrl(now);
  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "text/csv" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new IntroducerFxRateError();
  }
  if (!response?.ok) throw new IntroducerFxRateError();
  const csv = await response.text();
  const rate = parseHmrcUsdPerGbpCsv(csv, month.monthKey);
  const rateSource = `HMRC UK Trade Tariff monthly rates (USD units per GBP, ${month.monthKey}): ${url}`;
  const update = await admin.rpc("update_professional_introducer_voice_policy", {
    p_usd_per_gbp: rate,
    p_fx_period: month.period,
    p_fx_source: rateSource,
  });
  if (update.error || update.data !== true) throw new IntroducerFxRateError();
  return { refreshed: true, period: month.period };
}
