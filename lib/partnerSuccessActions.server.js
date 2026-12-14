import { randomUUID } from "node:crypto";
import { rootAgreementAccess, queryResult } from "./introducerGoogleAgreementServer.js";
import { partnerSuccessLiveReportingEnabled, verifiedPartnerDemoMapping } from "./partnerSuccessLive.server.js";
import { fetchIntroducerPartnerSuccessSummary } from "./introducerActivationHandoff.server.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(["follow_up", "guidance_provided", "supportive_conversation", "training_discussion", "conversation_arranged", "support_completed", "no_action_required"]);
const TERMINAL = new Set(["support_completed", "no_action_required", "partner_request_resolved"]);
const TABLE = "partner_success_relationship_action_events";
const noStore = { "Cache-Control": "no-store", Vary: "Authorization" };

function json(body, status = 200) { return Response.json(body, { status, headers: noStore }); }

export function partnerSuccessActionsEnabled(env = process.env) {
  return env.ROOT_PARTNER_SUCCESS_ACTIONS_ENABLED === "true" && partnerSuccessLiveReportingEnabled(env);
}

export function normalizeRelationshipAction(input) {
  const allowed = new Set(["introducerId", "eventType", "actionId", "sourceActivityId", "summary", "owner", "dueAt"]);
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !allowed.has(key))) {
    throw new TypeError("Choose a supported relationship action.");
  }
  const introducerId = String(input.introducerId || "");
  const eventType = String(input.eventType || "");
  const actionId = input.actionId == null || input.actionId === "" ? null : String(input.actionId);
  const sourceActivityId = input.sourceActivityId == null || input.sourceActivityId === "" ? null : String(input.sourceActivityId);
  const summary = String(input.summary || "").trim();
  const owner = String(input.owner || "").trim();
  const dueAt = input.dueAt == null || input.dueAt === "" ? null : String(input.dueAt);
  if (!UUID.test(introducerId) || (!ACTIONS.has(eventType) && eventType !== "partner_request_resolved") ||
      (actionId && !UUID.test(actionId)) || (sourceActivityId && !UUID.test(sourceActivityId)) ||
      summary.length < 4 || summary.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(summary) ||
      !owner || owner.length > 80 || /[\u0000-\u001f]/.test(owner)) {
    throw new TypeError("Enter a short, appropriate note and action owner.");
  }
  if (eventType === "partner_request_resolved") {
    if (!sourceActivityId || actionId || dueAt) throw new TypeError("Select a verified support request to resolve.");
  } else {
    if (sourceActivityId) throw new TypeError("This action cannot be linked to a support request.");
    if (dueAt && (!Number.isFinite(Date.parse(dueAt)) || new Date(dueAt).toISOString() !== dueAt)) throw new TypeError("Choose a valid follow-up date.");
    if (eventType === "follow_up" && !dueAt) throw new TypeError("A follow-up needs a due date.");
  }
  return { introducerId, eventType, actionId, sourceActivityId, summary, owner, dueAt };
}

async function verifiedIdentity(access, introducerId, now) {
  const introducer = await queryResult(access.db.from("organisation_introducers").select("id").eq("id", introducerId).maybeSingle());
  if (!introducer) return null;
  const onboarding = await queryResult(access.db.from("organisation_introducer_onboarding")
    .select("introducer_id,state,acceptance_id,accepted_at,preview_user_id,preview_grant_id,preview_grant_expires_at")
    .eq("introducer_id", introducerId).maybeSingle());
  return verifiedPartnerDemoMapping(introducerId, onboarding, now);
}

export async function createPartnerSuccessActionsResponse(request, {
  env = process.env,
  adminAccess = rootAgreementAccess,
  now = () => new Date(),
  demoSummary = fetchIntroducerPartnerSuccessSummary,
} = {}) {
  if (!partnerSuccessActionsEnabled(env)) return json({ error: "Partner Success relationship actions are not enabled on this deployment." }, 404);
  let access;
  try { access = await adminAccess(request); }
  catch { return json({ error: "Verified Root Global Administrator required." }, 403); }

  const url = new URL(request.url);
  if (request.method === "GET") {
    const introducerId = url.searchParams.get("introducerId");
    if (!UUID.test(introducerId || "")) return json({ error: "Select one valid introducer record." }, 400);
    try {
      const identity = await verifiedIdentity(access, introducerId, now());
      if (!identity) return json({ error: "No verified active demonstration identity is mapped to this introducer." }, 409);
      await demoSummary({ ...identity, request, env });
      const rows = await queryResult(access.db.from(TABLE).select("id,action_id,introducer_id,event_type,source_demo_activity_id,summary,owner,due_at,actor_id,created_at")
        .eq("introducer_id", introducerId).order("created_at", { ascending: false }).limit(500));
      return json({ source: "live_authorised_partner", synthetic: false, events: Array.isArray(rows) ? rows : [] });
    } catch { return json({ error: "Relationship actions are unavailable." }, 503); }
  }

  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 2500) return json({ error: "Action is too large." }, 413);
    input = normalizeRelationshipAction(JSON.parse(raw));
  } catch (error) {
    return json({ error: error instanceof SyntaxError ? "Choose a valid action." : error.message || "Choose a supported action." }, 400);
  }

  try {
    const identity = await verifiedIdentity(access, input.introducerId, now());
    if (!identity) return json({ error: "No verified active demonstration identity is mapped to this introducer." }, 409);
    let currentDemoSummary = null;
    if (input.eventType === "partner_request_resolved") {
      currentDemoSummary = await demoSummary({ ...identity, request, env });
    } else {
      await demoSummary({ ...identity, request, env });
    }
    let actionId = input.actionId || randomUUID();

    if (input.eventType === "partner_request_resolved") {
      const source = currentDemoSummary?.events?.find((event) => event.id === input.sourceActivityId && ["support_requested", "guidance_requested"].includes(event.type));
      if (!source) return json({ error: "That request is not part of this verified introducer record." }, 409);
    } else if (input.actionId) {
      const previous = await queryResult(access.db.from(TABLE).select("event_type,created_at").eq("introducer_id", input.introducerId)
        .eq("action_id", input.actionId).order("created_at", { ascending: false }).limit(1));
      const latest = Array.isArray(previous) ? previous[0] : null;
      if (!latest || TERMINAL.has(latest.event_type)) return json({ error: "This action is unavailable or already completed." }, 409);
    }

    const row = {
      action_id: actionId,
      introducer_id: input.introducerId,
      event_type: input.eventType,
      source_demo_activity_id: input.sourceActivityId,
      summary: input.summary,
      owner: input.owner,
      due_at: input.dueAt,
      actor_id: access.user.id,
    };
    const saved = await queryResult(access.db.from(TABLE).insert(row).select("id,action_id,introducer_id,event_type,source_demo_activity_id,summary,owner,due_at,actor_id,created_at").single());
    return json({ saved: true, event: saved });
  } catch (error) {
    if (error?.code === "23505") return json({ error: "This support request has already been resolved." }, 409);
    return json({ error: "The relationship action could not be safely saved." }, 503);
  }
}
