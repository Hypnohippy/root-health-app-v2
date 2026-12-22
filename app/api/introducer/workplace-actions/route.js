import { authorizeProfessionalIntroducer, professionalDemoErrorResponse } from "../../../../lib/professionalIntroducerDemoAuth.server.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";
import { handleOrganisationInsights } from "../../../../lib/organisationInsightsServer.js";
import { renderCorporateDocument } from "../../../../lib/corporateDocumentPdf.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const json = (body, status=200) => Response.json(body,{status,headers});
const fields = ["title","type","rationale","evidence_summary","expected_outcome","success_measure","owner","review_date","source_question"];
const text = (value,max) => typeof value === "string" ? value.trim().slice(0,max) : "";
const maxLength = {title:200,rationale:4000,evidence_summary:4000,expected_outcome:4000,success_measure:4000,owner:200,source_question:1000};
const statuses = ["planned","in_progress","in_review","completed","cancelled"];
const types = ["action_plan","intervention","decision"];
const printable = value => String(value ?? "").replace(/[^\x20-\x7e\n]/g," ").slice(0,12000);

async function authorize(request) {
  if (!isIntroducerDeployment(process.env)) return { failure: json({error:"Preview only."},404) };
  try { return { access: await authorizeProfessionalIntroducer({ request }) }; }
  catch(error) { return { failure: professionalDemoErrorResponse(error) }; }
}
function validatedDraft(draft) {
  if (!draft || typeof draft !== "object" || Array.isArray(draft)) throw new Error("Review your proposed action.");
  if (Object.keys(draft).some(key => !fields.includes(key))) throw new Error("Unsupported action field.");
  const output={};
  for(const [key,max] of Object.entries(maxLength)){
    if(draft[key] != null && typeof draft[key] !== "string") throw new Error("Invalid action field.");
    if((draft[key] || "").length > max) throw new Error("Action field is too long.");
    output[key]=text(draft[key],max);
  }
  if(!output.title) throw new Error("An action title is required.");
  output.type = types.includes(draft.type) ? draft.type : "action_plan";
  const review = draft.review_date;
  if(review !== "" && review != null) {
    if(typeof review !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(review) ||
      !Number.isFinite(Date.parse(review)) || new Date(review).toISOString().slice(0,10)!==review)
      throw new Error("Review date is invalid.");
  }
  output.review_date = review || null;
  output.status="planned";
  return output;
}
const pdfScore = value => printable(Number.isFinite(value) ? Number(value.toFixed(2)) : value);
async function evidence(request,access) {
  const url = new URL("/api/organisation/insights",request.url);
  url.searchParams.set("organisationId",access.grant.demoOrganisationId);
  const response = await handleOrganisationInsights(new Request(url,{headers:{Authorization:request.headers.get("authorization") || ""}}));
  if(!response.ok) throw new Error("Protected evidence temporarily unavailable.");
  const data = await response.json();
  if(data.organisationId !== access.grant.demoOrganisationId || !data.snapshot) throw new Error("Protected evidence scope mismatch.");
  const s=data.snapshot,p=s.participation||{};
  const lines=[
    "FICTIONAL DEMONSTRATION - NOT CUSTOMER EVIDENCE",
    "Employer: " + printable(data.organisation?.name || "Northstar Studio"),
    "Evidence release: server-verified privacy-protected organisational aggregates only",
    "Privacy minimum: " + Number(s.privacyMinimum||5),
    "Baseline suppressed: " + (s.baselineSuppressed !== false ? "yes":"no"),
    "Outcomes suppressed: " + (s.outcomeSuppressed !== false ? "yes":"no"),
    "Baseline participants: " + printable(p.baselineCompleted ?? "unavailable"),
    "Matched participants: " + printable(p.matchedParticipants ?? "unavailable"),
  ];
  if(s.baselineSuppressed === false){
    for(const m of Array.isArray(s.metricResults)?s.metricResults.slice(0,10):[]){
      const label=printable(m.label||m.key||"Measure");
      lines.push(label+" - baseline "+pdfScore(m.start??"suppressed")+", current "+pdfScore(m.current??"suppressed")+", matched change "+pdfScore(s.outcomeSuppressed===false?(m.change??"unavailable"):"suppressed"));
    }
  }
  lines.push("Evidence confidence label: "+printable(s.confidenceLabel||"Not established"));
  lines.push("Root focus: "+printable(s.recommendedFocus||"Not established"));
  lines.push("Interpretation: observed changes are not causal proof. Missing or suppressed evidence must not be inferred.");
  return { employer:printable(data.organisation?.name||"Northstar Studio"), content:lines.join("\n") };
}
export async function GET(request) {
  const {access,failure}=await authorize(request); if(failure)return failure;
  const {data,error}=await access.admin.from("professional_introducer_demo_actions")
    .select("id,title,type,status,rationale,evidence_summary,expected_outcome,success_measure,owner,review_date,source_question,created_at")
    .eq("grant_id",access.grant.id).eq("user_id",access.userId).eq("organisation_id",access.grant.demoOrganisationId)
    .order("created_at",{ascending:false}).limit(50);
  return error?json({error:"Fictional actions cannot be loaded."},503):json({actions:data||[],fictional:true});
}
export async function POST(request) {
  const {access,failure}=await authorize(request); if(failure)return failure;
  let body;
  try {
    const raw=await request.text();
    if(Buffer.byteLength(raw,"utf8")>18000)return json({error:"Request is too large."},413);
    body=JSON.parse(raw);
  }catch{return json({error:"Invalid review request."},400);}
  if(body?.operation==="save"){
    if(body.confirmed!==true)return json({error:"Review and confirm this action before saving."},400);
    let draft;
    try{draft=validatedDraft(body.action);}catch(e){return json({error:e.message},400);}
    const {data,error}=await access.admin.from("professional_introducer_demo_actions").insert({
      ...draft,grant_id:access.grant.id,user_id:access.userId,organisation_id:access.grant.demoOrganisationId,
    }).select("id,title,status,created_at").single();
    if(error){console.error("INTRODUCER_DEMO_ACTION_SAVE_FAILED",error.code||"database");return json({error:"Fictional action could not be saved."},503);}
    return json({saved:true,action:data,fictional:true},201);
  }
  if(body?.operation==="pdf" || body?.operation==="draft_pdf"){
    if(body.confirmed!==true)return json({error:"Review and confirm the document before exporting."},400);
    let context;
    try{context=await evidence(request,access);}catch{return json({error:"Protected fictional evidence is currently unavailable."},503);}
    const draftTitle=text(body.title,160);
    const draftBody=text(body.content,8000);
    if(body.operation==="draft_pdf" && (!draftTitle || !draftBody || body.content?.length>8000))
      return json({error:"Provide a document title and a bounded draft."},400);
    const finalTitle=body.operation==="pdf"?"Root protected organisational evidence":"Fictional organisation document draft";
    const content=body.operation==="pdf"?context.content:
      ["FICTIONAL DEMONSTRATION - USER-EDITED NARRATIVE - NOT VERIFIED FACTS",
        "Title: "+printable(draftTitle),"Draft narrative (unverified):",printable(draftBody),
        "Immutable protected evidence appendix",context.content].join("\n\n");
    try {
      const bytes=await renderCorporateDocument({title:finalTitle,content},{organisationName:context.employer});
      return new Response(bytes,{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="root-fictional-workplace-review.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
    }catch{ return json({error:"PDF could not be prepared from the protected fictional snapshot."},503); }
  }
  return json({error:"Unsupported demonstration action."},400);
}
