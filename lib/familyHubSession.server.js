import { authorizeProfessionalIntroducer, ProfessionalDemoAccessError, professionalDemoErrorResponse, professionalDemoEnabled } from "./professionalIntroducerDemoAuth.server.js";

export function familyHubEnabled(env = process.env) {
  return env.ROOT_HEALTH_FAMILY_HUB_ENABLED === "true" && professionalDemoEnabled(env);
}

const AUTH_USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server-only, fail-closed pilot membership. Never mirror this list to the browser. */
export function familyHubPilotUserIds(env = process.env) {
  return new Set(String(env.ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => AUTH_USER_ID.test(value)));
}

/** Return only the signed-in member's own verified access summary. */
export async function createFamilyHubSessionResponse(request, {
  authorize = authorizeProfessionalIntroducer,
  env = process.env,
  enabled = familyHubEnabled(env),
} = {}) {
  if (!enabled) return Response.json({ error: "Root Health Family is not enabled here." }, {
    status: 404, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
  });
  try {
    const session = await authorize({ request, enabled: true });
    const userId = String(session?.userId || session?.user?.id || "").trim().toLowerCase();
    if (!AUTH_USER_ID.test(userId) || !familyHubPilotUserIds(env).has(userId)) {
      throw new ProfessionalDemoAccessError("This demonstration is unavailable.", 404);
    }
    const verifiedEmail = String(session?.email || session?.user?.email || "").trim();
    const displayName = String(session?.grant?.consultantLabel || "").trim().slice(0, 80) || verifiedEmail;
    const expiresAt = session?.grant?.expiresAt || null;
    if (!verifiedEmail || !displayName || !expiresAt) return Response.json({ error: "Your Root Health Family access could not be verified." }, {
      status: 403, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
    });
    return Response.json({
      member: { displayName, verifiedEmail, status: "Professional access", statusLabel: "Professional demonstration access verified", expiresAt },
      permissions: { fictionalDemo: true, liveEmployerPortfolio: false, rootAdministration: false, otherConsultantRecords: false, learningFeedbackCapture: false },
    }, { headers: { "Cache-Control": "no-store", Vary: "Authorization" } });
  } catch (error) {
    return professionalDemoErrorResponse(error);
  }
}
