import { buildOrganisationSnapshot } from "./rootOrganisationEngine.js";

// This is a standalone, read-only demonstration fixture. There are deliberately
// no database queries, real identities, lead submissions, or customer data.
export const INTERVENTION_SCENARIOS = Object.freeze({
  recovery: {
    label: "Recovery pressure",
    description: "Stress is easing, but recovery difficulty and burnout remain high.",
    scores: { stress_score: 2, burnout_score: 8, sleep_score: 5, recovery_score: 9, mood_score: 3, focus_score: 4 },
  },
  stress: {
    label: "Workplace stress",
    description: "Stress is the dominant measured difficulty.",
    scores: { stress_score: 9, burnout_score: 4, sleep_score: 4, recovery_score: 3, mood_score: 3, focus_score: 3 },
  },
  sleep: {
    label: "Sleep and fatigue",
    description: "Sleep difficulty is the strongest workforce signal.",
    scores: { stress_score: 3, burnout_score: 3, sleep_score: 9, recovery_score: 4, mood_score: 3, focus_score: 3 },
  },
  mood: {
    label: "Emotional wellbeing",
    description: "Mood difficulty is the leading organisational concern.",
    scores: { stress_score: 3, burnout_score: 3, sleep_score: 3, recovery_score: 3, mood_score: 9, focus_score: 3 },
  },
});

const BASELINE_TIME = "2026-10-01T10:00:00Z";
const FOLLOW_UP_TIME = "2026-11-01T10:00:00Z";

export function buildFictionalInterventionScenario(key = "recovery") {
  const scenario = INTERVENTION_SCENARIOS[key];
  if (!scenario) throw new Error("Unrecognised demonstration scenario");

  const organisation = {
    id: "fictional-intervention-showcase",
    name: "Northstar Studio — illustrative scenario",
    workforce_size: 18,
  };
  const members = Array.from({ length: 18 }, (_, index) => ({
    organisation_id: organisation.id,
    profile_key: `fictional-member-${index + 1}`,
    activated_at: BASELINE_TIME,
  }));
  const assessments = members.flatMap((member, index) => {
    const baseline = {
      id: `fictional-baseline-${index}`,
      organisation_id: organisation.id,
      profile_key: member.profile_key,
      assessment_type: "baseline",
      created_at: BASELINE_TIME,
      ...scenario.scores,
    };
    if (index >= 15) return [baseline];
    return [baseline, {
      id: `fictional-followup-${index}`,
      organisation_id: organisation.id,
      profile_key: member.profile_key,
      assessment_type: "checkin",
      created_at: FOLLOW_UP_TIME,
      ...scenario.scores,
    }];
  });

  const snapshot = buildOrganisationSnapshot({
    organisation, members, assessments,
    mindEntries: [], journalEntries: [], voiceSessions: [],
    organisationReviews: [],
  });

  return {
    scenario,
    initiative: snapshot.initiative,
    privacy: {
      minimum: snapshot.privacyMinimum,
      baselineParticipants: snapshot.participation.baselineCompleted,
      matchedParticipants: snapshot.participation.matchedParticipants,
      baselineSuppressed: snapshot.baselineSuppressed,
      outcomeSuppressed: snapshot.outcomeSuppressed,
    },
  };
}
