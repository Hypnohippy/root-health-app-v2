import { createRootAdminClient } from "../../../../lib/rootAdminAuth.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";
import { verifyIntroducerAiBudgetAssertion } from "../../../../lib/professionalIntroducerOnboarding.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function monthKey(value) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit" }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}

function monthStart(value) {
  const [year, month] = monthKey(value).split("-").map(Number);
  return new Date(Date.UTC(year, month - 12, 1) - 2 * 86400000).toISOString();
}

function londonMonthStart(value) {
  return `${monthKey(value)}-01`;
}

function channel(kind) {
  if (kind === "root_coach") return "writtenCoach";
  if (["playbook_review", "playbook_transcription", "workplace_ask_root"].includes(kind)) return "playbook";
  return null;
}

function rowFor(users, userId) {
  if (!users.has(userId)) users.set(userId, { userId, label: `Introducer ${String(userId).slice(0, 8)}`, writtenCoachGbp: 0, voiceGbp: 0, playbookGbp: 0, reservedGbp: 0 });
  return users.get(userId);
}

async function signedAction(request) {
  if (!isIntroducerDeployment(process.env) ||
      process.env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_ENABLED !== "true" ||
      String(process.env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET || "").length < 32) {
    return { error: response({ ok: false, code: "deployment_not_approved", error: "Budget bridge is unavailable in this deployment." }, 404) };
  }
  // Vercel Trusted Sources validates the caller's OIDC token at the deployment
  // edge. The edge credential is not an application-level header contract;
  // this handler separately requires the signed Root assertion below.
  let raw = null;
  try {
    const body = await request.text();
    if (body.length > 8192) return { error: response({ ok: false, code: "assertion_payload_too_large", error: "The signed budget request is too large." }, 413) };
    raw = JSON.parse(body);
  } catch { return { error: response({ ok: false, code: "assertion_payload_invalid", error: "A valid signed budget request is required." }, 400) }; }
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!raw || raw.assertion !== bearer) return { error: response({ ok: false, code: "assertion_transport_mismatch", error: "A signed Root administrator assertion is required." }, 401) };
  const assertion = verifyIntroducerAiBudgetAssertion(bearer, process.env.ROOT_INTRODUCER_AI_BUDGET_BRIDGE_SECRET);
  if (!assertion) return { error: response({ ok: false, code: "assertion_signature_or_claims_invalid", error: "The signed Root budget assertion is invalid or expired." }, 401) };
  if (assertion.action !== raw.action) return { error: response({ ok: false, code: "assertion_action_mismatch", error: "The signed action does not match the request." }, 401) };
  if (assertion.budgetMonth !== londonMonthStart(new Date())) return { error: response({ ok: false, code: "budget_month_mismatch", error: "The signed budget month is not current." }, 401) };
  return { assertion };
}

