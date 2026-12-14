import { createPartnerSuccessActionsResponse } from "../../../../../../lib/partnerSuccessActions.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  return createPartnerSuccessActionsResponse(request);
}

export async function POST(request) {
  return createPartnerSuccessActionsResponse(request);
}
