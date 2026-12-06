import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  verifyIntroducerAiBudgetAssertion,
  signIntroducerAiBudgetAssertion,
} from "../lib/professionalIntroducerOnboarding.server.js";
import {
  callIntroducerAiBudgetBridge,
  introducerAiBudgetBridgeReady,
  introducerAiBudgetBridgeUrl,
  londonBudgetMonth,
} from "../lib/introducerAiBudgetBridge.server.js";

const secret = "test-only-not-a-production-secret-0123456789";
const now = new Date("2026-12-06T12:00:00.000Z");
const actor = { id: "40000000-0000-4000-8000-000000000001", email: "admin@example.test" };
const rootEnv = {
  ROOT_INTRODUCER_ONBOARDING_ENABLED: "true",
  ROOT_INTRODUCER_ONBOARDING_SHARED_SECRET: secret,
  VERCEL_ENV: "production",
  VERCEL_PROJECT_ID: "prj_XRyykP2byrJeHZ5hkI3QpGOjF2oO",
  VERCEL_GIT_COMMIT_REF: "main",
  ROOT_DEPLOYMENT_MODE: "",
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: "witkwlgldxjwwxmpcyva",
  NEXT_PUBLIC_SUPABASE_URL: "https://witkwlgldxjwwxmpcyva.supabase.co",
  ROOT_INTRODUCER_VERCEL_PROJECT_ID: "prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",
  ROOT_INTRODUCER_SUPABASE_PROJECT_REF: "waluyphoafylzcjuskcl",
  ROOT_INTRODUCER_HANDOFF_MODE: "preview",
  ROOT_AUTH_PREVIEW_URL: "https://root-health-introducer-demo-6epomoi78.vercel.app",
  ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS: "https://root-health-introducer-demo-6epomoi78.vercel.app",
  ROOT_INTRODUCER_ALLOWED_CALLBACK_ORIGINS: "https://roothealth.app,https://www.roothealth.app",
};
const previewEnv = {
  ...rootEnv,
  ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED: "true",
  ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET: "test-only-budget-secret-with-at-least-32-bytes",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "codex/global-admin-introducer-ai-budget",
  ROOT_INTRODUCER_ONBOARDING_ENABLED: undefined,
};

function snapshotAssertion() {
  return {
    audience: "introducer-ai-budget.v1",
    action: "snapshot",
    requestId: "50000000-0000-4000-8000-000000000001",
    actorId: actor.id,
    actorEmail: actor.email,
    budgetMonth: "2026-12-01",
  };
}

test("budget assertions use a separate HMAC domain and reject tampering or expiry", () => {
  const token = signIntroducerAiBudgetAssertion(snapshotAssertion(), secret, now.getTime());
  const verified = verifyIntroducerAiBudgetAssertion(token, secret, now.getTime() + 60_000);
  assert.equal(verified.action, "snapshot");
  assert.equal(verified.actorId, actor.id);
  assert.equal(verifyIntroducerAiBudgetAssertion(token, "wrong-secret-with-sufficient-length-012345", now.getTime()), null);
  assert.equal(verifyIntroducerAiBudgetAssertion(`${token}x`, secret, now.getTime()), null);
  assert.equal(verifyIntroducerAiBudgetAssertion(token, secret, now.getTime() + 121_000), null);
});

test("budget increase assertions accept only approved increments and a recorded reason", () => {
  const valid = { ...snapshotAssertion(), action: "increase", incrementGbp: 50, reason: "Approved demonstration activity" };
  assert.equal(verifyIntroducerAiBudgetAssertion(signIntroducerAiBudgetAssertion(valid, secret, now.getTime()), secret, now.getTime()).incrementGbp, 50);
  assert.throws(() => signIntroducerAiBudgetAssertion({ ...valid, incrementGbp: 75 }, secret, now.getTime()), /request is invalid/);
  assert.throws(() => signIntroducerAiBudgetAssertion({ ...valid, reason: "test" }, secret, now.getTime()), /request is invalid/);
});

test("Root targets only the exact configured isolated Introducer Preview project and origin", () => {
  assert.throws(() => introducerAiBudgetBridgeUrl(rootEnv), /not enabled/);
  assert.equal(introducerAiBudgetBridgeUrl(previewEnv), "https://root-health-introducer-demo-6epomoi78.vercel.app/api/internal/introducer-ai-budget");
  assert.throws(() => introducerAiBudgetBridgeUrl({ ...previewEnv, ROOT_INTRODUCER_SUPABASE_PROJECT_REF: "witkwlgldxjwwxmpcyva" }), /target is invalid|not enabled/);
  assert.throws(() => introducerAiBudgetBridgeUrl({ ...previewEnv, ROOT_AUTH_PREVIEW_URL: "https://attacker.example" }), /target is invalid|not enabled/);
  assert.equal(londonBudgetMonth(new Date("2027-01-01T00:30:00.000Z")), "2027-01-01");
});

