import {requireHRCoachOrganisationAccess,hrCoachAccessResponse} from "../../../../lib/hrCoachServerAuth.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const oneOf=(value,values)=>values.includes(value);
const date=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request){
 try{
   const body=await request.json();
   if(!body || body.confirmed!==true || typeof body.organisation_id!=="string" ||
      !UUID.test(body.action_id||"") || !date(body.completion_date) || !date(body.review_date) ||
      !oneOf(body.delivery_format,["online","in_person"]) ||
      !oneOf(body.delivered_by,["company","root_or_external"]) ||
      !oneOf(body.delivery_status,["delivered","partially_delivered","not_delivered"]) ||
      !oneOf(body.coverage,["full","partial","not_confirmed"]) ||
      !(body.attendance_count===null || (Number.isInteger(body.attendance_count)&&body.attendance_count>=0&&body.attendance_count<=100000))
   ) return Response.json({error:"Review the delivery details before confirming."},{status:400});
   const access=await requireHRCoachOrganisationAccess({request,organisationId:body.organisation_id});
   const {error}=await access.supabase.rpc("record_intervention_delivery",{
     p_action_id:body.action_id,p_date:body.completion_date,p_review:body.review_date,
     p_format:body.delivery_format,p_provider:body.delivered_by,p_status:body.delivery_status,
     p_attendance:body.attendance_count,p_coverage:body.coverage,
   });
   if(error)return Response.json({error:"The intervention delivery could not be recorded. Check the dates and that it has not already been closed."},{status:400});
   return Response.json({recorded:true},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return hrCoachAccessResponse(e);}
}
