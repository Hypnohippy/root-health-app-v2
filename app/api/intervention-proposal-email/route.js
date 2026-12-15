import { sendInterventionProposalEmail } from "../../../lib/interventionProposalEmail.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (body, status) => Response.json(body, { status, headers: noStore });
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function createAuthenticatedClient(url, anonKey, accessToken) {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function safeText(value, max) {
  return typeof value === "string" && value.trim().length <= max;
}

function validFields(fields) {
  return fields &&
    ["presentation", "webinar_outline", "course", "guide", "worksheet"].includes(fields.resourceType) &&
    ["skeleton", "draft", "ready"].includes(fields.fillLevel) &&
    safeText(fields.title, 200) && fields.title.trim() &&
    safeText(fields.goal, 1200) && safeText(fields.audience, 300) && fields.audience.trim() &&
    ["educator", "therapist", "coach", "lifestyle coach", "workplace trainer", "peer facilitator"].includes(fields.deliverer) &&
    ["members of the public", "clients or sufferers", "peer group", "therapists or practitioners", "companies or workplace teams", "mixed audience"].includes(fields.intendedFor) &&
    ["one-to-one", "group session", "workshop", "course", "cpd training", "workplace session", "community session"].includes(fields.deliveryContext) &&
    safeText(fields.tone, 200) && fields.tone.trim() &&
    safeText(fields.duration, 100) && fields.duration.trim() &&
    safeText(fields.notes, 5000);
}

export function createPOSTHandler({ env = process.env, createClientForToken = createAuthenticatedClient, sendEmail = sendInterventionProposalEmail } = {}) {
  return async function POST(request) {
  if (env.VERCEL_ENV !== "production") return json({ error: "This action is unavailable in Preview." }, 404);

  const origin = request.headers.get("origin");
  let expectedOrigin = "";
  try { expectedOrigin = new URL(request.url).origin; } catch {}
  if (!origin || origin !== expectedOrigin) return json({ error: "Request origin is not allowed." }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) {
    return json({ error: "JSON request body required." }, 415);
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 20000) return json({ error: "Request is too large." }, 413);

  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 20000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const accessToken = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!accessToken) return json({ error: "Sign in as a workplace administrator." }, 401);
  const organisationId = String(body?.organisationId || "").trim();
  const requestId = String(body?.requestId || "").trim();
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(organisationId) || !uuidPattern.test(requestId)) return json({ error: "Invalid request." }, 400);

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return json({ error: "Request service is not configured." }, 503);

  try {
    const supabase = await createClientForToken(url, anonKey, accessToken);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    const user = authData?.user;
    if (authError || !user?.id) return json({ error: "Sign in as a workplace administrator." }, 401);

    const { data: memberships, error: membershipError } = await supabase
      .from("organisation_members")
      .select("organisation_id, role")
      .eq("user_id", user.id)
      .eq("organisation_id", organisationId)
      .in("role", ["hr_admin", "organisation_admin"])
      .limit(1);
    if (membershipError || !memberships?.length) return json({ error: "Workplace administrator access is required." }, 403);

    const { data: organisation, error: organisationError } = await supabase
      .from("organisations")
      .select("id, name")
      .eq("id", organisationId)
      .maybeSingle();
    if (organisationError || !organisation?.id || !safeText(organisation.name, 200)) {
      return json({ error: "The active organisation could not be verified." }, 403);
    }

    const input = body?.input;
    if (!input || !["root_recommended", "employer_requested"].includes(input.requestType) ||
        !validFields(input.fields) || !safeText(input.contact?.name, 160) || !input.contact.name.trim() ||
        !safeText(input.contact?.email, 254) || !emailPattern.test(input.contact.email.trim()) ||
        !safeText(input.contact?.phone || "", 80) || !safeText(input.request?.subject, 200) || !input.request.subject.trim() ||
        !safeText(input.request?.delivery, 600) || !safeText(input.request?.requirements, 1800) ||
        !safeText(input.context?.recommendation || "", 1800) || !safeText(input.context?.employerConcern || "", 1200) ||
        !safeText(input.context?.intendedOutcomes || "", 1200)) {
      return json({ error: "Complete the proposal fields before sending." }, 400);
    }

    await sendEmail({ input: { ...input, organisation: organisation.name }, requestId, env });
    return json({ success: true }, 200);
  } catch (error) {
    const message = String(error?.message || "");
    const status = message.includes("Email service is not configured") ? 503 : 502;
    return json({ error: status === 503 ? "Email service is not configured." : "Email delivery could not be confirmed. Check enquiries before retrying." }, status);
  }
  };
}

export async function POST(request) {
  return createPOSTHandler()(request);
}
