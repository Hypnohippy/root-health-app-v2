import { rootAgreementAccess, queryResult } from "./introducerGoogleAgreementServer.js";
import { ROOT_COMMERCIAL_SUPABASE_REF, ROOT_COMMERCIAL_VERCEL_PROJECT_ID } from "./professionalIntroducerOnboarding.server.js";
import { fetchIntroducerPartnerSuccessSummary, fetchIntroducerPartnerLearningAggregate } from "./introducerActivationHandoff.server.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "no-store", Vary: "Authorization" };

function json(body, status = 200) { return Response.json(body, { status, headers: noStore }); }

export function partnerSuccessLiveReportingEnabled(env = process.env) {
  if (env.ROOT_PARTNER_SUCCESS_LIVE_ENABLED !== "true" || env.VERCEL_ENV !== "production" ||
      env.VERCEL_GIT_COMMIT_REF !== "main" || env.VERCEL_PROJECT_ID !== ROOT_COMMERCIAL_VERCEL_PROJECT_ID ||
      env.ROOT_PRODUCTION_SUPABASE_PROJECT_REF !== ROOT_COMMERCIAL_SUPABASE_REF) return false;
  try {
    const url = new URL(String(env.NEXT_PUBLIC_SUPABASE_URL || ""));
    return url.protocol === "https:" && url.origin === `https://${ROOT_COMMERCIAL_SUPABASE_REF}.supabase.co` &&
      !url.username && !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash &&
      String(env.NEXT_PUBLIC_SUPABASE_URL) === url.origin;
  } catch { return false; }
}

export function verifiedPartnerDemoMapping(introducerId, onboarding, now = new Date()) {
  const expiry = Date.parse(onboarding?.preview_grant_expires_at || "");
  if (!UUID.test(introducerId || "") || onboarding?.introducer_id !== introducerId || onboarding?.state !== "activated" ||
      !onboarding?.acceptance_id || !onboarding?.accepted_at || !UUID.test(onboarding?.preview_user_id || "") ||
      !UUID.test(onboarding?.preview_grant_id || "") || !Number.isFinite(expiry) || expiry <= new Date(now).getTime()) return null;
  return { introducerId, demoUserId: onboarding.preview_user_id, demoGrantId: onboarding.preview_grant_id };
}

function statusCounts(rows, key) {
  const counts = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const status = String(row?.[key] || "unknown").slice(0, 50);
    counts[status] = (counts[status] || 0) + 1;
  }
  return counts;
}

function demoActivitySummary(data) {
  const events = Array.isArray(data?.events) ? data.events.slice(0, 200) : [];
  const topics = [];
  const guidanceRequests = [];
  const supportRequests = [];
  const learningInterests = [];
  const paidWebinarInterests = [];
  for (const event of events) {
    const item = { id: event.id, topicId: event.topicId || null, occurredAt: event.occurredAt };
    if (event.type === "topic_explored") topics.push(item);
    else if (event.type === "guidance_requested") guidanceRequests.push(item);
    else if (event.type === "support_requested") supportRequests.push({ ...item, category: event.requestCategory || "other", requestText: event.requestText || "" });
    else if (event.type === "learning_interest") learningInterests.push({ ...item, formatId: event.formatId });
    else if (event.type === "paid_webinar_interest") paidWebinarInterests.push(item);
  }
  return { lastHubSessionAt: data.lastSessionAt || null, topicsExplored: topics, guidanceRequests, supportRequests, learningInterests, paidWebinarInterests, windowDays: Number(data.windowDays) || 365 };
}

async function failSafeQuery(query) {
  const { data, error, count } = await query;
  if (error) throw new Error("Partner Success source is unavailable.");
  return { data: Array.isArray(data) ? data : [], count: Number.isFinite(count) ? count : null };
}

