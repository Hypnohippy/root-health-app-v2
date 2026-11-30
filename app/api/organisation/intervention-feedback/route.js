import { requireHRCoachOrganisationAccess, hrCoachAccessResponse } from "../../../../lib/hrCoachServerAuth.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validCount = value => Number.isSafeInteger(value) && value >= 0 && value <= 100000;

export async function POST(request) {
 try {
  const body = await request.json();
  if (!body || body.confirmed !== true ||
      typeof body.organisation_id !== "string" ||
      !UUID.test(body.action_id || "") ||
      !validCount(body.useful_and_applicable) ||
      !validCount(body.would_use_later) ||
      !validCount(body.not_relevant) ||
      !validCount(body.unsure) ||
      body.useful_and_applicable + body.would_use_later +
        body.not_relevant + body.unsure > 100000) {
    return Response.json({ error: "Enter four valid, mutually exclusive whole-number feedback totals." }, { status: 400 });
  }
  const access = await requireHRCoachOrganisationAccess({
    request, organisationId: body.organisation_id,
  });
  const { error } = await access.supabase.rpc("record_intervention_feedback_tally", {
    p_action_id:body.action_id,
    p_useful:body.useful_and_applicable,
    p_future:body.would_use_later,
    p_not_relevant:body.not_relevant,
    p_unsure:body.unsure,
  });
  if (error) return Response.json({
    error: "Feedback could not be saved. Check confirmed attendance and ensure totals do not exceed attendees.",
  }, { status: 400 });
  return Response.json({ saved:true }, { headers: { "Cache-Control":"no-store" } });
 } catch (error) {
  return hrCoachAccessResponse(error);
 }
}
