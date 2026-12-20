import { verifiedJourneys } from "../../../../lib/organisationReportingPrivacy.js";
import { requireHRCoachOrganisationAccess, createHRCoachEvidenceClient, hrCoachAccessResponse } from "../../../../lib/hrCoachServerAuth.js";
import { listOrganisationActions } from "../../../../lib/organisationActions.js";
import { evaluateInterventionOutcome } from "../../../../lib/organisationInterventionOutcomes.js";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request){
  try{
    const organisationId=new URL(request.url).searchParams.get("organisation_id")||"";
    const access=await requireHRCoachOrganisationAccess({request,organisationId});
    // The user-token check above is the authorization boundary. Sensitive
    // assessment rows stay server-side and only evaluated aggregates leave.
    const reportingDb=await createHRCoachEvidenceClient();
    const actionPage=await listOrganisationActions({supabase:reportingDb,organisationId:access.organisationId,limit:100});
    const actions=actionPage.actions.filter(a=>a.type==="intervention");
    const [membersResult,assessmentsResult,deliveriesResult,reflectionsResult,feedbackResult]=await Promise.all([
      reportingDb.from("organisation_members").select("profile_key,organisation_id,user_id,role,activated_at,revoked_at").eq("organisation_id",access.organisationId),
      reportingDb.from("wellbeing_assessments").select("organisation_id,profile_key,assessment_type,created_at,stress_score,burnout_score,sleep_score,recovery_score,mood_score,focus_score,optional_scores")
        .eq("organisation_id",access.organisationId).order("created_at",{ascending:false}).limit(10000),
      reportingDb.from("organisation_intervention_deliveries").select("action_id,organisation_id,delivery_format,delivered_by,delivery_status,attendance_count,coverage,recorded_at").eq("organisation_id",access.organisationId),
      access.supabase.rpc("intervention_reflection_aggregate",{p_organisation_id:access.organisationId}),
      reportingDb.from("organisation_intervention_feedback_tallies")
        .select("action_id,organisation_id,useful_and_applicable,would_use_later,not_relevant,unsure,recorded_at,updated_at")
        .eq("organisation_id",access.organisationId),
    ]);
    if(membersResult.error||assessmentsResult.error||deliveriesResult.error||reflectionsResult.error||feedbackResult.error)throw new Error("Cannot verify authorised evidence.");
    if((assessmentsResult.data||[]).length>=10000) {
      // A truncated history could produce a biased outcome. Fail closed instead.
      throw new Error("The assessment history exceeds the safe first-review limit.");
    }
    const journeys=verifiedJourneys(access.organisationId,membersResult.data||[],assessmentsResult.data||[]);
    const keys=[...journeys.keys()];
    const assessments=[...journeys.values()].flat();
    const deliveries=new Map((deliveriesResult.data||[]).filter(row=>row.organisation_id===access.organisationId).map(row=>[row.action_id,row]));
    const reflections=new Map((Array.isArray(reflectionsResult.data)?reflectionsResult.data:[]).map(row=>[row.action_id,row]));
    const feedback=new Map((feedbackResult.data||[])
      .filter(row=>row.organisation_id===access.organisationId)
      .map(row=>[row.action_id,row]));
    const results=actions.map(action=>({
      ...(deliveries.get(action.id)?.delivery_status==="delivered" || deliveries.get(action.id)?.delivery_status==="partially_delivered"
        ? evaluateInterventionOutcome({action,assessments,memberProfileKeys:keys})
        : {
          id:action.id,title:action.title,target:null,targetLabel:null,
          reviewDate:action.review_date,deliveryDate:action.completed_date,
          status:"inconclusive",confidence:"insufficient",before:null,after:null,change:null,count:null,
          summary:"Delivery has not been confirmed as taking place, so Root will not report a measured intervention outcome.",
          comparison:"No individual check-in data released; delivery confirmation is required before this review.",
        }),
      delivery:deliveries.get(action.id)||null,reflectionSummary:reflections.get(action.id)||null,
      workshopFeedback:feedback.get(action.id)||null,
      actionStatus:action.status, recordedOutcome:action.outcome_status,
      owner:action.owner, startDate:action.start_date,
      intendedOutcome:action.expected_outcome,
    }));
    return Response.json({reviews:results,total:actionPage.total,partial:actionPage.total>100,
      information:"These are descriptive time-bound organisational observations, not causal estimates. No individual check-ins are released."},
      {headers:{"Cache-Control":"no-store"}});
  }catch(error){return hrCoachAccessResponse(error)}
}
