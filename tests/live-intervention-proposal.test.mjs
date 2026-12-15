import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const engine = readFileSync(new URL("../lib/rootOrganisationEngine.js", import.meta.url), "utf8");

test("live interventions use authorised active organisation and shared recommendation engine", () => {
  assert.match(page, /getRootIdentity\(\)/);
  assert.match(page, /identity\?\.workplace\?\.activeOrganisation/);
  assert.match(page, /\["hr_admin", "organisation_admin"\]/);
  const route = readFileSync(new URL("../app/api/organisation/reporting/route.js", import.meta.url), "utf8");
  assert.match(page, /const orgId = membership\.organisation_id;/);
  assert.match(page, /const report = await loadAuthorisedOrganisationReport\(orgId\);/);
  assert.match(page, /const snapshot = report\.snapshot;/);
  assert.match(route, /await requireHRCoachOrganisationAccess\(\{ request, organisationId \}\)/);
  assert.match(route, /loadAuthorisedHRCoachEvidence\(\{[\s\S]*?organisationId: access\.organisationId,/);
  assert.match(route, /buildOrganisationSnapshot\(protectedEvidence\)/);
  assert.match(page, /setRecommendation\(snapshot\.initiative\)/);
  assert.doesNotMatch(page, /\.from\("wellbeing_assessments"\)/);
});

test("proposal sends chosen intervention and its rationale rather than fixed Recovery", () => {
  for (const piece of [
    "initiative: recommendation.title", "initiative_key: recommendation.key",
    "workshop_title: recommendation.workshopTitle", "recommendation_reason: recommendation.reason",
    "recommendation_description: recommendation.workshopDescription",
    "desired_outcomes: recommendation.expectedOutcome", "client_organisation: organisationName",
  ]) assert.ok(page.includes(piece), `Missing ${piece}`);
  assert.doesNotMatch(page, /initiative: "Recovery Reset Month"/);
  assert.doesNotMatch(page, /workshop_title: "Recovery & Resilience Workshop"/);
});

test("live page excludes demo fixtures and suppresses targeted proposals below privacy minimum", () => {
  assert.doesNotMatch(page, /demoMode|DEMO_SCENARIOS|buildIllustrativeInterventionSnapshot|\.vercel\.app/);
  assert.match(page, /recommendation\.key !== "baseline-participation"/);
  assert.match(engine, /const privacyMinimum = 5/);
  assert.match(engine, /key: "baseline-participation"/);
});
