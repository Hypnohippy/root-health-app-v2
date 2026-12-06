import { randomUUID } from "node:crypto";
import {
  commercialOnboardingBridgeReady,
  introducerInternalTargetOrigin,
  parseExactHttpsOrigins,
  ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
  ROOT_COMMERCIAL_SUPABASE_REF,
  signIntroducerAiBudgetAssertion,
} from "./professionalIntroducerOnboarding.server.js";

const ROOT_AI_BUDGET_PREVIEW_BRANCH = "codex/global-admin-introducer-ai-budget";

function isolatedBudgetPreviewReady(env) {
  if (env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED !== "true" ||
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
  // Keep the existing Root commercial production gate unchanged. A separate,
  // branch-scoped gate enables only the protected review Preview for this UI.
  return commercialOnboardingBridgeReady(env) || isolatedBudgetPreviewReady(env);
}

export class IntroducerAiBudgetBridgeError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = "IntroducerAiBudgetBridgeError";
    this.status = status;
  }
}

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
  }, env.ROOT_INTRODUCER_ONBOARDING_SHARED_SECRET, now.getTime());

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
    throw new IntroducerAiBudgetBridgeError(
      status === 403 ? "The Introducer budget request was not authorised." :
        status === 401 ? "The signed Introducer budget request expired or was invalid." :
          "The isolated Introducer budget service did not confirm the request.",
      status,
    );
  }
  return action === "snapshot" ? result.report : result.adjustment;
}
