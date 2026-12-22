import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildFamilyHubFixtureSet, buildFamilyHubIntelligence } from "../lib/familyHubIntelligence.js";
import { buildProfessionalLearningBrief, FICTIONAL_ENGAGEMENT_CASE } from "../lib/familyHubLearning.js";
import { createFamilyHubIntelligenceResponse } from "../lib/familyHubIntelligence.server.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date("2026-12-11T12:00:00.000Z");
const PILOT = "2fb175ec-0ba0-4609-aa11-bc5b3462c646";
const OTHER = "51f36062-0c6a-49d0-a980-b2ba6e34aa4c";
const env = { ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS: PILOT };
const session = { userId: PILOT, email: "pilot@example.test", grant: { id: "fictional-grant", demoOrganisationId: "fictional-org", expiresAt: "2027-01-01T00:00:00Z", consultantLabel: "Pilot Consultant" }, admin: { fictional: true } };
const request = new Request("https://demo.example/api/family/intelligence", { headers: { authorization: "Bearer safe-test-only" } });

test("A: healthy repeat use yields one fictional client and positive guidance", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("healthy", NOW), { now: NOW });
  assert.equal(report.summary.fictionalClientCount, 1);
  assert.equal(report.summary.engagingWell, 1);
  assert.equal(report.summary.potentiallyNeedsSupport, 0);
  assert.equal(report.opportunities.length, 1);
  assert.equal(report.opportunities[0].ruleId, "sustained-positive-engagement");
  assert.equal(report.clients[0].status, "doing_well");
});

test("B: a material decline across comparable periods creates an explainable engagement review", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("declining", NOW), { now: NOW });
  const card = report.opportunities[0];
  assert.equal(card.ruleId, "declining-repeat-use");
  assert.equal(card.clientId, report.clients[0].clientId);
  assert.match(card.comparison, /→/);
  assert.match(card.service, /engagement review/i);
  assert.match(card.cannotConclude, /does not show why/i);
  assert.equal(report.summary.potentiallyNeedsSupport, 1);
  assert.equal(report.summary.leadingOpportunity.id, card.id);
  assert.equal(report.summary.suggestedNextAction, card.actions[0]);
});

test("C: a recovery changes the previous decline recommendation to resolved", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("improving", NOW), { now: NOW });
  assert.equal(report.opportunities.some((item) => item.ruleId === "declining-repeat-use"), false);
  assert.equal(report.resolved.length, 1);
  assert.match(report.resolved[0].summary, /recommendation is withdrawn/i);
  assert.equal(report.summary.potentiallyNeedsSupport, 0);
});

test("D: a new, distinct fictional client changes counts and produces only its own opportunity", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("new-client", NOW), { now: NOW });
  assert.equal(report.summary.fictionalClientCount, 2);
  assert.equal(report.summary.engagingWell, 1);
  assert.equal(report.summary.potentiallyNeedsSupport, 1);
  assert.equal(report.opportunities.length, 2);
  assert.equal(report.opportunities.find((item) => item.ruleId === "low-initial-activation").clientId, "client-vale");
  assert.equal(report.opportunities.find((item) => item.ruleId === "sustained-positive-engagement").clientId, "client-acorn");
});

test("E: stale and below-threshold evidence never creates a current recommendation", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("insufficient", NOW), { now: NOW });
  assert.equal(report.summary.insufficientEvidence, 2);
  assert.equal(report.opportunities.length, 0);
  assert.ok(report.clients.every((client) => client.limitations.length > 0));
});

test("F: distinct clients retain separate signals without cross-client leakage", () => {
  const report = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("mixed", NOW), { now: NOW });
  assert.equal(report.summary.fictionalClientCount, 2);
  assert.equal(report.summary.engagingWell, 1);
  assert.equal(report.summary.potentiallyNeedsSupport, 1);
  assert.deepEqual(new Set(report.opportunities.map((item) => item.clientId)), new Set(["client-acorn", "client-fern"]));
  assert.match(report.opportunities.find((item) => item.ruleId === "declining-repeat-use").clientName, /Fernline/);
  assert.match(report.opportunities.find((item) => item.ruleId === "sustained-positive-engagement").clientName, /Acorn/);
});

