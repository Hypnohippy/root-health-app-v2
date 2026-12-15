import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const engine = readFileSync(new URL("../lib/rootOrganisationEngine.js", import.meta.url), "utf8");

test("live Root Recommended view recomputes from the signed-in active organisation", () => {
  assert.match(page, /getRootIdentity\(\)/);
  assert.match(page, /identity\?\.workplace\?\.activeOrganisation/);
  assert.match(page, /\["hr_admin", "organisation_admin"\]/);
  assert.match(page, /buildOrganisationSnapshot\(\{/);
  assert.match(page, /setRecommendation\(snapshot\.initiative\)/);
  assert.match(page, /\.eq\("organisation_id", orgId\)/);
  assert.match(page, /recommendation\.key !== "baseline-participation"/);
  assert.match(engine, /const privacyMinimum = 5/);
});

test("live request submits one authenticated same-origin email with editable Ops fields", () => {
  assert.match(page, /fetch\("\/api\/intervention-proposal-email"/);
  assert.match(page, /Authorization: `Bearer \$\{accessToken\}`/);
  assert.match(page, /requestType: "root_recommended"/);
  for (const field of ["resourceType", "fillLevel", "title: opsTitle", "goal: opsGoal", "audience", "deliverer: opsDeliverer", "intendedFor: opsIntendedFor", "deliveryContext: opsDeliveryContext", "tone: opsTone", "duration", "notes:"]) {
    assert.ok(page.includes(field), `Missing Ops field: ${field}`);
  }
  assert.match(page, /Your edited request was emailed to enquiries@roothealth\.app/);
  assert.match(page, /No separate Ops proposal record was created automatically/);
  assert.doesNotMatch(page, /roothealthops\.com\/api\/proposal-requests|formspree\.io/);
  assert.doesNotMatch(page, /initiative: "Recovery Reset Month"|workshop_title: "Recovery & Resilience Workshop"/);
});

test("the Root recommendation email preserves anonymous context and HR requirements without member records", () => {
  for (const phrase of ["ROOT RECOMMENDATION:", "ROOT REASON:", "INTENDED OUTCOME:", "ANONYMOUS OBSERVATION PRIORITIES:", "Do not add individual findings", "HR ADDITIONAL REQUIREMENTS:"]) {
    assert.ok(page.includes(phrase), `Missing context boundary: ${phrase}`);
  }
  const outgoing = page.slice(page.indexOf("body: JSON.stringify({"), page.indexOf("const result = await response.json()"));
  assert.doesNotMatch(outgoing, /assessments: assessments|members: members|profile_key:|email: m\.email/);
});
