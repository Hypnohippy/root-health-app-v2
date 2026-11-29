import { buildOrganisationSnapshot } from "./rootOrganisationEngine.js";
import { withWorkforceContext } from "./organisationWorkforceContext.js";
import { latestOrganisationReviews } from "./organisationLearningHistory.js";

const MEASURE_KEYS = ["stress_score", "burnout_score", "sleep_score", "recovery_score", "mood_score", "focus_score"];
const clean = (value, limit = 500) => typeof value === "string" ? value.slice(0, limit) : "";

export function safeEvidence(snapshot, organisationId, observedAt) {
  const initiative = snapshot?.initiative;
  const baselineCount = Number(snapshot?.baselineCompleted) || 0;
  if (!initiative || !initiative.key || baselineCount < 5 ||
      initiative.key === "baseline-participation" ||
      initiative.workshopTitle === "No targeted workshop recommended yet") {
    return {
      eligible: false,
      message: "There is not enough anonymous workforce evidence for a targeted workshop recommendation.",
    };
  }
  const metrics = Array.isArray(snapshot.metricResults) ? snapshot.metricResults
    .filter((item) => MEASURE_KEYS.includes(item?.key))
    .map((item) => ({
      key: item.key,
      label: clean(item.label, 80),
      current: typeof item.current === "number" && Number.isFinite(item.current)
        ? item.current : null,
      start: typeof item.start === "number" && Number.isFinite(item.start)
        ? item.start : null,
    })) : [];
  return {
    eligible: true,
    initiative: {
      key: clean(initiative.key, 80),
      title: clean(initiative.title, 160),
      reason: clean(initiative.reason, 700),
      introduction: clean(initiative.introduction, 700),
      expectedOutcome: clean(initiative.expectedOutcome, 700),
      workshopTitle: clean(initiative.workshopTitle, 160),
      workshopDescription: clean(initiative.workshopDescription, 700),
      reportFocus: clean(initiative.reportFocus, 500),
    },
    evidence: {
      schema: "root-anonymous-intervention-evidence/v1",
      observedAt,
      source: "root-health-organisation-snapshot",
      sourceOrganisationId: organisationId,
      anonymityMinimum: 5,
      baselineParticipants: baselineCount,
      returningParticipants: Number(snapshot?.workforceParticipation?.returning) || null,
      primaryConcern: clean(snapshot.primaryConcern, 120),
      recommendedFocus: clean(snapshot.recommendedFocus, 200),
      confidenceLabel: clean(snapshot.confidenceLabel, 70),
      confidenceReasons: Array.isArray(snapshot.confidenceReasons)
        ? snapshot.confidenceReasons.filter((value) => typeof value === "string").slice(0, 5).map((value) => clean(value, 220)) : [],
      metrics,
      reviewCriteria: "Compare subsequent anonymous participant trends and organisational business measures; do not infer intervention causality from correlation.",
      verification: "source-supplied; independent Ops verification pending",
    },
  };
}

async function requiredRows(query, label) {
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error(`The ${label} evidence could not be loaded.`);
  return data;
}

export async function loadCurrentInterventionRecommendation({ supabase, identity, token, fetcher = fetch }) {
  const membership = identity?.workplace?.activeOrganisation;
  if (!token || !membership?.organisation_id ||
      !["hr_admin", "organisation_admin"].includes(membership.role) ||
      identity?.capabilities?.canUseWorkplace !== true) {
    throw new Error("An authorised Workplace session is required.");
  }
  const organisationId = membership.organisation_id;
  const observedAt = new Date().toISOString();
  if (identity?.introducerDemo?.enabled === true) {
    if (identity.introducerDemo.organisationId !== organisationId) throw new Error("Fictional employer access mismatch.");
    const response = await fetcher(
      `/api/organisation/insights?organisationId=${encodeURIComponent(organisationId)}`,
      { cache: "no-store", headers: { Authorization: `Bearer ${token}` } }
    );
    const value = await response.json();
    if (!response.ok || value.organisationId !== organisationId || !value.snapshot) {
      throw new Error("Protected fictional employer evidence is unavailable.");
    }
    return { ...safeEvidence(value.snapshot, organisationId, observedAt), fictional: true };
  }

  // The live Dashboard uses the same authorised organisation data and exact
  // buildOrganisationSnapshot engine. Never include a raw employee record in
  // the proposal: only the released summary fields above are eligible.
  const [org, members, assessments, mindEntries, journalEntries, voiceSessions, reviews] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", organisationId).maybeSingle(),
    requiredRows(supabase.from("organisation_members").select("*").eq("organisation_id", organisationId), "membership"),
    requiredRows(supabase.from("wellbeing_assessments").select("id, organisation_id, profile_key, assessment_type, created_at, stress_score, burnout_score, sleep_score, recovery_score, mood_score, focus_score").eq("organisation_id", organisationId).order("created_at", { ascending: true }), "assessment"),
    requiredRows(supabase.from("mind_entries").select("id, organisation_id, profile_key, thought_theme, created_at").eq("organisation_id", organisationId).limit(200), "Mind"),
    requiredRows(supabase.from("journal_entries").select("id, organisation_id, profile_key, created_at").eq("organisation_id", organisationId).limit(200), "Journal"),
    requiredRows(supabase.from("voice_sessions").select("id, organisation_id, profile_key, created_at").eq("organisation_id", organisationId).limit(200), "Voice"),
    requiredRows(latestOrganisationReviews(supabase, organisationId), "Organisation Learning"),
  ]);
  if (org.error || !org.data?.id || org.data.id !== organisationId) {
    throw new Error("The organisation could not be verified.");
  }
  const organisation = await withWorkforceContext(supabase, org.data);
  const snapshot = buildOrganisationSnapshot({
    organisation, members, assessments, mindEntries, journalEntries, voiceSessions,
    organisationReviews: reviews,
  });
  return { ...safeEvidence(snapshot, organisationId, observedAt), fictional: false };
}
