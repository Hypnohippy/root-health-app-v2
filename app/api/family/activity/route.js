import { createFamilyHubActivityResponse } from "../../../../lib/familyHubActivity.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  return createFamilyHubActivityResponse(request);
}
