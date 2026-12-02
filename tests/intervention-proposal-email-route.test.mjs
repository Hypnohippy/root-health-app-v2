import assert from "node:assert/strict";
import test from "node:test";
import { createPOSTHandler } from "../app/api/intervention-proposal-email/route.js";

const organisationId = "22222222-2222-4222-8222-222222222222";
const requestId = "11111111-1111-4111-8111-111111111111";
const input = {
  requestType: "employer_requested",
  contact: { name: "Synthetic HR", email: "hr@example.test", phone: "" },
  request: { subject: "Supportive conversations", delivery: "Online", requirements: "None" },
  fields: {
    resourceType: "presentation", fillLevel: "draft", title: "Supportive conversations",
    goal: "Agree intended outcomes", audience: "Managers", deliverer: "workplace trainer",
    intendedFor: "companies or workplace teams", deliveryContext: "workplace session",
    tone: "calm and professional", duration: "45 minutes", notes: "Fictional test request.",
  },
  context: { recommendation: "None", employerConcern: "HR selected the subject", intendedOutcomes: "Agree intended outcomes" },
};
const makeRequest = (body = { requestId, organisationId, input }, headers = {}) => new Request("https://roothealth.app/api/intervention-proposal-email", {
  method: "POST",
  headers: { origin: "https://roothealth.app", "content-type": "application/json", authorization: "Bearer synthetic-user-token", ...headers },
  body: JSON.stringify(body),
});
const mockClient = (role = "hr_admin") => ({
  auth: { getUser: async (token) => ({ data: { user: token === "synthetic-user-token" ? { id: "33333333-3333-4333-8333-333333333333" } : null }, error: null }) },
  from: (table) => {
    const query = { select() { return this; }, eq() { return this; }, in() { return this; }, limit() { return Promise.resolve({ data: table === "organisation_members" && ["hr_admin", "organisation_admin"].includes(role) ? [{ organisation_id: organisationId, role }] : [], error: null }); }, maybeSingle() { return Promise.resolve({ data: { id: organisationId, name: "Fictional Works" }, error: null }); } };
    return query;
  },
});

test("Preview fails closed before auth or mail calls", async () => {
  let authCalls = 0; let sends = 0;
  const handler = createPOSTHandler({ env: { VERCEL_ENV: "preview" }, createClientForToken: async () => { authCalls++; }, sendEmail: async () => { sends++; } });
  const response = await handler(makeRequest());
  assert.equal(response.status, 404);
  assert.equal(authCalls, 0);
  assert.equal(sends, 0);
});

test("origin, content type, missing bearer and malformed identifiers cannot send", async (t) => {
  const cases = [
    ["wrong origin", { origin: "https://attacker.example" }, 403],
    ["missing content type", { "content-type": "text/plain" }, 415],
    ["missing bearer", { authorization: "" }, 401],
  ];
  for (const [name, headers, status] of cases) await t.test(name, async () => {
    let sends = 0;
    const handler = createPOSTHandler({ env: { VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://isolated.example", NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock" }, createClientForToken: async () => mockClient(), sendEmail: async () => { sends++; } });
    const response = await handler(makeRequest(undefined, headers));
    assert.equal(response.status, status);
    assert.equal(sends, 0);
  });
  let sends = 0;
  const handler = createPOSTHandler({ env: { VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://isolated.example", NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock" }, createClientForToken: async () => mockClient(), sendEmail: async () => { sends++; } });
  const response = await handler(makeRequest({ ...{ requestId, organisationId, input }, requestId: "not-a-uuid" }));
  assert.equal(response.status, 400);
  assert.equal(sends, 0);
});

test("non-workplace-admin member is denied before email delivery", async () => {
  let sends = 0;
  const handler = createPOSTHandler({ env: { VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://isolated.example", NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock" }, createClientForToken: async () => mockClient("member"), sendEmail: async () => { sends++; } });
  const response = await handler(makeRequest());
  assert.equal(response.status, 403);
  assert.equal(sends, 0);
});

test("authorised active-organisation admin sends one fixed-destination message", async () => {
  let sent;
  const handler = createPOSTHandler({ env: { VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://isolated.example", NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock" }, createClientForToken: async (url, key, token) => { assert.equal(url, "https://isolated.example"); assert.equal(key, "mock"); assert.equal(token, "synthetic-user-token"); return mockClient(); }, sendEmail: async (payload) => { sent = payload; } });
  const response = await handler(makeRequest());
  assert.equal(response.status, 200);
  assert.equal(sent.requestId, requestId);
  assert.equal(sent.input.organisation, "Fictional Works");
  assert.equal(sent.input.requestType, "employer_requested");
});
