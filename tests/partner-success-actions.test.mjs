import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPartnerSuccessActionsResponse, normalizeRelationshipAction } from "../lib/partnerSuccessActions.server.js";
import { ROOT_COMMERCIAL_SUPABASE_REF, ROOT_COMMERCIAL_VERCEL_PROJECT_ID } from "../lib/professionalIntroducerOnboarding.server.js";

const INTRO = "7c86365d-8021-4a2d-b763-2c25180e9a7e";
const ACTIVITY = "e89cd4d5-8a0f-4d52-b4b5-42f74fac6a25";
const ENABLED_ENV = {
  ROOT_PARTNER_SUCCESS_LIVE_ENABLED: "true",
  ROOT_PARTNER_SUCCESS_ACTIONS_ENABLED: "true",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  VERCEL_PROJECT_ID: ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: ROOT_COMMERCIAL_SUPABASE_REF,
  NEXT_PUBLIC_SUPABASE_URL: "https://" + ROOT_COMMERCIAL_SUPABASE_REF + ".supabase.co",
};

test("relationship actions fail closed before administrator or database access when disabled", async () => {
  let adminCalls = 0;
  const response = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions?introducerId=" + INTRO), {
    env: {}, adminAccess: async () => { adminCalls++; },
  });
  assert.equal(response.status, 404);
  assert.equal(adminCalls, 0);
});

test("relationship actions retain Root administrator authorization", async () => {
  let databaseCalls = 0;
  const response = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions?introducerId=" + INTRO), {
    env: ENABLED_ENV, adminAccess: async () => { databaseCalls++; throw new Error("not authorized"); },
  });
  assert.equal(response.status, 403);
  assert.equal(databaseCalls, 1);
});

test("relationship action accepts a bounded Root follow-up with owner and due date", () => {
  const result = normalizeRelationshipAction({
    introducerId: INTRO, eventType: "follow_up", summary: "Discuss the resource request", owner: "David",
    dueAt: "2026-12-21T12:00:00.000Z",
  });
  assert.equal(result.introducerId, INTRO);
  assert.equal(result.eventType, "follow_up");
  assert.equal(result.dueAt, "2026-12-21T12:00:00.000Z");
});

test("action input cannot choose actor identity or attach unrelated fields", () => {
  assert.throws(() => normalizeRelationshipAction({
    introducerId: INTRO, eventType: "follow_up", summary: "Discuss the resource request", owner: "David",
    dueAt: "2026-12-21T12:00:00.000Z", actorId: ACTIVITY,
  }), /supported relationship action/);
});

test("follow-up requires a valid date and all notes remain bounded", () => {
  assert.throws(() => normalizeRelationshipAction({ introducerId: INTRO, eventType: "follow_up", summary: "Discuss request", owner: "David" }), /follow-up needs a due date/);
  assert.throws(() => normalizeRelationshipAction({ introducerId: INTRO, eventType: "training_discussion", summary: "x".repeat(501), owner: "David" }), /short, appropriate note/);
  assert.throws(() => normalizeRelationshipAction({ introducerId: INTRO, eventType: "training_discussion", summary: "Discuss topic", owner: "David", dueAt: "next week" }), /valid follow-up date/);
});

test("support resolution requires one source event and cannot be forged with an action ID", () => {
  assert.throws(() => normalizeRelationshipAction({ introducerId: INTRO, eventType: "partner_request_resolved", summary: "Request considered", owner: "David" }), /Select a verified support request/);
  assert.throws(() => normalizeRelationshipAction({ introducerId: INTRO, eventType: "partner_request_resolved", sourceActivityId: ACTIVITY, actionId: ACTIVITY, summary: "Request considered", owner: "David" }), /Select a verified support request/);
  assert.equal(normalizeRelationshipAction({ introducerId: INTRO, eventType: "partner_request_resolved", sourceActivityId: ACTIVITY, summary: "Request reviewed", owner: "David" }).sourceActivityId, ACTIVITY);
});

test("relationship-action migration is append-only and service-role-only", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261214130000_partner_success_relationship_action_events.sql", import.meta.url), "utf8");
  assert.match(sql, /references public\.organisation_introducers\(id\) on delete restrict/i);
  assert.match(sql, /references auth\.users\(id\) on delete restrict/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table public\.partner_success_relationship_action_events from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert on table public\.partner_success_relationship_action_events to service_role/i);
  assert.doesNotMatch(sql, /create policy|grant update|grant delete|drop /i);
});

test("live Partner Success UI uses existing admin bearer authentication and the canonical introducer ID", async () => {
  const component = await readFile(new URL("../components/LivePartnerSuccess.jsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/admin/introducers/partner-success/actions/route.js", import.meta.url), "utf8");
  assert.match(component, /supabase\.auth\.getSession/);
  assert.match(component, /Authorization:\s*["']Bearer ["']\s*\+\s*token/);
  assert.match(component, /introducerId:\s*partner\.id/);
  assert.doesNotMatch(component, /referralCode|contactEmail|contact_email|employee_name|exercise_answers/);
  assert.match(route, /createPartnerSuccessActionsResponse/);
  assert.match(component, /No message is sent/);
});

test("live and synthetic views remain separate and the page keeps the existing Root admin gate", async () => {
  const component = await readFile(new URL("../components/PartnerSuccessIntelligence.jsx", import.meta.url), "utf8");
  const page = await readFile(new URL("../app/admin/introducers/page.js", import.meta.url), "utf8");
  assert.match(component, /Synthetic scenario lab/);
  assert.match(component, /Live Partner Success/);
  assert.match(page, /adminVerified\s*\?\s*\(\s*<PartnerSuccessErrorBoundary>\s*<PartnerSuccessIntelligence introducers=/);
  assert.match(page, /introducers\.map\(\(\{ id, name, status \}\) => \(\{ id, name, status \}\)\)/);
});
