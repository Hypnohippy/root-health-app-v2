import assert from "node:assert/strict";
import test from "node:test";
import { buildInterventionProposalEmail, sendInterventionProposalEmail } from "../lib/interventionProposalEmail.server.js";
import { OPS_BRIEF_OPTIONS } from "../lib/interventionOpsBrief.js";

const base = {
  requestType: "root_recommended",
  organisation: "Northwind Fictional",
  contact: { name: "Synthetic HR Contact", email: "hr@example.test", phone: "" },
  request: { subject: "Recovery workshop", delivery: "45 minutes; online", requirements: "Avoid Fridays." },
  fields: {
    resourceType: "presentation", fillLevel: "draft", title: "Recovery workshop",
    goal: "Agree practical recovery actions", audience: "Employees",
    deliverer: "workplace trainer", intendedFor: "companies or workplace teams",
    deliveryContext: "workplace session", tone: "calm and professional", duration: "45 minutes",
    notes: "Anonymous aggregate context only.",
  },
  context: { recommendation: "Root recommendation context", employerConcern: "None supplied", intendedOutcomes: "Practical recovery actions" },
};

test("Ops-compatible email has both sections, all creator fields and employer contact details", () => {
  const message = buildInterventionProposalEmail(base);
  assert.equal(message.to, "enquiries@roothealth.app");
  assert.equal(message.reply_to, "enquiries@roothealth.app");
  for (const value of [
    "A. EMPLOYER ENQUIRY", "Organisation: Northwind Fictional", "Contact name: Synthetic HR Contact",
    "Work email: hr@example.test", "Phone:", "B. COPY INTO ROOT HEALTH OPS — CREATE RESOURCE",
    "Resource type: presentation", "Fill level: draft", "Title / topic: Recovery workshop",
    "Goal: Agree practical recovery actions", "Audience: Employees", "Who is delivering this?: workplace trainer",
    "Who is this for?: companies or workplace teams", "How will this be used or delivered?: workplace session",
    "Tone: calm and professional", "Duration: 45 minutes", "Notes:",
    "Prepared for manual entry", "does not create an Ops resource",
  ]) assert.ok(message.text.includes(value), value);
});

test("employer-selected subjects are never labelled as Root recommendations", () => {
  const message = buildInterventionProposalEmail({
    ...base,
    requestType: "employer_requested",
    request: { ...base.request, subject: "Bullying prevention" },
    context: { recommendation: "None", employerConcern: "Bullying prevention", intendedOutcomes: "Know reporting routes" },
  });
  assert.match(message.text, /Employer-requested Special Interest presentation — not a Root data-led recommendation/);
  assert.match(message.text, /no workforce finding is claimed for this employer-selected topic/);
  assert.doesNotMatch(message.text, /Root recommendation context from the live V2 view/);
});

test("Root recommendation email preserves intended outcomes and does not claim individual evidence or causation", () => {
  const message = buildInterventionProposalEmail(base);
  assert.match(message.text, /Root Recommended intervention/);
  assert.match(message.text, /Root recommendation context: Root recommendation context/);
  assert.match(message.text, /Intended outcomes: Practical recovery actions/);
  assert.match(message.text, /do not add individual findings or imply causation/);
});

test("Resend call is mocked, fixed to enquiries, and carries a stable idempotency key", async () => {
  let observed;
  const result = await sendInterventionProposalEmail({
    input: base,
    requestId: "11111111-2222-4333-8444-555555555555",
    env: { RESEND_API_KEY: "mock-test-value" },
    fetcher: async (url, options) => {
      observed = { url, options };
      return { ok: true, json: async () => ({ id: "mock-message-id" }) };
    },
  });
  assert.equal(result.accepted, true);
  assert.equal(observed.url, "https://api.resend.com/emails");
  assert.equal(observed.options.redirect, "error");
  assert.equal(observed.options.headers["Idempotency-Key"], "root-intervention-11111111-2222-4333-8444-555555555555");
  assert.deepEqual(JSON.parse(observed.options.body).to, ["enquiries@roothealth.app"]);
});

test("unconfirmed delivery never exposes provider response details", async () => {
  await assert.rejects(
    sendInterventionProposalEmail({ input: base, requestId: "11111111-2222-4333-8444-555555555555", env: { RESEND_API_KEY: "mock" }, fetcher: async () => ({ ok: false, text: async () => "private provider detail" }) }),
    (error) => error.message === "Email delivery could not be confirmed. Check enquiries before retrying.",
  );
});

test("editable brief options match the supported Ops creator values", () => {
  assert.deepEqual(OPS_BRIEF_OPTIONS.resourceTypes.map(([value]) => value), ["presentation", "webinar_outline", "course", "guide", "worksheet"]);
  assert.deepEqual(OPS_BRIEF_OPTIONS.fillLevels.map(([value]) => value), ["skeleton", "draft", "ready"]);
  assert.ok(OPS_BRIEF_OPTIONS.deliverers.some(([value]) => value === "workplace trainer"));
  assert.ok(OPS_BRIEF_OPTIONS.intendedFor.some(([value]) => value === "companies or workplace teams"));
  assert.ok(OPS_BRIEF_OPTIONS.deliveryContexts.some(([value]) => value === "workplace session"));
});

test("email subject is single-line and malformed request IDs are rejected", async () => {
  const message = buildInterventionProposalEmail({ ...base, request: { ...base.request, subject: "Workshop\r\nInjected: value" } });
  assert.doesNotMatch(message.subject, /[\r\n\u0000-\u001f\u007f]/);
  await assert.rejects(sendInterventionProposalEmail({ input: base, requestId: "not-a-uuid", env: { RESEND_API_KEY: "mock" }, fetcher: async () => { throw new Error("must not fetch"); } }), /Invalid request identifier/);
});
