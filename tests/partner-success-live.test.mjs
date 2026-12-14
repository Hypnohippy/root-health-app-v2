import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createPartnerSuccessLiveResponse,
  partnerSuccessLiveReportingEnabled,
  verifiedPartnerDemoMapping,
} from "../lib/partnerSuccessLive.server.js";
import {
  signPartnerSuccessAssertion,
  verifyPartnerSuccessAssertion,
  verifyOnboardingAssertion,
  ROOT_COMMERCIAL_SUPABASE_REF,
  ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
} from "../lib/professionalIntroducerOnboarding.server.js";

const NOW = new Date("2026-12-14T12:00:00.000Z");
const INTRO = "7c86365d-8021-4a2d-b763-2c25180e9a7e";
const USER = "2fb175ec-0ba0-4609-aa11-bc5b3462c646";
const GRANT = "87e68a69-9fb1-45e8-8cd1-10599d55b11f";
const ENV = {
  ROOT_PARTNER_SUCCESS_LIVE_ENABLED: "true",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  VERCEL_PROJECT_ID: ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: ROOT_COMMERCIAL_SUPABASE_REF,
  NEXT_PUBLIC_SUPABASE_URL: "https://" + ROOT_COMMERCIAL_SUPABASE_REF + ".supabase.co",
};
const onboarding = {
  introducer_id: INTRO, state: "activated", acceptance_id: "e89cd4d5-8a0f-4d52-b4b5-42f74fac6a25",
  accepted_at: "2026-12-01T00:00:00.000Z", preview_user_id: USER, preview_grant_id: GRANT,
  preview_grant_expires_at: "2027-01-01T00:00:00.000Z",
};

test("live reporting is disabled by default and rejects non-production or wrong pinned identity", () => {
  assert.equal(partnerSuccessLiveReportingEnabled({}), false);
  assert.equal(partnerSuccessLiveReportingEnabled({ ...ENV, ROOT_PARTNER_SUCCESS_LIVE_ENABLED: "false" }), false);
  assert.equal(partnerSuccessLiveReportingEnabled({ ...ENV, VERCEL_ENV: "preview" }), false);
  assert.equal(partnerSuccessLiveReportingEnabled({ ...ENV, VERCEL_GIT_COMMIT_REF: "feature" }), false);
  assert.equal(partnerSuccessLiveReportingEnabled({ ...ENV, VERCEL_PROJECT_ID: "other" }), false);
  assert.equal(partnerSuccessLiveReportingEnabled({ ...ENV, ROOT_PRODUCTION_SUPABASE_PROJECT_REF: "other" }), false);
  assert.equal(partnerSuccessLiveReportingEnabled(ENV), true);
});

test("only the exact activated onboarding identity with a current grant is accepted", () => {
  assert.deepEqual(verifiedPartnerDemoMapping(INTRO, onboarding, NOW), { introducerId: INTRO, demoUserId: USER, demoGrantId: GRANT });
  assert.equal(verifiedPartnerDemoMapping(INTRO, { ...onboarding, introducer_id: USER }, NOW), null);
  assert.equal(verifiedPartnerDemoMapping(INTRO, { ...onboarding, state: "pending" }, NOW), null);
  assert.equal(verifiedPartnerDemoMapping(INTRO, { ...onboarding, acceptance_id: null }, NOW), null);
  assert.equal(verifiedPartnerDemoMapping(INTRO, { ...onboarding, preview_user_id: "hello@example.test" }, NOW), null);
  assert.equal(verifiedPartnerDemoMapping(INTRO, { ...onboarding, preview_grant_expires_at: "2026-12-13T00:00:00.000Z" }, NOW), null);
  assert.equal(verifiedPartnerDemoMapping("not-an-id", onboarding, NOW), null);
});

test("live route returns before admin/database work when feature flag is off", async () => {
  let adminCalls = 0;
  const response = await createPartnerSuccessLiveResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success"), {
    env: {}, now: () => NOW, adminAccess: async () => { adminCalls++; },
  });
  assert.equal(response.status, 404);
  assert.equal(adminCalls, 0);
});

test("live route preserves Root administrator authorization before reading records", async () => {
  let reads = 0;
  const response = await createPartnerSuccessLiveResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success?introducerId=" + INTRO), {
    env: ENV, now: () => NOW, adminAccess: async () => { throw new Error("not authorized"); },
    demoSummary: async () => { reads++; },
  });
  assert.equal(response.status, 403);
  assert.equal(reads, 0);
});

test("Partner Success assertions are short-lived and cannot be confused with onboarding assertions", () => {
  const secret = "test-only-secret-value-with-more-than-thirty-two-bytes";
  const token = signPartnerSuccessAssertion({ action: "partner_success_summary", requestId: INTRO, introducerId: INTRO, demoUserId: USER, demoGrantId: GRANT }, secret, NOW.getTime());
  const verified = verifyPartnerSuccessAssertion(token, secret, NOW.getTime());
  assert.equal(verified.purpose, "partner-success-read-only");
  assert.equal(verified.demoUserId, USER);
  assert.equal(verifyPartnerSuccessAssertion(token, secret, NOW.getTime() + 121000), null);
  assert.equal(verifyPartnerSuccessAssertion(token, "different-secret-that-is-long-enough-to-test", NOW.getTime()), null);
  assert.equal(verifyOnboardingAssertion(token, secret, NOW.getTime()), null);
  assert.throws(() => signPartnerSuccessAssertion({ action: "prepare", requestId: INTRO }, secret, NOW.getTime()));
});

test("live V2 summary returns campaign statuses and dates without campaign labels or employer names", async () => {
  const source = await readFile(new URL("../lib/partnerSuccessLive.server.js", import.meta.url), "utf8");
  assert.match(source, /select\("status,starts_at,ends_at,created_at"\)/);
  assert.match(source, /campaignsByStatus/);
  assert.doesNotMatch(source, /campaign_name|organisation_name|contact_email|commission_amount/);
});
