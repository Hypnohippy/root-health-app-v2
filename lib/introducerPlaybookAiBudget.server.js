import { authorizeRealtimeSession, realtimeProviderApiKey } from "./realtimeSessionGuard.server.js";
import { isIntroducerDeployment } from "./introducerRestrictedActions.server.js";

export async function beginIntroducerPlaybookAi({ request, kind } = {}) {
  if (!isIntroducerDeployment(process.env)) return null;
  const access = await authorizeRealtimeSession({ request });
  if (access.mode !== "introducer" || !access.admin || !access.user?.id || !access.grant?.id) {
    throw new Error("Introducer AI access is not available.");
  }
  const { data, error } = await access.admin.rpc("reserve_professional_introducer_ai_operation", {
    p_user_id: access.user.id,
    p_grant_id: access.grant.id,
    p_kind: kind,
  });
  const result = Array.isArray(data) ? data[0] : data;
  if (error || !result) throw new Error("Shared demonstration AI budget is unavailable.");
  if (result.allowed !== true || !result.reservation_id) {
    throw new Error(result.denial_reason === "project_estimated_budget"
      ? "The shared £10 monthly demonstration AI allowance has been reached."
      : "This demonstration AI request cannot be authorised.");
  }
  const apiKey = realtimeProviderApiKey("introducer");
  if (!apiKey) throw new Error("The demonstration AI provider is not configured.");
  return {
    apiKey,
    admin: access.admin,
    userId: access.user.id,
    reservationId: result.reservation_id,
  };
}

export async function finishIntroducerPlaybookAi(context, succeeded) {
  if (!context?.admin || !context.reservationId) return;
  const { error } = await context.admin.rpc("finish_professional_introducer_ai_operation", {
    p_reservation_id: context.reservationId,
    p_user_id: context.userId,
    p_status: succeeded ? "completed" : "failed",
  });
  if (error) console.error("INTRODUCER_PLAYBOOK_AI_COMPLETION_UNCONFIRMED");
}
