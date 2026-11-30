import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { INTERVENTION_SCENARIOS,buildFictionalInterventionScenario } from "../lib/introducerInterventionShowcase.js";
const page=readFileSync(new URL("../components/IntroducerInterventionShowcase.js",import.meta.url),"utf8");
test("unlisted concern is available without changing synthetic score model",()=>{
 assert.ok(INTERVENTION_SCENARIOS.other);
 const result=buildFictionalInterventionScenario("other");
 assert.equal(result.privacy.baselineParticipants,18);
 assert.ok(result.initiative?.workshopTitle);
 assert.match(INTERVENTION_SCENARIOS.other.reportedContext,/HR-described/);
});
test("free-text wording is scoped to the fictional proposal, never represented as detected",()=>{
 assert.match(page,/Describe the other workplace concern/);
 assert.match(page,/maxLength=\{240\}/);
 assert.match(page,/HR-DESCRIBED OTHER CONCERN/);
 assert.match(page,/not inferred or verified from check-in data/);
 assert.doesNotMatch(page,/fetch\(|\.insert\(|\.rpc\(/);
});