function response(body, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

async function makeReport(admin) {
  const now = new Date();
  const month = londonMonthStart(now);
  const syncResult = await admin.rpc("sync_professional_introducer_ai_budget_period");
  const sync = Array.isArray(syncResult.data) ? syncResult.data[0] : syncResult.data;
  if (syncResult.error || !sync) throw new Error("period_unavailable");

  const start = monthStart(now);
  const [policyResult, voiceResult, aiResult, auditResult] = await Promise.all([
    admin.from("professional_introducer_voice_policy")
      .select("monthly_budget_gbp,monthly_budget_base_gbp,monthly_budget_period,alert_threshold_percent,updated_at")
      .eq("singleton", true).maybeSingle(),
    admin.from("professional_introducer_voice_usage")
      .select("user_id,grant_id,started_at,reserved_cost_gbp,actual_cost_gbp,termination_status,provider_call_id")
      .gte("started_at", start).order("started_at", { ascending: false }).limit(10000),
    admin.from("professional_introducer_ai_usage")
      .select("user_id,grant_id,kind,reserved_cost_gbp,status,created_at")
      .gte("created_at", start).order("created_at", { ascending: false }).limit(10000),
    admin.from("professional_introducer_ai_budget_adjustments")
      .select("id,request_id,budget_month,increment_gbp,previous_budget_gbp,new_budget_gbp,actor_user_id,actor_email,reason,created_at")
      .gte("budget_month", new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12, 1)).toISOString().slice(0, 10))
      .order("created_at", { ascending: false }).limit(100),
  ]);
  if (policyResult.error || voiceResult.error || aiResult.error || auditResult.error || !policyResult.data) throw new Error("report_unavailable");

  const currentMonth = month.slice(0, 7);
  const users = new Map();
  const breakdown = {
    writtenCoach: { reservedGbp: 0, requests: 0 },
    voice: { reservedGbp: 0, requests: 0 },
    playbook: { reservedGbp: 0, requests: 0 },
  };
  const months = new Map();
  for (let index = 11; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    const key = monthKey(date);
    months.set(key, { month: `${key}-01`, reservedGbp: 0, topupsGbp: 0, allowanceGbp: null });
  }

  let currentActualVoiceGbp = 0;
  const userIds = new Set();
  for (const item of voiceResult.data || []) {
    const key = monthKey(item.started_at);
    const cost = item.termination_status === "creation_failed" && !item.provider_call_id ? 0 : Number(item.reserved_cost_gbp || 0);
    if (months.has(key)) months.get(key).reservedGbp += cost;
    if (key === currentMonth) {
      breakdown.voice.reservedGbp += cost;
      breakdown.voice.requests += 1;
      rowFor(users, item.user_id).voiceGbp += cost;
      rowFor(users, item.user_id).reservedGbp += cost;
      if (item.actual_cost_gbp != null) currentActualVoiceGbp += Number(item.actual_cost_gbp || 0);
    }
    if (item.user_id) userIds.add(item.user_id);
  }
  for (const item of aiResult.data || []) {
    const key = monthKey(item.created_at);
    const cost = Number(item.reserved_cost_gbp || 0);
    if (months.has(key)) months.get(key).reservedGbp += cost;
    if (key === currentMonth) {
      const service = channel(item.kind);
      if (service) {
        breakdown[service].reservedGbp += cost;
        breakdown[service].requests += 1;
        const user = rowFor(users, item.user_id);
        user[`${service}Gbp`] += cost;
        user.reservedGbp += cost;
      }
    }
    if (item.user_id) userIds.add(item.user_id);
  }

  const adjustments = auditResult.data || [];
  for (const entry of adjustments) {
    const key = String(entry.budget_month).slice(0, 7);
    if (months.has(key)) months.get(key).topupsGbp += Number(entry.increment_gbp || 0);
  }
  const currentLimit = Number(policyResult.data.monthly_budget_gbp || 0);
  const baseLimit = Number(policyResult.data.monthly_budget_base_gbp || 0);
  for (const [key, entry] of months) {
    if (key === currentMonth) {
      entry.allowanceGbp = currentLimit;
    } else {
      const last = adjustments.find((item) => String(item.budget_month).slice(0, 7) === key);
      entry.allowanceGbp = last ? Number(last.new_budget_gbp) : baseLimit;
    }
  }

  await Promise.all([...userIds].map(async (userId) => {
    const { data } = await admin.auth.admin.getUserById(userId);
    if (data?.user) users.get(userId).label = data.user.email || `Introducer ${String(userId).slice(0, 8)}`;
  }));

  const reserved = breakdown.writtenCoach.reservedGbp + breakdown.voice.reservedGbp + breakdown.playbook.reservedGbp;
  return {
    month: currentMonth,
    baseMonthlyBudgetGbp: baseLimit,
    monthlyBudgetGbp: currentLimit,
    estimatedReservedGbp: Number(reserved.toFixed(6)),
    remainingGbp: Number(Math.max(0, currentLimit - reserved).toFixed(6)),
    estimatedUsagePercent: currentLimit > 0 ? Number((reserved / currentLimit * 100).toFixed(2)) : 0,
    breakdown: Object.fromEntries(Object.entries(breakdown).map(([key, value]) => [key, { reservedGbp: Number(value.reservedGbp.toFixed(6)), requests: value.requests }])),
    perIntroducer: [...users.values()].map((item) => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, typeof value === "number" ? Number(value.toFixed(6)) : value]))),
    monthlyHistory: [...months.values()].map((item) => ({ ...item, reservedGbp: Number(item.reservedGbp.toFixed(6)), topupsGbp: Number(item.topupsGbp.toFixed(4)) })).reverse(),
    adjustmentHistory: adjustments.map((item) => ({ id: item.id, month: item.budget_month, incrementGbp: Number(item.increment_gbp), previousBudgetGbp: Number(item.previous_budget_gbp), newBudgetGbp: Number(item.new_budget_gbp), actorUserId: item.actor_user_id, actorEmail: item.actor_email, reason: item.reason, createdAt: item.created_at })),
    providerActualVoiceGbp: currentActualVoiceGbp ? Number(currentActualVoiceGbp.toFixed(6)) : null,
    providerActualCoverage: "Recorded Voice actuals only; AI provider invoices are not reconciled here.",
    thresholds: [70, 90],
    rollover: "UK calendar month. Temporary increases expire at month end and return to the base allowance.",
    source: "Isolated Introducer reservation ledger; actual provider billing is tracked separately.",
  };
}

export async function POST(request) {
  const verified = await signedAction(request);
  if (verified.error) return verified.error;
  const { assertion } = verified;
  const admin = createRootAdminClient();

  if (assertion.action === "snapshot") {
    try { return response({ ok: true, report: await makeReport(admin) }); }
    catch { return response({ ok: false, error: "Introducer budget snapshot is unavailable." }, 503); }
  }

  const args = {
    p_request_id: assertion.requestId,
    p_budget_month: assertion.budgetMonth,
    p_increment_gbp: assertion.incrementGbp,
    p_actor_user_id: assertion.actorId,
    p_actor_email: assertion.actorEmail,
    p_reason: assertion.reason,
  };
  const { data, error } = await admin.rpc("apply_professional_introducer_ai_budget_increase", args);
  const result = Array.isArray(data) ? data[0] : data;
  if (error || result?.allowed !== true) return response({ ok: false, error: "The authorised allowance increase could not be applied." }, 409);
  try {
    const report = await makeReport(admin);
    return response({ ok: true, adjustment: {
      alreadyApplied: result.already_applied === true,
      month: result.budget_month,
      previousMonthlyBudgetGbp: Number(result.previous_budget_gbp),
      newMonthlyBudgetGbp: Number(result.new_budget_gbp),
      incrementGbp: Number(result.new_budget_gbp) - Number(result.previous_budget_gbp),
      adjustmentId: result.adjustment_id,
      actorEmail: assertion.actorEmail,
      reason: assertion.reason,
    }, report });
  } catch {
    // The cap change is already durable. Keep response explicit so the caller
    // refreshes before retrying; the same request ID safely returns its receipt.
    return response({ ok: true, adjustment: {
      alreadyApplied: result.already_applied === true,
      month: result.budget_month,
      previousMonthlyBudgetGbp: Number(result.previous_budget_gbp),
      newMonthlyBudgetGbp: Number(result.new_budget_gbp),
      incrementGbp: Number(result.new_budget_gbp) - Number(result.previous_budget_gbp),
      adjustmentId: result.adjustment_id,
      actorEmail: assertion.actorEmail,
      reason: assertion.reason,
      refreshRequired: true,
    } });
  }
}