test("configured rules cover low follow-through and verified organisational change without defaulting to more training", () => {
  const fixtures = buildFamilyHubFixtureSet("new-client", NOW);
  const learning = { id: "learning", name: "Mossbank (fictional)", fictional: true, periods: [{ label: "Recent", start: "2026-11-13T00:00:00Z", end: "2026-12-10T00:00:00Z", respondents: 8, learningCompleted: true, learningFollowThroughRate: 0.32 }] };
  const change = { id: "change", name: "Larkwell (fictional)", fictional: true, periods: [{ label: "Recent", start: "2026-11-13T00:00:00Z", end: "2026-12-10T00:00:00Z", respondents: 8 }], organisationalChange: { verified: true, summary: "confirmed shift change", date: "2026-12-01T00:00:00Z" } };
  const report = buildFamilyHubIntelligence([...fixtures, learning, change], { now: NOW });
  const followThrough = report.opportunities.find((item) => item.ruleId === "low-learning-follow-through");
  const orgChange = report.opportunities.find((item) => item.ruleId === "verified-organisational-change");
  assert.ok(followThrough);
  assert.match(followThrough.service, /implementation review/i);
  assert.doesNotMatch(followThrough.service, /workshop/i);
  assert.ok(orgChange);
  const learningFixture = buildFamilyHubFixtureSet("learning-follow-through", NOW);
  const changeFixture = buildFamilyHubFixtureSet("organisational-change", NOW);
  assert.equal(buildFamilyHubIntelligence(learningFixture, { now: NOW }).opportunities[0].ruleId, "low-learning-follow-through");
  assert.equal(buildFamilyHubIntelligence(changeFixture, { now: NOW }).opportunities[0].ruleId, "verified-organisational-change");
});

test("non-comparable repeat-use periods and unverified organisation changes are not used", () => {
  const mismatch = { id: "mismatch", name: "Mismatch (fictional)", fictional: true, periods: [
    { label: "Prior", start: "2026-09-01T00:00:00Z", end: "2026-09-28T00:00:00Z", respondents: 9, repeatUseRate: 0.8 },
    { label: "Current", start: "2026-11-13T00:00:00Z", end: "2026-12-10T00:00:00Z", respondents: 9, repeatUseRate: 0.3 },
  ], organisationalChange: { verified: false, summary: "unverified change", date: "2026-12-01T00:00:00Z" } };
  const report = buildFamilyHubIntelligence([mismatch], { now: NOW });
  assert.equal(report.opportunities.length, 0);
  assert.match(report.clients[0].limitations.join(" "), /not comparable/i);
});

test("same-client data changes recalculate metrics and active cards from a single report", () => {
  const healthy = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("healthy", NOW), { now: NOW });
  const declining = buildFamilyHubIntelligence(buildFamilyHubFixtureSet("declining", NOW), { now: NOW });
  assert.equal(healthy.clients[0].clientId, declining.clients[0].clientId);
  assert.notEqual(healthy.summary.potentiallyNeedsSupport, declining.summary.potentiallyNeedsSupport);
  assert.notEqual(healthy.opportunities[0]?.id || null, declining.opportunities[0]?.id || null);
});

test("repeat decline is rule-configured and rates outside 0-100% do not produce a card", async () => {
  const { FAMILY_HUB_RULE_CONFIG } = await import("../lib/familyHubIntelligence.js");
  assert.equal(FAMILY_HUB_RULE_CONFIG.minimumContributors, 5);
  assert.equal(FAMILY_HUB_RULE_CONFIG.minimumMaterialRepeatUseDecline, 0.15);
  const invalid = { id: "invalid", name: "Invalid (fictional)", fictional: true, periods: [
    { label: "Prior", start: "2026-10-15T00:00:00Z", end: "2026-11-11T00:00:00Z", respondents: 8, repeatUseRate: 1.2 },
    { label: "Current", start: "2026-11-12T00:00:00Z", end: "2026-12-09T00:00:00Z", respondents: 8, repeatUseRate: 0.2 },
  ] };
  assert.equal(buildFamilyHubIntelligence([invalid], { now: NOW }).opportunities.length, 0);
});

