import { buildOrganisationSnapshot } from "./rootOrganisationEngine.js";

// Demonstration-only input. These are fictitious five-person cohorts.
// Never mix with actual assessments or insert into Supabase.
export const DEMO_SCENARIOS = {
  recovery: { label: "Recovery pressure", scores: { stress_score: 2, burnout_score: 8, sleep_score: 6, recovery_score: 9, mood_score: 4, focus_score: 4 } },
  stress: { label: "High stress", scores: { stress_score: 9, burnout_score: 4, sleep_score: 4, recovery_score: 3, mood_score: 3, focus_score: 3 } },
  sleep: { label: "Sleep difficulty", scores: { stress_score: 3, burnout_score: 3, sleep_score: 9, recovery_score: 4, mood_score: 3, focus_score: 3 } },
};

export function buildIllustrativeInterventionSnapshot(scenario = "recovery") {
  const definition = DEMO_SCENARIOS[scenario];
  if (!definition) throw new Error("Unknown illustrative demo scenario.");

  const organisation = { id: "synthetic-root-demo-cohort", name: "Root Health illustrative workforce demo", workforce_size: 5 };
  const members = Array.from({ length: 5 }, (_, index) => ({
    organisation_id: organisation.id,
    profile_key: `synthetic-person-${index + 1}`,
    activated_at: "2026-01-01T10:00:00Z",
  }));
  const assessments = members.flatMap((member, index) => [
    {
      id: `synthetic-baseline-${index}`, organisation_id: organisation.id,
      profile_key: member.profile_key, assessment_type: "baseline",
      created_at: "2026-01-01T11:00:00Z", ...definition.scores,
    },
    {
      id: `synthetic-followup-${index}`, organisation_id: organisation.id,
      profile_key: member.profile_key, assessment_type: "checkin",
      created_at: "2026-01-08T11:00:00Z", ...definition.scores,
    },
  ]);
  return buildOrganisationSnapshot({
    organisation, members, assessments,
    mindEntries: [], journalEntries: [], voiceSessions: [], organisationReviews: [],
  });
}
