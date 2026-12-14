import { authorizeProfessionalIntroducer, ProfessionalDemoAccessError, professionalDemoErrorResponse, professionalDemoEnabled } from "./professionalIntroducerDemoAuth.server.js";

export function familyHubEnabled(env = process.env) {
  return env.ROOT_HEALTH_FAMILY_HUB_ENABLED === "true" && professionalDemoEnabled(env);
}

export function familyHubActivityCaptureEnabled(env = process.env) {
  return env.ROOT_HEALTH_FAMILY_ACTIVITY_CAPTURE_ENABLED === "true";
}

const AUTH_USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server-only, fail-closed pilot membership. Never mirror this list to the browser. */
export function familyHubPilotUserIds(env = process.env) {
  return new Set(String(env.ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => AUTH_USER_ID.test(value)));
}

/** Shared server gate for Hub-only APIs. It preserves the active demo grant check. */
export async function authorizeFamilyHubPilot(request, {
  authorize = authorizeProfessionalIntroducer,
  env = process.env,
  enabled = familyHubEnabled(env),
} = {}) {
  if (!enabled) throw new ProfessionalDemoAccessError("Root Health Family is not enabled here.", 404);
  const session = await authorize({ request, enabled: true });
  const userId = String(session?.userId || session?.user?.id || "").trim().toLowerCase();
  if (!AUTH_USER_ID.test(userId) || !familyHubPilotUserIds(env).has(userId)) {
    throw new ProfessionalDemoAccessError("This demonstration is unavailable.", 404);
  }
  const verifiedEmail = String(session?.email || session?.user?.email || "").trim();
  const displayName = String(session?.grant?.consultantLabel || "").trim().slice(0, 80) || verifiedEmail;
  const expiresAt = session?.grant?.expiresAt || null;
  if (!verifiedEmail || !displayName || !expiresAt || !session?.grant?.id || !session?.grant?.demoOrganisationId) {
    throw new ProfessionalDemoAccessError("Your Root Health Family access could not be verified.", 403);
  }
  return { ...session, userId, verifiedEmail, displayName, expiresAt };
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
    const session = await authorizeFamilyHubPilot(request, { authorize, env, enabled });
    return Response.json({
      member: { displayName: session.displayName, verifiedEmail: session.verifiedEmail, status: "Professional access", statusLabel: "Professional demonstration access verified", expiresAt: session.expiresAt },
      permissions: {
        fictionalDemo: true,
        liveEmployerPortfolio: false,
        rootAdministration: false,
        otherConsultantRecords: false,
        learningFeedbackCapture: false,
        hubActivityCapture: familyHubActivityCaptureEnabled(env),
      },
    }, { headers: { "Cache-Control": "no-store", Vary: "Authorization" } });
  } catch (error) {
    return professionalDemoErrorResponse(error);
  }
}