test("duplicate fixture identities are counted once", () => {
  const fixtures = buildFamilyHubFixtureSet("healthy", NOW);
  const report = buildFamilyHubIntelligence([...fixtures, fixtures[0]], { now: NOW });
  assert.equal(report.summary.fictionalClientCount, 1);
});

test("existing demo aggregate adapter requires the same pilot identity and returns no row-level data", async () => {
  let loadedGrant = null;
  const response = await createFamilyHubIntelligenceResponse(request, {
    env,
    enabled: true,
    authorize: async () => session,
    loadState: async ({ grantId }) => { loadedGrant = grantId; return { members: [{ employee_key: "employee-private", display_name: "Not returned" }], assessments: [{ assessment_key: "private-row" }] }; },
    buildAggregate: () => ({
      organisationSize: 24, baselineSuppressed: false, outcomeSuppressed: false, wellbeingIndex: 71,
      confidence: { label: "Evidence protected" },
      assessmentWindow: [{ label: "Baseline", participants: 18, stress: 4.1 }, { label: "Follow-up", participants: 4, stress: 4.8 }],
      cautions: ["Higher assessment scores represent greater self-reported difficulty."],
    }),
  });
  assert.equal(response.status, 200);
  assert.equal(loadedGrant, "fictional-grant");
  const body = await response.json();
  assert.equal(body.fictional, true);
  assert.equal(body.readOnly, true);
  assert.deepEqual(body.assessmentPeriods.map((period) => period.label), ["Baseline"]);
  assert.deepEqual(body.unavailableMeasures, ["platform activation", "repeat platform use", "learning follow-through", "employer-authorised organisational change"]);
  assert.equal(body.assessmentPeriods[0].employee_key, undefined);
  assert.doesNotMatch(JSON.stringify(body), /employee-private|private-row|fictional-grant/);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("the aggregate adapter does not read demo data for an unlisted account", async () => {
  let loaded = false;
  const response = await createFamilyHubIntelligenceResponse(request, {
    env,
    enabled: true,
    authorize: async () => ({ ...session, userId: OTHER }),
    loadState: async () => { loaded = true; return { members: [], assessments: [] }; },
  });
  assert.equal(response.status, 404);
  assert.equal(loaded, false);
});

test("professional learning builds an editable copy-ready fictional brief without persistence", () => {
  const brief = buildProfessionalLearningBrief({ observation: "Updated fictional aggregate", hrQuestions: "Which channels?" });
  assert.match(brief, /FICTIONAL HR CONVERSATION BRIEF/);
  assert.match(brief, /Updated fictional aggregate/);
  assert.match(brief, /Which channels\?/);
  assert.match(brief, /does not tell us why/i);
  const source = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  assert.match(source, /Copy conversation brief/);
  assert.match(source, /browser memory only/);
  assert.match(source, /item\.observedSignal/);
  assert.match(source, /item\.cannotConclude/);
  assert.match(source, /item\.followUp/);
  assert.doesNotMatch(source, /item\.(?:signal|unknown|followup)\b/);
  const learningStart = source.indexOf("function ProfessionalLearningContent");
  const learningEnd = source.indexOf("const SECTION_CONTENT", learningStart);
  const learningComponent = source.slice(learningStart, learningEnd);
  assert.doesNotMatch(learningComponent, /method:\s*["']POST|JSON\.stringify\(brief\)|recordFamilyHubActivity\(\{[^}]*observation/);
  assert.match(learningComponent, /navigator\.clipboard\.writeText\(brief\)/);
  const captureComponent = source.slice(source.indexOf("function FamilyHubActivityCapture"), learningStart);
  assert.match(captureComponent, /Send support request to Root/);
  assert.doesNotMatch(captureComponent, /observation|hrQuestions|copiedBrief|clipboardContents/);
  assert.match(FICTIONAL_ENGAGEMENT_CASE.employer, /fictional/i);
});

test("future intelligence contracts keep employer, partner success and collective learning separate", () => {
  const contracts = fs.readFileSync(path.join(root, "docs", "family-hub-intelligence-contracts.md"), "utf8");
  for (const heading of ["Employer-approved intelligence", "Partner Success Intelligence", "Collective Professional Learning Intelligence"]) assert.ok(contracts.includes(heading));
  assert.match(contracts, /No WhatsApp scraping/i);
  assert.match(contracts, /Never include employee names/i);
});
