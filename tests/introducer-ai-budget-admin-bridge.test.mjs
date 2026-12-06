import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isApprovedIntroducerPreviewBranch } from "../lib/introducerPreviewBranches.js";
import { signIntroducerAiBudgetAssertion, verifyIntroducerAiBudgetAssertion } from "../lib/professionalIntroducerOnboarding.server.js";

const route = await readFile(new URL("../app/api/internal/introducer-ai-budget/route.js", import.meta.url), "utf8");
const usageRoute = await readFile(new URL("../app/api/introducer/root-voice-usage/route.js", import.meta.url), "utf8");
const secret = "local-only-test-key-with-at-least-32-bytes";

test("Global Admin Preview mode is allowed only on the exact isolated feature branch", () => {
  assert.equal(isApprovedIntroducerPreviewBranch("codex/introducer-ai-budget-admin"), true);
  assert.equal(isApprovedIntroducerPreviewBranch("codex/introducer-ai-budget-admin-evil"), false);
  assert.equal(isApprovedIntroducerPreviewBranch("main"), false);
  assert.match(route, /isIntroducerDeployment\(process\.env\)/);
  assert.match(route, /ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED/);
  assert.match(route, /ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET/);
  assert.doesNotMatch(route, /ROOT_INTRODUCER_ONBOARDING_SHARED_SECRET/);
});

test("Preview bridge relies on edge-verified Trusted Sources and requires a signed short-lived Root assertion", () => {
  assert.match(route, /Vercel Trusted Sources validates the caller's OIDC token at the deployment/);
  assert.doesNotMatch(route, /request\.headers\.get\(["']x-vercel-trusted-oidc-idp-token["']\)/);
  assert.match(route, /authorization/i);
  assert.match(route, /verifyIntroducerAiBudgetAssertion/);
  assert.match(route, /assertion\.budgetMonth !== londonMonthStart/);
  assert.match(route, /apply_professional_introducer_ai_budget_increase/);
  const payload = {
    audience: "introducer-ai-budget.v1", action: "snapshot",
    requestId: "50000000-0000-4000-8000-000000000001",
    actorId: "40000000-0000-4000-8000-000000000001", actorEmail: "admin@example.test",
    budgetMonth: "2026-12-01",
  };
  const token = signIntroducerAiBudgetAssertion(payload, secret, Date.parse("2026-12-06T12:00:00Z"));
  assert.equal(verifyIntroducerAiBudgetAssertion(token, secret, Date.parse("2026-12-06T12:01:00Z")).audience, "introducer-ai-budget.v1");
  assert.equal(verifyIntroducerAiBudgetAssertion(token, secret, Date.parse("2026-12-06T12:03:00Z")), null);
});

test("Budget bridge failures expose only safe diagnostic categories", () => {
  for (const code of [
    "deployment_not_approved",
    "assertion_payload_too_large",
    "assertion_payload_invalid",
    "assertion_transport_mismatch",
    "assertion_signature_or_claims_invalid",
    "assertion_action_mismatch",
    "budget_month_mismatch",
  ]) assert.match(route, new RegExp(`code: "${code}"`));
  assert.match(route, /The signed Root budget assertion is invalid or expired/);
  assert.doesNotMatch(route, /console\.log\(.*assertion|console\.log\(.*trusted/);
});

test("Legacy Introducer usage admin route cannot bypass the audited Global Admin allowance increase", () => {
  assert.match(usageRoute, /Object\.hasOwn\(body, "monthlyBudgetGbp"\)/);
  assert.match(usageRoute, /must be approved through Root Global Admin/);
  assert.doesNotMatch(usageRoute, /monthly_budget_gbp: \["monthlyBudgetGbp"/);
});

test("Snapshot contract reports actual Voice cost separately from estimated reservations", () => {
  assert.match(route, /estimatedReservedGbp/);
  assert.match(route, /providerActualVoiceGbp/);
  assert.match(route, /providerActualCoverage/);
  assert.match(route, /monthlyHistory/);
  assert.match(route, /perIntroducer/);
  assert.match(route, /adjustmentHistory/);
  assert.match(route, /sync_professional_introducer_ai_budget_period/);
});

