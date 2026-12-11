import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const live = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const special = readFileSync(new URL("../app/special-interest-presentations/page.js", import.meta.url), "utf8");
const engine = readFileSync(new URL("../lib/rootOrganisationEngine.js", import.meta.url), "utf8");

test("original Root recommendation and privacy gate remain intact", () => {
  assert.match(engine, /const privacyMinimum = 5;/);
  assert.match(engine, /const releasedInitiative =/);
  assert.match(live, /snapshot\.initiative/);
  assert.match(live, /recommendation\.key !== "baseline-participation"/);
  assert.match(live, /Root Recommended/);
  assert.match(live, /Special Interest Presentations/);
});

test("Special Interest stays employer-requested and separate from the data recommendation path", () => {
  assert.match(special, /getRootIdentity/);
  assert.match(special, /organisation_admin/);
  assert.match(special, /employer-requested/);
  assert.match(special, /not a data-led Root recommendation|not a data-led Root recommendation/i);
  assert.doesNotMatch(special, /wellbeing_assessments|buildOrganisationSnapshot|baselineCompleted/);
  assert.match(special, /requestType:"employer_requested"/);
  assert.match(special, /recommendation:"None\. This subject was selected by the employer/);
});

test("Special Interest submits one authenticated email using editable Ops fields", () => {
  assert.match(special, /fetch\("\/api\/intervention-proposal-email"/);
  assert.match(special, /Authorization:`Bearer \$\{accessToken\}`/);
  for (const marker of ["resourceType,fillLevel", "title:opsTitle", "goal:outcomes", "audience,deliverer,intendedFor,deliveryContext,tone,duration", "notes:opsNotes.trim()||defaultOpsNotes"]) assert.ok(special.includes(marker), marker);
  assert.match(special, /Email intervention request/);
  assert.match(special, /for manual entry into Root Health Ops/);
  assert.doesNotMatch(special, /roothealthops\.com\/api\/proposal-requests|formspree\.io/);
});

test("90 and 120 minute selections are available and included in the Special Interest handoff", () => {
  for (const duration of ["90 minutes", "120 minutes"]) {
    assert.ok(special.includes(`"${duration}"`), `Missing duration option: ${duration}`);
    assert.ok(special.includes("duration,notes:opsNotes.trim()||defaultOpsNotes"), "Selected duration is not included in the email fields");
  }
});

test("sensitive subjects retain organisational-duty warning and no fabricated measurements", () => {
  assert.match(special, /bullying\|harassment\|accessibility/);
  assert.match(special, /must never replace a fair investigation/);
  assert.match(special, /No anonymous workforce wellbeing findings are claimed/);
});
