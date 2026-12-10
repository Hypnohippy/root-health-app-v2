import { authorizeProfessionalIntroducer, professionalDemoErrorResponse, professionalDemoEnabled } from "./professionalIntroducerDemoAuth.server.js";

export function familyHubEnabled(env = process.env) {
  return env.ROOT_HEALTH_FAMILY_HUB_ENABLED === "true" && professionalDemoEnabled(env);
}

/** Return only the signed-in member's own verified access summary. */
export async function createFamilyHubSessionResponse(request, {
  authorize = authorizeProfessionalIntroducer,
  enabled = familyHubEnabled(),
} = {}) {
  if (!enabled) return Response.json({ error: "Root Health Family is not enabled here." }, {
    status: 404, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
  });
  try {
    const session = await authorize({ request, enabled: true });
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
