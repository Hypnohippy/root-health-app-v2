import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const load=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const migration=load("supabase/migrations/20261130105355_intervention_delivery_reflections.sql");
const hardening=load("supabase/migrations/20261130105433_intervention_delivery_rpc_only.sql");
const review=load("app/intervention-review/page.js");
const assessment=load("app/assessment/page.js");
const api=load("app/api/organisation/intervention-delivery/route.js");
const reviewApi=load("app/api/organisation/intervention-reviews/route.js");

test("HR delivery confirms 2 independent dimensions: channel and provider, and evidence quality",()=>{
  assert.match(review,/Online/);
  assert.match(review,/In person/);
  assert.match(review,/Company's own team/);
  assert.match(review,/Root Health or external presenter/);
  assert.match(review,/Fully|fully/);
  assert.match(review,/partially_delivered/);
  assert.match(review,/not_delivered/);
  assert.match(review,/attendance_count/);
  assert.match(review,/Confirm and save delivery/);
  assert.match(api,/record_intervention_delivery/);
  assert.match(api,/requireHRCoachOrganisationAccess/);
  assert.match(api,/body\.confirmed!==true/);
});
test("atomic HR delivery update is scoped to an existing intervention with HR membership and a date guard",()=>{
  assert.match(migration,/create or replace function public\.record_intervention_delivery/);
  assert.match(migration,/security definer/);
  assert.match(migration,/m\.user_id=auth\.uid\(\)/);
  assert.match(migration,/m\.role in \('organisation_admin','hr_admin'\)/);
  assert.match(migration,/selected\.type<>'intervention'/);
  assert.match(migration,/p_date>current_date/);
  assert.match(migration,/p_review<=p_date/);
  assert.match(migration,/insert into public\.organisation_intervention_deliveries/);
  assert.match(migration,/recorded_by uuid not null/);
  assert.match(hardening,/revoke insert,update,delete on public\.organisation_intervention_deliveries/);
});
test("ordinary check-in succeeds even if optional reflection is unavailable",()=>{
  assert.match(assessment,/setSaved\(true\)/);
  const positionSaved=assessment.indexOf("setSaved(true)");
  const positionCandidate=assessment.indexOf('supabase.rpc("intervention_reflection_candidate"');
  assert.ok(positionCandidate>positionSaved);
  assert.match(assessment,/assessmentType==="checkin"/);
  assert.ok(assessment.includes('const workplace = (activeExperience === "workplace" && !guide.active) || contributing;'));
  assert.ok(assessment.includes('if(workplace && assessmentType==="checkin" && organisationId)'));
  assert.match(assessment,/saveInterventionReflection\("skip"\)|\["skip","Skip"\]/);
  assert.match(assessment,/I didn't attend/);
  assert.match(assessment,/HR cannot see your individual response/);
  assert.doesNotMatch(assessment,/organisation_intervention_reflections"\)\.select/);
});
test("an employee can submit only once after a matching authorised check-in",()=>{
  assert.match(migration,/unique\(action_id,user_id\)/);
  assert.match(migration,/create or replace function public\.submit_intervention_reflection/);
  assert.match(migration,/where m\.organisation_id=selected\.organisation_id and m\.user_id=auth\.uid\(\)/);
  assert.match(migration,/wa\.profile_key=m\.profile_key/);
  assert.match(migration,/wa\.created_at>=now\(\)-interval '2 hours'/);
  assert.match(migration,/current_date between selected\.completed_date\+7 and selected\.completed_date\+60/);
  assert.match(migration,/grant execute on function public\.submit_intervention_reflection/);
});
test("employer sees only restricted aggregates, never individual responses",()=>{
  assert.match(migration,/enable row level security;/);
  assert.match(migration,/organisation_intervention_reflections_own_select/);
  assert.doesNotMatch(migration,/organisation_intervention_reflections_hr_select/);
  assert.match(migration,/having count\(\*\)>=5/);
  for(const name of ["used","not_yet","not_useful","did_not_attend"])
    assert.match(migration,new RegExp("response='"+name+"'\\)\\=0 or"));
  assert.match(reviewApi,/access\.supabase\.rpc\("intervention_reflection_aggregate"/);
  assert.match(reviewApi,/reflectionSummary/);
  assert.doesNotMatch(reviewApi,/organisation_intervention_reflections"\)\.select/);
  assert.doesNotMatch(reviewApi,/recorded_by:\w+|profile_key:\s*\w+\./);
});
test("without confirmed workshop delivery, no improvement can be awarded",()=>{
  assert.match(reviewApi,/delivery_status==="delivered"/);
  assert.match(reviewApi,/delivery_status==="partially_delivered"/);
  assert.match(reviewApi,/Delivery has not been confirmed/);
});
