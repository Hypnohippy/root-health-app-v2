import { authorizeRealtimeSession, realtimeProviderApiKey } from "./realtimeSessionGuard.server.js";
import { authorizeProfessionalIntroducer } from "./professionalIntroducerDemoAuth.server.js";
import { ensureCurrentIntroducerFxRate, IntroducerFxRateError } from "./introducerFxRate.server.js";
import { isIntroducerDeployment } from "./introducerRestrictedActions.server.js";

const AI_ERRORS = Object.freeze({
  monthly_budget_exhausted: {
    status: 429,
    message: "The shared monthly demonstration AI allowance has been reached. It resets at the start of next UK calendar month.",
  },
  fx_rate_unavailable: {
    status: 503,
    message: "The demonstration's monthly currency-rate check is temporarily unavailable. The allowance has not been increased; please try again later.",
  },
  daily_ai_limit: {
    status: 429,
    message: "Your demonstration AI request limit has been reached for now. Please try again later.",
  },
  grant_inactive: {
    status: 403,
    message: "Your Introducer demonstration access has expired or been revoked.",
  },
  voice_policy_disabled: {
    status: 503,
    message: "Demonstration AI is temporarily unavailable under the current access policy.",
  },
  provider_unavailable: {
    status: 503,
    message: "Demonstration AI is temporarily unavailable. Please try again later.",
  },
});

export class IntroducerAiBudgetError extends Error {
  constructor(code = "provider_unavailable") {
    const details = AI_ERRORS[code] || AI_ERRORS.provider_unavailable;
    super(details.message);
    this.name = "IntroducerAiBudgetError";
    this.code = AI_ERRORS[code] ? code : "provider_unavailable";
    this.status = details.status;
    this.publicMessage = details.message;
  }
}

function reservationDenialCode(reason) {
  if (reason === "project_estimated_budget") return "monthly_budget_exhausted";
  if (reason === "monthly_fx_rate_unconfigured") return "fx_rate_unavailable";
  if (reason === "daily_ai_limit") return "daily_ai_limit";
  if (reason === "grant_inactive") return "grant_inactive";
  if (reason === "voice_policy_disabled") return "voice_policy_disabled";
  return "provider_unavailable";
}

async function reserveIntroducerAiOperation({ access, kind, apiKey } = {}) {
  if (!access?.admin || !access.user?.id || !access.grant?.id || !apiKey) {
    throw new IntroducerAiBudgetError("provider_unavailable");
  }
  try {
    await ensureCurrentIntroducerFxRate({ admin: access.admin });
  } catch (error) {
    if (error instanceof IntroducerFxRateError) throw new IntroducerAiBudgetError("fx_rate_unavailable");
    throw new IntroducerAiBudgetError("provider_unavailable");
  }
  const { data, error } = await access.admin.rpc("reserve_professional_introducer_ai_operation", {
    p_user_id: access.user.id,
    p_grant_id: access.grant.id,
    p_kind: kind,
  });
  const result = Array.isArray(data) ? data[0] : data;
  if (error || !result) throw new IntroducerAiBudgetError("provider_unavailable");
  if (result.allowed !== true || !result.reservation_id) {
    throw new IntroducerAiBudgetError(reservationDenialCode(result.denial_reason));
  }
  return {
    apiKey,
    admin: access.admin,
    userId: access.user.id,
    reservationId: result.reservation_id,
  };
}

export async function beginIntroducerPlaybookAi({ request, kind } = {}) {
  if (!isIntroducerDeployment(process.env)) return null;
  const access = await authorizeRealtimeSession({ request });
  if (access.mode !== "introducer" || !access.admin || !access.user?.id || !access.grant?.id) {
    throw new IntroducerAiBudgetError("grant_inactive");
  }
  const apiKey = realtimeProviderApiKey("introducer");
  if (!apiKey) throw new IntroducerAiBudgetError("provider_unavailable");
  return reserveIntroducerAiOperation({ access, kind, apiKey });
}

/** Written Root Coach uses the same cap but only requires the normal active
 * Introducer grant; it must not depend on the separate Voice entitlement. */
export async function beginIntroducerRootCoachAi({ request, access: preauthorizedAccess } = {}) {
  if (!isIntroducerDeployment(process.env)) return null;
  const access = preauthorizedAccess || await authorizeProfessionalIntroducer({ request });
  const apiKey = realtimeProviderApiKey("introducer");
  if (!apiKey) throw new IntroducerAiBudgetError("provider_unavailable");
  return reserveIntroducerAiOperation({ access, kind: "root_coach", apiKey });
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
