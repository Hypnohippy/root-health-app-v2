import test from "node:test";
import assert from "node:assert/strict";
import { currentHmrcMonthlyUsdUrl, ensureCurrentIntroducerFxRate, parseHmrcUsdPerGbpCsv } from "../lib/introducerFxRate.server.js";

const introducerEnv = {
  ROOT_DEPLOYMENT_MODE: "introducer",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "codex/professional-introducer-demo",
  VERCEL_PROJECT_ID: "prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",
  ROOT_INTRODUCER_VERCEL_PROJECT_ID: "prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",
  NEXT_PUBLIC_SUPABASE_URL: "https://waluyphoafylzcjuskcl.supabase.co",
  ROOT_INTRODUCER_SUPABASE_PROJECT_REF: "waluyphoafylzcjuskcl",
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: "witkwlgldxjwwxmpcyva",
  ROOT_AUTH_PREVIEW_URL: "https://root-health-introducer-demo-preview.vercel.app",
};
const decemberCsv = '"Currency Code","Currency Units per £1","Start date","End date"\r\nUSD,1.3158,01/12/2026,31/12/2026\r\n';
const december = new Date("2026-12-05T12:00:00.000Z");

function policyAdmin(policy, rpcResult = { data: true, error: null }) {
  const calls = [];
  const admin = {
    from(table) {
      assert.equal(table, "professional_introducer_voice_policy");
      return {
        select(columns) {
          assert.equal(columns, "usd_per_gbp,fx_period,fx_source");
          return { eq: (column, value) => {
            assert.deepEqual([column, value], ["singleton", true]);
            return { maybeSingle: async () => ({ data: policy, error: null }) };
          } };
        },
      };
    },
    async rpc(name, args) { calls.push({ name, args }); return rpcResult; },
  };
  return { admin, calls };
}

test("HMRC CSV parser accepts one current-month USD-per-GBP rate and rejects ambiguous or stale values", () => {
  assert.equal(parseHmrcUsdPerGbpCsv(decemberCsv, "2026-12"), 1.3158);
  assert.throws(() => parseHmrcUsdPerGbpCsv(decemberCsv.replace("31/12/2026", "30/11/2026"), "2026-12"));
  assert.throws(() => parseHmrcUsdPerGbpCsv(decemberCsv.replace("1.3158", "0"), "2026-12"));
  assert.throws(() => parseHmrcUsdPerGbpCsv(decemberCsv + "USD,1.2,01/12/2026,31/12/2026\n", "2026-12"));
});

test("automatic monthly source URL uses the official zero-padded period at year boundaries", () => {
  assert.equal(currentHmrcMonthlyUsdUrl(new Date("2026-12-05T12:00:00.000Z")), "https://www.trade-tariff.service.gov.uk/api/v2/exchange_rates/files/monthly_csv_2026-12.csv");
  assert.equal(currentHmrcMonthlyUsdUrl(new Date("2027-01-01T12:00:00.000Z")), "https://www.trade-tariff.service.gov.uk/api/v2/exchange_rates/files/monthly_csv_2027-01.csv");
});

test("a verified current-month policy avoids repeated HMRC calls for the remainder of that calendar month", async () => {
  const { admin, calls } = policyAdmin({
    usd_per_gbp: 1.3158,
    fx_period: "2026-12-01",
    fx_source: "HMRC monthly rates",
    // FX validity is month-based; it must remain usable even if HMRC has an
    // outage on a later day in the same verified period.
    fx_updated_at: "2026-12-01T10:00:00.000Z",
  });
  let fetchCount = 0;
  const result = await ensureCurrentIntroducerFxRate({
    admin, now: december, env: introducerEnv,
    fetchImpl: async () => { fetchCount += 1; throw new Error("must not fetch"); },
  });
  assert.deepEqual(result, { refreshed: false, period: "2026-12-01" });
  assert.equal(fetchCount, 0);
  assert.equal(calls.length, 0);
});

test("stale month refreshes only FX fields from the current official HMRC CSV before reservations", async () => {
  const { admin, calls } = policyAdmin({
    usd_per_gbp: 1.3396,
    fx_period: "2026-11-01",
    fx_source: "HMRC previous month",
    fx_updated_at: "2026-11-28T10:00:00.000Z",
  });
  const fetchCalls = [];
  const result = await ensureCurrentIntroducerFxRate({
    admin, now: december, env: introducerEnv,
    fetchImpl: async (url, options) => {
      fetchCalls.push({ url, options });
      return { ok: true, text: async () => decemberCsv };
    },
  });
  assert.deepEqual(result, { refreshed: true, period: "2026-12-01" });
  assert.equal(fetchCalls[0].url, "https://www.trade-tariff.service.gov.uk/api/v2/exchange_rates/files/monthly_csv_2026-12.csv");
  assert.equal(fetchCalls[0].options.redirect, "error");
  assert.deepEqual(Object.keys(calls[0].args).sort(), ["p_fx_period", "p_fx_source", "p_usd_per_gbp"]);
  assert.equal(calls[0].args.p_usd_per_gbp, 1.3158);
  assert.equal(calls[0].args.p_fx_period, "2026-12-01");
  assert.match(calls[0].args.p_fx_source, /HMRC UK Trade Tariff monthly rates/);
});

test("an unverified deployment, failed source, malformed rate or denied policy update fails closed", async () => {
  const policy = { usd_per_gbp: 1, fx_period: "2026-11-01", fx_source: "old", fx_updated_at: "2026-11-01" };
  const { admin } = policyAdmin(policy);
  await assert.rejects(ensureCurrentIntroducerFxRate({ admin, now: december, env: {} }));
  await assert.rejects(ensureCurrentIntroducerFxRate({ admin, now: december, env: introducerEnv, fetchImpl: async () => ({ ok: false }) }));
  await assert.rejects(ensureCurrentIntroducerFxRate({ admin, now: december, env: introducerEnv, fetchImpl: async () => ({ ok: true, text: async () => "invalid" }) }));
  const denied = policyAdmin(policy, { data: false, error: null });
  await assert.rejects(ensureCurrentIntroducerFxRate({ admin: denied.admin, now: december, env: introducerEnv, fetchImpl: async () => ({ ok: true, text: async () => decemberCsv }) }));
});