test("commercial onboarding Production settings cannot authorize the budget bridge", () => {
  assert.equal(introducerAiBudgetBridgeReady(rootEnv), false);
  assert.throws(() => introducerAiBudgetBridgeUrl(rootEnv), /not enabled/);
  assert.equal(introducerAiBudgetBridgeReady(previewEnv), true);
  assert.equal(introducerAiBudgetBridgeReady({ ...previewEnv, ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET: undefined }), false);
  assert.equal(introducerAiBudgetBridgeUrl(previewEnv), "https://root-health-introducer-demo-6epomoi78.vercel.app/api/internal/introducer-ai-budget");
  for (const changed of [
    { VERCEL_GIT_COMMIT_REF: "main" },
    { VERCEL_PROJECT_ID: "another-project" },
    { ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED: "false" },
    { ROOT_INTRODUCER_HANDOFF_MODE: "customer" },
    { ROOT_PRODUCTION_SUPABASE_PROJECT_REF: "another-database" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://waluyphoafylzcjuskcl.supabase.co" },
    { ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS: "https://attacker.example" },
  ]) {
    assert.equal(introducerAiBudgetBridgeReady({ ...previewEnv, ...changed }), false);
  }
});

test("Root sends signed server-to-server request with trusted OIDC and no browser credential forwarding", async () => {
  let sent;
  const report = { monthlyBudgetGbp: 50 };
  const result = await callIntroducerAiBudgetBridge({
    action: "snapshot", actor, request: { headers: new Headers({ "x-vercel-oidc-token": "oidc-test-only" }) },
    now, env: previewEnv,
    fetcher: async (url, options) => {
      sent = { url, options };
      return { ok: true, status: 200, json: async () => ({ ok: true, report }) };
    },
  });
  assert.deepEqual(result, report);
  assert.equal(sent.url, introducerAiBudgetBridgeUrl(previewEnv));
  assert.equal(sent.options.headers["x-vercel-trusted-oidc-idp-token"], "oidc-test-only");
  assert.equal(sent.options.redirect, "error");
  assert.equal(sent.options.cache, "no-store");
  assert.equal(sent.options.headers["Content-Type"], "application/json");
  await assert.rejects(callIntroducerAiBudgetBridge({ action: "snapshot", actor, request: { headers: new Headers() }, now, env: previewEnv, fetcher: async () => { throw new Error("must not run"); } }), /OIDC/);
});

test("Root surfaces only allowlisted bridge failure categories without exposing downstream details", async () => {
  await assert.rejects(
    callIntroducerAiBudgetBridge({
      action: "snapshot", actor,
      request: { headers: new Headers({ "x-vercel-oidc-token": "oidc-test-only" }) },
      now, env: previewEnv,
      fetcher: async () => ({ ok: false, status: 401, json: async () => ({ ok: false, code: "trusted_identity_missing", error: "private token detail" }) }),
    }),
    (error) => error.code === "trusted_identity_missing" &&
      error.message === "The Introducer Preview did not receive the trusted Root Preview identity." &&
      !error.message.includes("private token detail"),
  );
  await assert.rejects(
    callIntroducerAiBudgetBridge({
      action: "snapshot", actor,
      request: { headers: new Headers({ "x-vercel-oidc-token": "oidc-test-only" }) },
      now, env: previewEnv,
      fetcher: async () => ({ ok: false, status: 401, json: async () => ({ ok: false, code: "unknown_private_code", error: "private token detail" }) }),
    }),
    (error) => error.code === "protected_preview_rejected_request" &&
      error.message === "The protected Introducer Preview rejected the request before returning a budget-specific reason.",
  );
});

test("an approved increase returns its audit receipt even when the Preview also returns a refreshed snapshot", async () => {
  const adjustment = { newMonthlyBudgetGbp: 75, incrementGbp: 25, month: "2026-12-01" };
  const result = await callIntroducerAiBudgetBridge({
    action: "increase", actor, requestId: "50000000-0000-4000-8000-000000000002",
    incrementGbp: 25, reason: "Approved demonstration sessions", request: { headers: new Headers({ "x-vercel-oidc-token": "oidc-test-only" }) },
    now, env: previewEnv,
    fetcher: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, adjustment, report: { monthlyBudgetGbp: 75 } }) }),
  });
  assert.deepEqual(result, adjustment);
});

test("Global Admin proxy is Root-admin authenticated, same-origin for writes, and never sends service keys to the client", async () => {
  const [route, panel, page] = await Promise.all([
    readFile(new URL("../app/api/admin/introducer-ai-budget/route.js", import.meta.url), "utf8"),
    readFile(new URL("../components/admin/IntroducerAiBudgetPanel.js", import.meta.url), "utf8"),
    readFile(new URL("../app/admin/page.js", import.meta.url), "utf8"),
  ]);
  assert.match(route, /requireRootAdmin\(request\)/);
  assert.match(route, /sameOrigin\(request\)/);
  assert.match(route, /body\.confirmed !== true/);
  assert.match(route, /\[25, 50, 100\]/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.match(route, /code: safe\.code/);
  assert.match(panel, /70% warning/);
  assert.match(panel, /90% warning/);
  assert.match(panel, /Increase Allowance/);
  assert.match(panel, /provider invoices are separate/i);
  assert.match(page, /<IntroducerAiBudgetPanel \/>/);
  assert.doesNotMatch(panel, /SUPABASE_SERVICE_ROLE_KEY|ROOT_INTRODUCER_ONBOARDING_SHARED_SECRET/);
});

