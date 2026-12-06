import { randomUUID } from "node:crypto";
import {
  introducerInternalTargetOrigin,
  parseExactHttpsOrigins,
  ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
  ROOT_COMMERCIAL_SUPABASE_REF,
  signIntroducerAiBudgetAssertion,
} from "./professionalIntroducerOnboarding.server.js";

const ROOT_AI_BUDGET_PREVIEW_BRANCH = "codex/global-admin-introducer-ai-budget";

function isolatedBudgetPreviewReady(env) {
  const bridgeSecret = String(env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET || "");
  if (env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED !== "true" ||
      bridgeSecret.length < 32 ||
      env.VERCEL_ENV !== "preview" ||
      env.VERCEL_PROJECT_ID !== ROOT_COMMERCIAL_VERCEL_PROJECT_ID ||
      env.VERCEL_GIT_COMMIT_REF !== ROOT_AI_BUDGET_PREVIEW_BRANCH ||
      env.ROOT_DEPLOYMENT_MODE === "introducer" ||
      env.ROOT_INTRODUCER_HANDOFF_MODE !== "preview" ||
      env.ROOT_PRODUCTION_SUPABASE_PROJECT_REF !== ROOT_COMMERCIAL_SUPABASE_REF) return false;
  try {
    const database = new URL(String(env.NEXT_PUBLIC_SUPABASE_URL || ""));
    if (database.protocol !== "https:" || database.hostname !== `${ROOT_COMMERCIAL_SUPABASE_REF}.supabase.co` ||
        database.username || database.password || database.port || database.pathname !== "/" ||
        database.search || database.hash || String(env.NEXT_PUBLIC_SUPABASE_URL) !== database.origin) return false;
    const target = introducerInternalTargetOrigin(env);
    const allowed = parseExactHttpsOrigins(env.ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS);
    return allowed.size === 1 && allowed.has(target);
  } catch {
    return false;
  }
}

export function introducerAiBudgetBridgeReady(env = process.env) {
  // Budget administration remains Preview-only until a separate Production
  // bridge has its own enablement, signing key, identities and trusted source.
  // Commercial onboarding settings must never authorize budget access.
  return isolatedBudgetPreviewReady(env);
}

export class IntroducerAiBudgetBridgeError extends Error {
  constructor(message, status = 503, code = "introducer_budget_bridge_unavailable") {
    super(message);
    this.name = "IntroducerAiBudgetBridgeError";
    this.status = status;
    this.code = code;
  }
}

const SAFE_DOWNSTREAM_ERRORS = Object.freeze({
  deployment_not_approved: "The Introducer budget bridge is not enabled for this deployment.",
  trusted_identity_missing: "The Introducer Preview did not receive the trusted Root Preview identity.",
  assertion_payload_too_large: "The signed Root budget request exceeded the accepted size.",
  assertion_payload_invalid: "The signed Root budget request could not be parsed.",
  assertion_transport_mismatch: "The signed Root assertion did not match its authorization header.",
  assertion_signature_or_claims_invalid: "The Introducer Preview rejected the Root assertion signature or claims.",
  assertion_action_mismatch: "The signed Root action did not match the requested operation.",
  budget_month_mismatch: "The Root and Introducer budget months do not match.",
});

export function londonBudgetMonth(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(value);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  if (!year || !month) throw new IntroducerAiBudgetBridgeError("The current UK budget month is unavailable.");
  return `${year}-${month}-01`;
}

export function introducerAiBudgetBridgeUrl(env = process.env) {
  if (!introducerAiBudgetBridgeReady(env)) {
    throw new IntroducerAiBudgetBridgeError("The protected Introducer administration bridge is not enabled.");
  }
  let origin;
  try {
    origin = introducerInternalTargetOrigin(env);
  } catch {
    throw new IntroducerAiBudgetBridgeError("The dedicated Introducer Preview target is not configured.");
  }
  return `${origin}/api/internal/introducer-ai-budget`;
}

export async function callIntroducerAiBudgetBridge({
  action,
  actor,
  request,
  requestId = randomUUID(),
  incrementGbp,
  reason,
  now = new Date(),
  env = process.env,
  fetcher = fetch,
} = {}) {
  if (!["snapshot", "increase"].includes(action) || !actor?.id || !actor?.email) {
    throw new IntroducerAiBudgetBridgeError("A verified Root administrator is required.", 401);
  }
  const oidc = request?.headers?.get("x-vercel-oidc-token");
  if (!oidc) throw new IntroducerAiBudgetBridgeError("Protected Preview OIDC is unavailable.");

  const signed = signIntroducerAiBudgetAssertion({
    audience: "introducer-ai-budget.v1",
    action,
    requestId,
    actorId: actor.id,
    actorEmail: String(actor.email).trim().toLowerCase(),
    budgetMonth: londonBudgetMonth(now),
    ...(action === "increase" ? { incrementGbp, reason: String(reason || "").trim() } : {}),
  }, env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET, now.getTime());

  let response;
  try {
    response = await fetcher(introducerAiBudgetBridgeUrl(env), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${signed}`,
        "x-vercel-trusted-oidc-idp-token": oidc,
      },
      body: JSON.stringify({ action, assertion: signed }),
    });
  } catch {
    throw new IntroducerAiBudgetBridgeError("The isolated Introducer budget service could not be reached.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.ok !== true) {
    const status = response.status === 401 || response.status === 403 ? response.status : 503;
    const downstreamCode = typeof result?.code === "string" && Object.hasOwn(SAFE_DOWNSTREAM_ERRORS, result.code)
      ? result.code
      : null;
    const code = downstreamCode || (status === 401 || status === 403 ? "protected_preview_rejected_request" : "introducer_budget_bridge_unavailable");
    throw new IntroducerAiBudgetBridgeError(
      downstreamCode ? SAFE_DOWNSTREAM_ERRORS[downstreamCode] :
        status === 403 ? "The Introducer budget request was not authorised." :
        status === 401 ? "The protected Introducer Preview rejected the request before returning a budget-specific reason." :
          "The isolated Introducer budget service did not confirm the request.",
      status,
      code,
    );
  }
  return action === "snapshot" ? result.report : result.adjustment;
}

