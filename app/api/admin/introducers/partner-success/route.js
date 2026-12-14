import { createPartnerSuccessLiveResponse } from "../../../../../lib/partnerSuccessLive.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  return createPartnerSuccessLiveResponse(request);
}
