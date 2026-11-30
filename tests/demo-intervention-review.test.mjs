import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {evaluateInterventionOutcome,outcomeContract} from "../lib/organisationInterventionOutcomes.js";

const page=readFileSync(new URL("../app/intervention-review/page.js",import.meta.url),"utf8");
test("fictional intervention review has no mutations, real API fetches or messages",()=>{
  assert.match(page,/Fictional demonstration/);
  assert.match(page,/nothing is saved or sent/);
  assert.match(page,/evaluateInterventionOutcome/);
  assert.doesNotMatch(page,/fetch\(|\.insert\(|\.upsert\(|sendMail\(|\.rpc\(/);
});
test("fictional comparison still suppresses results for fewer than five paired people",()=>{
  const keys=Array.from({length:3},(_,i)=>`fictional-${i}`);
  const assessments=keys.flatMap(profile_key=>[
    {profile_key,created_at:"2026-03-08T10:00:00Z",recovery_score:6.2},
    {profile_key,created_at:"2026-04-09T10:00:00Z",recovery_score:4.8},
  ]);
  const result=evaluateInterventionOutcome({
    action:{type:"intervention",status:"in_review",start_date:"2026-02-28",completed_date:"2026-03-15",review_date:"2026-04-15",success_measure:outcomeContract("recovery_score")},
    memberProfileKeys:keys,assessments,now:new Date("2026-05-01"),
  });
  assert.equal(result.status,"inconclusive");
  assert.equal(result.before,null);
  assert.equal(result.count,null);
});
