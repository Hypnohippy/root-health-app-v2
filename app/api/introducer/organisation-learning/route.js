import {history,demoDelta} from "../../../../lib/demoPeriodHistory.js";
import {
  authorizeProfessionalIntroducer,
  professionalDemoErrorResponse,
} from "../../../../lib/professionalIntroducerDemoAuth.server.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const json = (body, status = 200) => Response.json(body, { status, headers: HEADERS });

async function authorise(request) {
  if (!isIntroducerDeployment(process.env)) return { failure: json({ error: "Preview-only route." }, 404) };
  try { return { access: await authorizeProfessionalIntroducer({ request }) }; }
  catch (error) { return { failure: professionalDemoErrorResponse(error) }; }
}
const FIELDS = ["sickness_days", "turnover", "agency_spend", "overtime_hours", "vacancies"];
const cleanText = (value, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const cleanArray = (value, limit = 10, length = 80) => Array.isArray(value)
  ? value.filter((x) => typeof x === "string").slice(0, limit).map((x) => x.trim().slice(0, length)).filter(Boolean)
  : [];

function validateReview(raw,dated=false) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Provide a valid fictional review.");
  const values = {};
  for (const field of FIELDS) {
    const value = raw[field];
    if (value === "" || value == null) { values[field] = null; continue; }
    if (typeof value !== "number" && typeof value !== "string") throw new Error("Invalid business measure.");
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 100000000) throw new Error("Invalid business measure.");
    values[field] = number;
  }
  values.business_events = cleanArray(raw.business_events);
  values.initiatives = cleanArray(raw.initiatives);
  values.watch_items = cleanArray(raw.watch_items, 21, 127);
  values.business_event_notes = cleanText(raw.business_event_notes);
  values.initiative_notes = cleanText(raw.initiative_notes);
  const hasData = FIELDS.some((field) => values[field] != null) ||
    values.business_event_notes || values.initiative_notes || values.business_events.length || values.initiatives.length || values.watch_items.length;
  if (!hasData&&!dated) throw new Error("Enter at least one business measure, event or initiative.");
  return values;
}

export async function GET(request) {
  const { access, failure } = await authorise(request);
  if (failure) return failure;
  if(new URL(request.url).searchParams.has("periods")){
    try{return json({periods:await history(access)})}catch{return json({error:"History unavailable."},503)}
  }
  const { data, error } = await access.admin.from("organisation_learning_reviews")
    .select("id,review_date,sickness_days,turnover,agency_spend,overtime_hours,vacancies,business_events,business_event_notes,initiatives,initiative_notes,watch_items,root_reflection,confidence_label,created_at")
    .eq("organisation_id", access.grant.demoOrganisationId)
    // Shared seed reviews (created_by=NULL) are fictional baseline context.
    // User-authored reviews are never visible to a different introducer.
    .or(`created_by.is.null,created_by.eq.${access.userId}`)
    .order("review_date", { ascending: false })
    .order("created_at", { ascending: false }).limit(24);
  if (error) return json({ error: "Fictional review history is temporarily unavailable." }, 503);
  return json({ organisationId: access.grant.demoOrganisationId, reviews: data || [], fictional: true });
}

export async function POST(request) {
  const { access, failure } = await authorise(request);
  if (failure) return failure;
  let values;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 1048576) return json({ error: "Review exceeds the demonstration size limit." }, 413);
    const body=JSON.parse(raw);
    const dated=Array.isArray(body.entries);
    values=validateReview(body,dated);
    if(dated){
      const state=await history(access);
      const delta=demoDelta(state,body.entries,body.settings,values);
      if(new URL(request.url).searchParams.has("periods")){
        const previous=await access.admin.from("organisation_learning_reviews").select("watch_items").eq("organisation_id",access.grant.demoOrganisationId).eq("created_by",access.userId).order("created_at",{ascending:false}).limit(1);
        if(previous.error)throw Error("Check priorities.");
        values.watch_items=previous.data[0]?.watch_items||[];
      }
      Object.assign(values,delta);
    }
  } catch (error) { return json({ error: error?.message || "Invalid fictional review." }, 400); }

  // This is an append-only synthetic review. Never edit real employers or
  // accept an organisation or created_by ID from the caller.
  const { data, error } = await access.admin.from("organisation_learning_reviews")
    .insert({
      organisation_id: access.grant.demoOrganisationId,
      created_by: access.userId,
      review_date: new Date().toISOString().slice(0, 10),
      ...values,
      root_reflection: "Fictional employer learning entry submitted by an authorised introducer.",
      confidence_label: "Fictional demonstration",
    })
    .select("id,review_date,created_at").single();
  if (error) {
    console.error("INTRODUCER_ORGANISATION_LEARNING_SAVE_FAILED", error.code || "database");
    return json({ error: "The fictional review could not be saved." }, 503);
  }
  return json({ saved: true, review: data, fictional: true }, 201);
}
