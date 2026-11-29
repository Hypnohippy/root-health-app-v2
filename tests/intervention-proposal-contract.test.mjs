import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const engine = readFileSync(new URL("../lib/rootOrganisationEngine.js", import.meta.url), "utf8");

test("proposal uses active workplace identity and canonical organisation engine", () => {
  assert.match(page, /getRootIdentity\(\)/);
  assert.match(page, /identity\?\.workplace\?\.activeOrganisation/);
  assert.match(page, /buildOrganisationSnapshot\(\{/);
  assert.match(page, /setRecommendation\(snapshot\.initiative\)/);
  assert.doesNotMatch(page, /new URLSearchParams/);
});

test("proposal request uses selected recommendation, not a hardcoded recovery workshop", () => {
  assert.match(page, /initiative: recommendation\.title/);
  assert.match(page, /initiative_key: recommendation\.key/);
  assert.match(page, /workshop_title: recommendation\.workshopTitle/);
  assert.match(page, /recommendation_reason: recommendation\.reason/);
  assert.match(page, /recommendation_description: recommendation\.workshopDescription/);
  assert.match(page, /expected_outcome: recommendation\.expectedOutcome/);
  assert.match(page, /client_organisation: organisationName/);
  assert.doesNotMatch(page, /initiative: "Recovery Reset Month"/);
});

test("no evidence-derived targeted workshop request before privacy minimum", () => {
  assert.match(engine, /const privacyMinimum = 5/);
  assert.match(engine, /key: "baseline-participation"/);
  assert.match(page, /recommendation\.key !== "baseline-participation"/);
  assert.match(page, /\{canRequestWorkshop \? <>/);
});

test("canonical engine offers distinct recommended initiatives", () => {
  for (const key of ["recovery-reset", "workplace-pressure", "burnout-prevention", "emotional-resilience", "sleep-recovery", "focus-recovery", "stress-resilience", "wellbeing-foundations"]) {
    assert.ok(engine.includes(`key: "${key}"`), `Missing ${key}`);
  }
});
