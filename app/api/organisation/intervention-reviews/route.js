import { requireHRCoachOrganisationAccess, hrCoachAccessResponse } from "../../../../lib/hrCoachServerAuth.js";
import { listOrganisationActions } from "../../../../lib/organisationActions.js";
import { evaluateInterventionOutcome } from "../../../../lib/organisationInterventionOutcomes.js";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request){
  try{
    const organisationId=new URL(request.url).searchParams.get("organisation_id")||"";
    const access=await requireHRCoachOrganisationAccess({request,organisationId});
    // Pages use the same authenticated client and RLS as HR Coach.
    const actionPage=await listOrganisationActions({supabase:access.supabase,organisationId:access.organisationId,limit:100});
    const actions=actionPage.actions.filter(a=>a.type==="intervention");
    const [membersResult,assessmentsResult]=await Promise.all([
      access.supabase.from("organisation_members").select("profile_key,organisation_id").eq("organisation_id",access.organisationId),
      access.supabase.from("wellbeing_assessments").select("organisation_id,profile_key,assessment_type,created_at,stress_score,burnout_score,sleep_score,recovery_score,mood_score,focus_score")
        .eq("organisation_id",access.organisationId).order("created_at",{ascending:false}).limit(10000),
    ]);
    if(membersResult.error||assessmentsResult.error)throw new Error("Cannot verify authorised evidence.");
    if((assessmentsResult.data||[]).length>=10000) {
      // A truncated history could produce a biased outcome. Fail closed instead.
      throw new Error("The assessment history exceeds the safe first-review limit.");
    }
    const keys=(membersResult.data||[]).filter(m=>m.organisation_id===access.organisationId).map(m=>m.profile_key);
    const assessments=(assessmentsResult.data||[]).filter(a=>a.organisation_id===access.organisationId);
    const results=actions.map(action=>({
      ...evaluateInterventionOutcome({action,assessments,memberProfileKeys:keys}),
      actionStatus:action.status, recordedOutcome:action.outcome_status,
      owner:action.owner, startDate:action.start_date,
      intendedOutcome:action.expected_outcome,
    }));
    return Response.json({reviews:results,total:actionPage.total,partial:actionPage.total>100,
      information:"These are descriptive time-bound organisational observations, not causal estimates. No individual check-ins are released."},
      {headers:{"Cache-Control":"no-store"}});
  }catch(error){return hrCoachAccessResponse(error)}
}