export async function createPartnerSuccessLiveResponse(request, {
  env = process.env,
  adminAccess = rootAgreementAccess,
  demoSummary = fetchIntroducerPartnerSuccessSummary,
  learningAggregate = fetchIntroducerPartnerLearningAggregate,
  now = () => new Date(),
} = {}) {
  if (!partnerSuccessLiveReportingEnabled(env)) return json({ error: "Live Partner Success is not enabled on this deployment." }, 404);
  let access;
  try { access = await adminAccess(request); }
  catch { return json({ error: "Verified Root Global Administrator required." }, 403); }

  const url = new URL(request.url);
  if (url.searchParams.get("view") === "learning") {
    try {
      const aggregate = await learningAggregate({ request, env, now: () => now().getTime() });
      return json({ source: "live_explicit_interest", synthetic: false, ...aggregate });
    } catch {
      return json({ error: "Voluntary learning interests are temporarily unavailable." }, 503);
    }
  }

  const introducerId = url.searchParams.get("introducerId");
  if (!UUID.test(introducerId || "")) return json({ error: "Select one valid introducer record." }, 400);
  try {
    const introducer = await queryResult(access.db.from("organisation_introducers").select("id,name,status").eq("id", introducerId).maybeSingle());
    if (!introducer) return json({ error: "This introducer is unavailable." }, 404);
    const onboarding = await queryResult(access.db.from("organisation_introducer_onboarding")
      .select("introducer_id,state,acceptance_id,accepted_at,preview_user_id,preview_grant_id,preview_grant_expires_at")
      .eq("introducer_id", introducerId).maybeSingle());
    const identity = verifiedPartnerDemoMapping(introducerId, onboarding, now());
    if (!identity) return json({ error: "No verified, active demonstration identity is mapped to this introducer." }, 409);

    // The server derives the Auth UUID and grant UUID exclusively from the
    // verified V2 onboarding mapping. Neither is accepted from the browser.
    const activity = await demoSummary({ ...identity, request, env });
    const [campaignResult, applicationResult, commissionResult, personalReferralResult] = await Promise.all([
      failSafeQuery(access.db.from("organisation_introducer_campaigns").select("status,starts_at,ends_at,created_at")
        .eq("introducer_id", introducerId).order("created_at", { ascending: false }).limit(100)),
      failSafeQuery(access.db.from("organisation_applications").select("status,payment_status,created_at").eq("introducer_id", introducerId).limit(1000)),
      failSafeQuery(access.db.from("organisation_commissions").select("status").eq("introducer_id", introducerId).limit(1000)),
      failSafeQuery(access.db.from("personal_referral_attributions").select("id", { count: "exact", head: true }).eq("introducer_id", introducerId)),
    ]);
    const campaignsByStatus = statusCounts(campaignResult.data, "status");
    const applicationsByStatus = statusCounts(applicationResult.data, "status");
    const applicationsByPaymentStatus = statusCounts(applicationResult.data, "payment_status");
    return json({
      source: "live_authorised_partner", synthetic: false, asOf: now().toISOString(),
      partner: { id: introducer.id, name: introducer.name, status: introducer.status },
      activity: demoActivitySummary(activity),
      referrals: {
        source: "existing V2 application, campaign, commission, and personal-referral ledgers",
        applicationsByStatus, applicationsByPaymentStatus,
        applications: applicationResult.data.map(row => ({ status: row.status, paymentStatus: row.payment_status, createdAt: row.created_at })),
        commissionsByStatus: statusCounts(commissionResult.data, "status"),
        personalReferralAttributions: personalReferralResult.count || 0,
      },
      campaigns: campaignResult.data.map((campaign) => ({ status: campaign.status, startsAt: campaign.starts_at, endsAt: campaign.ends_at, createdAt: campaign.created_at })),
      campaignsByStatus,
      limitations: ["Referral and campaign measures are workflow counts, not evidence of employer outcomes.", "Employer names and campaign labels, employee information, commission amounts, contact details, and private learning exercise answers are not included."],
    });
  } catch {
    return json({ error: "Partner Success information could not be safely verified." }, 503);
  }
}
