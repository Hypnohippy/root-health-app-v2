import { createFamilyHubSessionResponse } from "../../../../lib/familyHubSession.server.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request) { return createFamilyHubSessionResponse(request); }
