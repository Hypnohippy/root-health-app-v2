import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createFamilyHubActivityResponse, normalizeFamilyHubActivity } from "../lib/familyHubActivity.server.js";

const NOW = new Date("2026-12-14T12:00:00.000Z");
const USER_ID = "2fb175ec-0ba0-4609-aa11-bc5b3462c646";
const GRANT_ID = "87e68a69-9fb1-45e8-8cd1-10599d55b11f";
const session = {
  userId: USER_ID,
  grant: { id: GRANT_ID, demoOrganisationId: "66bb6817-f905-4940-b3e4-17ea3d2b11a4", expiresAt: "2027-01-01T00:00:00.000Z" },
  admin: {},
};
const request = (payload) => new Request("https://introducers.roothealth.app/api/family/activity", {
  method: "POST", headers: { Authorization: "Bearer fictional-test-token", "Content-Type": "application/json" }, body: JSON.stringify(payload),
});

test("activity capture fails closed by default before authentication or database access", async () => {
  let authenticated = false;
  const response = await createFamilyHubActivityResponse(request({ event_type: "session_started" }), {
    env: {}, now: () => NOW, authorize: async () => { authenticated = true; return session; },
  });
  assert.equal(response.status, 404);
  assert.equal(authenticated, false);
});

test("server identity and grant are used; caller cannot choose another account or tenant", async () => {
  let saved;
  const response = await createFamilyHubActivityResponse(request({ event_type: "topic_explored", topic_id: "professional-topic-01", confirmed: true }), {
    enabled: true, now: () => NOW, authorize: async () => session,
    insertEvent: async (_admin, row) => { saved = row; return { error: null }; },
  });
  assert.equal(response.status, 200);
  assert.equal(saved.user_id, USER_ID);
  assert.equal(saved.access_grant_id, GRANT_ID);
  assert.deepEqual(Object.keys(saved).sort(), ["access_grant_id", "dedupe_key", "event_type", "format_id", "request_category", "request_text", "topic_id", "user_id"].sort());

  let inserts = 0;
  const forged = await createFamilyHubActivityResponse(request({ event_type: "topic_explored", topic_id: "professional-topic-01", confirmed: true, user_id: "other", access_grant_id: "other" }), {
    enabled: true, now: () => NOW, authorize: async () => session,
    insertEvent: async () => { inserts++; return { error: null }; },
  });
  assert.equal(forged.status, 400);
  assert.equal(inserts, 0);
});

test("expired or revoked session grant cannot write activity", async () => {
  let inserts = 0;
  const response = await createFamilyHubActivityResponse(request({ event_type: "support_requested", request_category: "other", request_text: "Please discuss facilitation", confirmed: true }), {
    enabled: true, now: () => NOW, authorize: async () => ({ ...session, grant: { ...session.grant, expiresAt: "2026-12-13T00:00:00.000Z" } }),
    insertEvent: async () => { inserts++; return { error: null }; },
  });
  assert.equal(response.status, 403);
  assert.equal(inserts, 0);
});

test("support requests require deliberate consent and have a bounded text field", () => {
  assert.throws(() => normalizeFamilyHubActivity({ event_type: "support_requested", request_category: "other", request_text: "Please help", confirmed: false }, NOW), /Confirm/);
  assert.throws(() => normalizeFamilyHubActivity({ event_type: "support_requested", request_category: "other", request_text: "x".repeat(501), confirmed: true }, NOW), /500 characters/);
  assert.equal(normalizeFamilyHubActivity({ event_type: "support_requested", request_category: "other", request_text: "Please help with a client conversation", confirmed: true }, NOW).request_text.length, 38);
});

test("topic views, learning-format interest, and explicit paid webinar interest remain distinct", () => {
  assert.deepEqual(normalizeFamilyHubActivity({ event_type: "topic_explored", topic_id: "professional-topic-01", confirmed: true }, NOW), {
    event_type: "topic_explored", topic_id: "professional-topic-01", format_id: null, request_category: null, request_text: null, dedupe_key: null,
  });
  assert.equal(normalizeFamilyHubActivity({ event_type: "learning_interest", topic_id: "professional-topic-01", format_id: "webinar", confirmed: true }, NOW).event_type, "learning_interest");
  assert.equal(normalizeFamilyHubActivity({ event_type: "paid_webinar_interest", topic_id: "professional-topic-01", format_id: "paid_webinar", confirmed: true }, NOW).event_type, "paid_webinar_interest");
  assert.throws(() => normalizeFamilyHubActivity({ event_type: "paid_webinar_interest", topic_id: "professional-topic-01", confirmed: true }, NOW), /explicitly selected/);
});

test("repeated session starts are deduplicated per grant per UTC day", async () => {
  let saved;
  const response = await createFamilyHubActivityResponse(request({ event_type: "session_started" }), {
    enabled: true, now: () => NOW, authorize: async () => session,
    insertEvent: async (_admin, row) => { saved = row; return { error: null }; },
  });
  assert.equal(response.status, 200);
  assert.equal(saved.dedupe_key, "session:2026-12-14");
});

test("migration grants no direct client access and enables RLS", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261214120000_family_hub_activity_events.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table public\.professional_introducer_hub_activity_events from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert on table public\.professional_introducer_hub_activity_events to service_role/i);
  assert.doesNotMatch(sql, /create policy/i);
});

test("server-to-server activity reads require the existing Hub pilot allowlist and exact onboarding mapping", async () => {
  const source = await readFile(new URL("../app/api/internal/introducer-onboarding/route.js", import.meta.url), "utf8");
  assert.match(source, /familyHubPilotUserIds\(process\.env\)/);
  assert.match(source, /existing\.commercial_introducer_id!==assertion\.introducerId/);
  assert.match(source, /existing\.user_id!==assertion\.demoUserId/);
  assert.match(source, /existing\.access_grant_id!==assertion\.demoGrantId/);
  assert.match(source, /existing\.state!==\"activated\"/);
});
