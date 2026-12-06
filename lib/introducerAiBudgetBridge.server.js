import { randomUUID } from "node:crypto";
import {
  commercialOnboardingBridgeReady,
  introducerInternalTargetOrigin,
  signIntroducerAiBudgetAssertion,
} from "./professionalIntroducerOnboarding.server.js";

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
  if (!commercialOnboardingBridgeReady(env)) {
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
