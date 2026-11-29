import { createRootAdminClient, requireRootAdmin } from "../../../../lib/rootAdminAuth.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request) {
  if (!isIntroducerDeployment(process.env)) {
    return Response.json({ error: "Preview-only control." }, { status: 404, headers });
  }
  const access = await requireRootAdmin(request);
  if (!access.authorised) {
    return Response.json({ error: access.error }, { status: access.status, headers });
  }
  let body;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 2048) throw new Error("Too large");
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid allocation request." }, { status: 400, headers });
  }
  if (!body || Array.isArray(body) || typeof body !== "object" ||
      !uuid.test(String(body.userId || "")) || !uuid.test(String(body.grantId || ""))) {
    return Response.json({ error: "Exact introducer and grant identifiers are required." }, { status: 400, headers });
  }
  const allowed = new Set(["userId", "grantId", "enabled", "sessionsPer24h", "maxSessionSeconds"]);
  if (Object.keys(body).some(key => !allowed.has(key))) {
    return Response.json({ error: "Unrecognised allocation setting." }, { status: 400, headers });
  }
  const hasEnabled = Object.hasOwn(body, "enabled");
  const hasSessions = Object.hasOwn(body, "sessionsPer24h");
  const hasDuration = Object.hasOwn(body, "maxSessionSeconds");
  if (!(hasEnabled || hasSessions || hasDuration) ||
      (hasEnabled && typeof body.enabled !== "boolean") ||
      (hasSessions && body.sessionsPer24h !== null &&
        (!Number.isInteger(body.sessionsPer24h) || body.sessionsPer24h < 0 || body.sessionsPer24h > 25)) ||
      (hasDuration && body.maxSessionSeconds !== null &&
        (!Number.isInteger(body.maxSessionSeconds) || body.maxSessionSeconds < 300 || body.maxSessionSeconds > 1800))) {
    return Response.json({ error: "Invalid per-introducer allocation." }, { status: 400, headers });
  }

  const admin = createRootAdminClient();
  const { data: policy, error: policyError } = await admin.from("professional_introducer_voice_policy")
    .select("enabled,server_termination_ready,monthly_budget_gbp,default_max_session_seconds,completion_grace_seconds")
    .eq("singleton", true).maybeSingle();
  if (policyError || !policy) return Response.json({ error: "Voice policy unavailable." }, { status: 503, headers });
  const planned = hasDuration ? body.maxSessionSeconds ?? Number(policy.default_max_session_seconds) : Number(policy.default_max_session_seconds);
  if (planned + 2 * Number(policy.completion_grace_seconds) > 3600) {
    return Response.json({ error: "Allocation exceeds the safe provider duration." }, { status: 400, headers });
  }
  // An authorisation grant is not equivalent to activating the global policy.
  // Keep the worker, provider and shared estimated-spend checks independently fail-closed.
  const { data, error } = await admin.rpc("update_professional_introducer_voice_allocation", {
    p_user_id: body.userId,
    p_grant_id: body.grantId,
    p_voice_coach_enabled: hasEnabled ? body.enabled : null,
    p_update_sessions_override: hasSessions,
    p_sessions_per_24h: hasSessions ? body.sessionsPer24h : null,
    p_update_duration_override: hasDuration,
    p_max_session_seconds: hasDuration ? body.maxSessionSeconds : null,
  });
  if (error || data !== true) return Response.json({ error: "Allocation could not be verified and saved." }, { status: 409, headers });
  return Response.json({ updated: true, globalVoiceEnabled: policy.enabled === true && policy.server_termination_ready === true }, { headers });
}
