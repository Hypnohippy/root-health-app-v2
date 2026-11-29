import { authorizeRealtimeSession, realtimeProviderApiKey, realtimeSessionAccessResponse, RealtimeSessionAccessError } from "../../../../../lib/realtimeSessionGuard.server.js";
import { isIntroducerDeployment } from "../../../../../lib/introducerRestrictedActions.server.js";
import { immediatelyHangupRealtimeCall } from "../../../../../lib/introducerRealtimeTermination.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store", Vary: "Authorization" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request) {
  if (!isIntroducerDeployment(process.env)) return Response.json({ error: "Preview-only route." }, { status: 404, headers: noStore });
  let access;
  try { access = await authorizeRealtimeSession({ request }); }
  catch (error) { return realtimeSessionAccessResponse(error); }
  if (access.mode !== "introducer") return realtimeSessionAccessResponse(new RealtimeSessionAccessError("Unavailable.", 403));

  let body;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 512) return Response.json({ error: "Request too large." }, { status: 413, headers: noStore });
    body = JSON.parse(raw);
  } catch { return Response.json({ error: "Invalid session request." }, { status: 400, headers: noStore }); }
  const reservationId = typeof body?.reservationId === "string" ? body.reservationId.trim() : "";
  if (!uuidPattern.test(reservationId)) return Response.json({ error: "Invalid session identifier." }, { status: 400, headers: noStore });

  const { data: row, error } = await access.admin.from("professional_introducer_voice_usage")
    .select("id,provider_call_id,termination_status")
    .eq("id", reservationId).eq("user_id", access.user.id).eq("grant_id", access.grant.id)
    .maybeSingle();
  if (error) return Response.json({ error: "Could not verify session ownership." }, { status: 503, headers: noStore });
  if (!row) return Response.json({ error: "Session not found." }, { status: 404, headers: noStore });
  if (row.termination_status === "terminated" || row.termination_status === "creation_failed") {
    return Response.json({ ended: true }, { headers: noStore });
  }
  if (!/^rtc_[A-Za-z0-9_-]{1,180}$/.test(row.provider_call_id || "")) {
    return Response.json({ error: "Session is not yet attached to a provider call." }, { status: 409, headers: noStore });
  }
  const apiKey = realtimeProviderApiKey("introducer");
  if (!apiKey) return Response.json({ error: "Voice termination is not configured." }, { status: 503, headers: noStore });
  const result = await immediatelyHangupRealtimeCall({
    admin: access.admin, reservationId, callId: row.provider_call_id, apiKey, attempts: 2,
  });
  if (!result.terminated) return Response.json({ error: "Server termination is pending; further sessions remain blocked until confirmed." }, { status: 503, headers: noStore });
  return Response.json({ ended: true }, { headers: noStore });
}
