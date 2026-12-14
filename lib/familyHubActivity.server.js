import { authorizeFamilyHubPilot, familyHubActivityCaptureEnabled } from "./familyHubSession.server.js";
import { ProfessionalDemoAccessError, professionalDemoErrorResponse } from "./professionalIntroducerDemoAuth.server.js";

const ACTIVITY_TABLE = "professional_introducer_hub_activity_events";
const TOPIC_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const FORMATS = new Set(["self_guided", "group_session", "webinar"]);
const CATEGORIES = new Set(["client_conversation", "workplace_wellbeing", "presenting", "other"]);
const OWN_FIELDS = new Set(["event_type", "topic_id", "format_id", "request_category", "request_text", "confirmed"]);

export function normalizeFamilyHubActivity(input, now = new Date()) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !OWN_FIELDS.has(key))) {
    throw new ProfessionalDemoAccessError("Choose one of the available Hub activity options.", 400);
  }
  const eventType = input.event_type;
  if (!["session_started", "topic_explored", "guidance_requested", "support_requested", "learning_interest", "paid_webinar_interest"].includes(eventType)) {
    throw new ProfessionalDemoAccessError("This Hub activity is not supported.", 400);
  }
  const row = { event_type: eventType, topic_id: null, format_id: null, request_category: null, request_text: null, dedupe_key: null };
  const topicId = input.topic_id == null ? null : String(input.topic_id).trim();
  const formatId = input.format_id == null ? null : String(input.format_id).trim();
  const category = input.request_category == null ? null : String(input.request_category).trim();
  const requestText = input.request_text == null ? null : String(input.request_text).trim();

  if (eventType === "session_started") {
    if (Object.keys(input).some((key) => key !== "event_type")) throw new ProfessionalDemoAccessError("A session record contains no additional detail.", 400);
    const day = now.toISOString().slice(0, 10);
    row.dedupe_key = `session:${day}`;
    return row;
  }
  if (input.confirmed !== true) throw new ProfessionalDemoAccessError("Confirm that you want to share this activity with Root.", 400);
  if (["topic_explored", "guidance_requested", "learning_interest", "paid_webinar_interest"].includes(eventType)) {
    if (!topicId || !TOPIC_ID.test(topicId)) throw new ProfessionalDemoAccessError("Choose a valid professional topic.", 400);
    row.topic_id = topicId;
  }
  if (eventType === "topic_explored" && (formatId || category || requestText)) throw new ProfessionalDemoAccessError("Only the topic and date are recorded when you explore a topic.", 400);
  if (eventType === "guidance_requested" && (formatId || category || requestText)) throw new ProfessionalDemoAccessError("A guidance request records only the selected topic and date.", 400);
  if (eventType === "learning_interest") {
    if (!formatId || !FORMATS.has(formatId) || category || requestText) throw new ProfessionalDemoAccessError("Choose a supported learning format.", 400);
    row.format_id = formatId;
  }
  if (eventType === "paid_webinar_interest") {
    if (formatId !== "paid_webinar" || category || requestText) throw new ProfessionalDemoAccessError("Paid webinar interest must be explicitly selected.", 400);
    row.format_id = formatId;
  }
  if (eventType === "support_requested") {
    if (!category || !CATEGORIES.has(category) || !requestText || requestText.length < 4 || requestText.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(requestText)) {
      throw new ProfessionalDemoAccessError("Choose a support topic and enter a short request of up to 500 characters.", 400);
    }
    row.request_category = category;
    row.request_text = requestText;
  }
  return row;
}

async function defaultInsert(admin, row) {
  if (!admin?.from) throw new Error("Authorised activity storage is unavailable.");
  return admin.from(ACTIVITY_TABLE).insert(row);
}

export async function createFamilyHubActivityResponse(request, {
  env = process.env,
  enabled = familyHubActivityCaptureEnabled(env),
  authorize = authorizeFamilyHubPilot,
  insertEvent = defaultInsert,
  now = () => new Date(),
} = {}) {
  const headers = { "Cache-Control": "no-store", Vary: "Authorization" };
  if (!enabled) return Response.json({ error: "Hub activity capture is not enabled." }, { status: 404, headers });
  try {
    const session = await authorize(request, { env });
    const expiry = Date.parse(session?.grant?.expiresAt || "");
    if (!session?.userId || !session?.grant?.id || !session?.grant?.demoOrganisationId || !Number.isFinite(expiry) || expiry <= now().getTime()) {
      throw new ProfessionalDemoAccessError("Your active demonstration access could not be verified.", 403);
    }
    const raw = await request.text();
    if (raw.length > 1500) return Response.json({ error: "This activity request is too large." }, { status: 413, headers });
    let input;
    try { input = JSON.parse(raw); } catch { return Response.json({ error: "Choose a valid activity option." }, { status: 400, headers }); }
    const event = normalizeFamilyHubActivity(input, now());
    const result = await insertEvent(session.admin, {
      ...event,
      user_id: session.userId,
      access_grant_id: session.grant.id,
    });
    if (result?.error?.code === "23505" && event.event_type === "session_started") {
      return Response.json({ recorded: true, deduplicated: true }, { headers });
    }
    if (result?.error) throw new Error("Activity could not be saved.");
    return Response.json({ recorded: true }, { headers });
  } catch (error) {
    return professionalDemoErrorResponse(error);
  }
}
