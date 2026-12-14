import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPartnerSuccessActionsResponse, normalizeRelationshipAction } from "../lib/partnerSuccessActions.server.js";
import { ROOT_COMMERCIAL_SUPABASE_REF, ROOT_COMMERCIAL_VERCEL_PROJECT_ID } from "../lib/professionalIntroducerOnboarding.server.js";

const INTRO = "7c86365d-8021-4a2d-b763-2c25180e9a7e";
const ACTIVITY = "e89cd4d5-8a0f-4d52-b4b5-42f74fac6a25";
const USER = "2fb175ec-0ba0-4609-aa11-bc5b3462c646";
const GRANT = "87e68a69-9fb1-45e8-8cd1-10599d55b11f";
const ENABLED_ENV = {
  ROOT_PARTNER_SUCCESS_LIVE_ENABLED: "true",
  ROOT_PARTNER_SUCCESS_ACTIONS_ENABLED: "true",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  VERCEL_PROJECT_ID: ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: ROOT_COMMERCIAL_SUPABASE_REF,
  NEXT_PUBLIC_SUPABASE_URL: "https://" + ROOT_COMMERCIAL_SUPABASE_REF + ".supabase.co",
};

function adminFixture(introducerId = INTRO) {
  const rows = [];
  let actionReads = 0;
  const mapping = {
    introducer_id: introducerId, state: "activated", acceptance_id: ACTIVITY, accepted_at: "2026-12-01T00:00:00.000Z",
    preview_user_id: USER, preview_grant_id: GRANT, preview_grant_expires_at: "2027-01-01T00:00:00.000Z",
  };
  const db = {
    from(table) {
      const state = { table, id: null, mode: "select", inserted: null, limit: null };
      const builder = {
        select() { return this; },
        eq(field, value) { if (field === "id" || field === "introducer_id") state.id = value; return this; },
        maybeSingle() { state.single = true; return this; },
        order() { return this; },
        limit(value) { state.limit = value; return this; },
        insert(row) { state.mode = "insert"; state.inserted = row; return this; },
        single() { state.single = true; return this; },
        then(resolve, reject) {
          let data = [];
          if (state.table === "organisation_introducers") data = state.id === introducerId ? { id: introducerId } : null;
          else if (state.table === "organisation_introducer_onboarding") data = state.id === introducerId ? mapping : null;
          else if (state.table === "partner_success_relationship_action_events" && state.mode === "insert") {
            const saved = { id: "41fdc9dc-0603-4d20-aeca-f2443498b2a3", ...state.inserted, created_at: "2026-12-14T12:00:00.000Z" };
            rows.push(saved); data = saved;
          } else if (state.table === "partner_success_relationship_action_events") { actionReads++; data = rows.filter((row) => row.introducer_id === state.id); }
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
  return { rows, get actionReads() { return actionReads; }, adminAccess: async () => ({ user: { id: "c04f720b-9a57-48af-a688-b9bc708cc2d9" }, db }) };
}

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

test("a Root action can read only the selected canonical partner record", async () => {
  const fixture = adminFixture();
  const response = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions?introducerId=" + INTRO), {
    env: ENABLED_ENV, now: () => new Date("2026-12-14T12:00:00.000Z"), adminAccess: fixture.adminAccess,
    demoSummary: async () => ({ readOnly: true, events: [] }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).events, []);
  const other = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions?introducerId=" + ACTIVITY), {
    env: ENABLED_ENV, now: () => new Date("2026-12-14T12:00:00.000Z"), adminAccess: fixture.adminAccess,
    demoSummary: async () => ({ readOnly: true, events: [] }),
  });
  assert.equal(other.status, 409);
});

test("expired or revoked Demo mapping prevents relationship-action reads", async () => {
  const fixture = adminFixture();
  const response = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions?introducerId=" + INTRO), {
    env: ENABLED_ENV, now: () => new Date("2026-12-14T12:00:00.000Z"), adminAccess: fixture.adminAccess,
    demoSummary: async () => { throw new Error("Demo grant no longer active"); },
  });
  assert.equal(response.status, 503);
  assert.equal(fixture.actionReads, 0);
});

test("a support request is resolved only when the protected summary returns that exact event for the selected partner", async () => {
  const fixture = adminFixture();
  const badSource = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions", {
    method: "POST", body: JSON.stringify({
      introducerId: INTRO, eventType: "partner_request_resolved", sourceActivityId: ACTIVITY,
      summary: "Reviewed the request", owner: "David", dueAt: null,
    }),
  }), {
    env: ENABLED_ENV, now: () => new Date("2026-12-14T12:00:00.000Z"), adminAccess: fixture.adminAccess,
    demoSummary: async () => ({ events: [{ id: "1fd3aab0-fce8-42d6-9b26-bbe0c083e1a9", type: "support_requested" }] }),
  });
  assert.equal(badSource.status, 409);
  assert.equal(fixture.rows.length, 0);
  const goodSource = "1fd3aab0-fce8-42d6-9b26-bbe0c083e1a9";
  const valid = await createPartnerSuccessActionsResponse(new Request("https://roothealth.app/api/admin/introducers/partner-success/actions", {
    method: "POST", body: JSON.stringify({
      introducerId: INTRO, eventType: "partner_request_resolved", sourceActivityId: goodSource,
      summary: "Reviewed the request", owner: "David", dueAt: null,
    }),
  }), {
    env: ENABLED_ENV, now: () => new Date("2026-12-14T12:00:00.000Z"), adminAccess: fixture.adminAccess,
    demoSummary: async () => ({ events: [{ id: goodSource, type: "guidance_requested" }] }),
  });
  assert.equal(valid.status, 200);
  const result = await valid.json();
  assert.equal(fixture.rows.length, 1);
  assert.equal(result.event.introducer_id, INTRO);
  assert.equal(result.event.source_demo_activity_id, goodSource);
  assert.equal(result.event.actor_id, "c04f720b-9a57-48af-a688-b9bc708cc2d9");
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
