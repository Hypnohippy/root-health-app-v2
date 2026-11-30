import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const migration=read("supabase/migrations/20261130154702_intervention_hr_feedback_tallies.sql");
const route=read("app/api/organisation/intervention-feedback/route.js");
const reviewApi=read("app/api/organisation/intervention-reviews/route.js");
const page=read("app/intervention-review/page.js");
const evaluator=read("lib/organisationInterventionOutcomes.js");
const application=read("app/assessment/page.js");
const proposal=read("app/presentation-support/page.js");

test("HR can record four exclusive attendance-bounded categories",()=>{
 for(const marker of ["How many found it useful", "How many would use this knowledge later",
   "How many felt it was not for them", "How many were unsure",
   "Did not respond","Record aggregate feedback","Correct aggregate counts",
   "HR-reported","Math.max(0,attendance-answered)"]){
   assert.ok(page.includes(marker),marker);
 }
 assert.match(page,/numbers\.reduce\(\(a,b\)=>a\+b,0\)>attendance/);
 assert.match(page,/Number\.isSafeInteger/);
 assert.match(route,/requireHRCoachOrganisationAccess/);
 assert.match(route,/body\.confirmed !== true/);
 assert.match(route,/record_intervention_feedback_tally/);
});

test("database enforces membership, delivered session, counts and attendance maximum",()=>{
 assert.match(migration,/create table if not exists public\.organisation_intervention_feedback_tallies/);
 assert.match(migration,/enable row level security/);
 assert.match(migration,/m\.user_id=auth\.uid\(\)/);
 assert.match(migration,/m\.role in \('organisation_admin','hr_admin'\)/);
 assert.match(migration,/delivery\.delivery_status not in \('delivered','partially_delivered'\)/);
 assert.match(migration,/total>delivery\.attendance_count/);
 assert.match(migration,/revoke all on public\.organisation_intervention_feedback_tallies from public,anon,authenticated/);
 assert.match(migration,/grant select on public\.organisation_intervention_feedback_tallies to authenticated/);
 assert.match(migration,/security definer/);
 assert.match(migration,/on conflict\(action_id\) do update/);
 assert.doesNotMatch(migration,/grant insert on public\.organisation_intervention_feedback_tallies/);
});
test("HR totals are separately sourced and cannot fake wellbeing outcomes",()=>{
 assert.match(reviewApi,/organisation_intervention_feedback_tallies/);
 assert.match(reviewApi,/workshopFeedback:feedback\.get\(action\.id\)/);
 assert.match(reviewApi,/evaluateInterventionOutcome/);
 assert.match(reviewApi,/intervention_reflection_aggregate/);
 assert.doesNotMatch(reviewApi,/workshopFeedback:.*status:/);
 assert.match(page,/distinct from private employee reflections and from independently measured wellbeing change/);
 assert.match(evaluator,/Change cannot be attributed to this intervention/);
});
test("audit: recommendation, confirmation, ordinary check-in and date-bound review remain explicit",()=>{
 assert.match(proposal,/Plan intervention outcome review/);
 assert.match(page,/Confirm and save record/);
 assert.match(page,/Confirm and save delivery/);
 assert.match(page,/Confirm aggregate feedback/);
 assert.match(application,/assessmentType==="checkin"/);
 assert.match(application,/intervention_reflection_candidate/);
 assert.match(evaluator,/MIN_PRIVATE_COHORT = 5/);
 assert.match(evaluator,/28\*DAY_MS/);
 assert.match(evaluator,/reviewed>observedNow/);
 assert.match(reviewApi,/delivery_status==="delivered"/);
 assert.match(reviewApi,/Delivery has not been confirmed/);
});
