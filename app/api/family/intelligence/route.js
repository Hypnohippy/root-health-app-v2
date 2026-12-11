import { createFamilyHubIntelligenceResponse } from "../../../../lib/familyHubIntelligence.server.js";

export const runtime = "nodejs";

export async function GET(request) {
  return createFamilyHubIntelligenceResponse(request);
}
