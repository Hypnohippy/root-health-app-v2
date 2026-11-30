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
  burnout: {
    label: "Burnout and sustained exhaustion",
    description: "Burnout is the dominant measured difficulty, indicating a need to review recovery and sustainable working demands.",
    scores: { stress_score: 5, burnout_score: 10, sleep_score: 4, recovery_score: 6, mood_score: 4, focus_score: 5 },
  },
  workload: {
    label: "Workload and time constraints",
    description: "Illustrative HR context: heavy workload, limited time and competing deadlines. Root measures the accompanying pressure; it cannot establish the cause from a stress score alone.",
    reportedContext: "HR-reported workload or deadline pressure — not diagnosed from check-in scores.",
    scores: { stress_score: 9, burnout_score: 5, sleep_score: 4, recovery_score: 4, mood_score: 4, focus_score: 5 },
  },
  bullying: {
    label: "Bullying, harassment or conflict",
    description: "Illustrative safeguarding concern raised through HR, not detected by Root. Stress and emotional difficulty may coexist, but the organisation must assess reports, protect people and follow appropriate investigation procedures.",
    reportedContext: "HR-raised bullying, harassment or conflict concern; not verified or inferred from anonymous scores.",
    scores: { stress_score: 9, burnout_score: 5, sleep_score: 4, recovery_score: 4, mood_score: 6, focus_score: 5 },
  },
  family: {
    label: "Home, family and caring pressures",
    description: "Illustrative HR-reported context: responsibilities outside work may affect recovery and concentration. Root measures difficulty, not the cause or anyone's personal circumstances.",
    reportedContext: "Possible home, family or caring pressures reported in aggregate, not inferred from individuals.",
    scores: { stress_score: 5, burnout_score: 4, sleep_score: 6, recovery_score: 8, mood_score: 5, focus_score: 5 },
  },
  change: {
    label: "Organisational change and uncertainty",
    description: "Illustrative HR-reported restructuring or change context alongside measured pressure. The appropriate response may include communication and practical changes, not merely a workshop.",
    reportedContext: "HR-reported organisational change; not inferred from check-in data.",
    scores: { stress_score: 9, burnout_score: 5, sleep_score: 4, recovery_score: 4, mood_score: 5, focus_score: 6 },
  },
  management: {
    label: "Management support and psychological safety",
    description: "Illustrative workplace context requiring HR investigation, paired with an elevated stress signal. Anonymous stress scores alone cannot reveal manager conduct or psychological safety.",
    reportedContext: "HR-raised management and workplace safety concern; not measured by the wellbeing scores.",
    scores: { stress_score: 9, burnout_score: 5, sleep_score: 4, recovery_score: 4, mood_score: 5, focus_score: 5 },
  },
  isolation: {
    label: "Isolation, connection and belonging",
    description: "Illustrative HR-reported context of isolation or low belonging alongside emotional difficulty; Root does not diagnose social isolation from mood check-ins.",
    reportedContext: "HR-reported isolation and belonging concerns; not inferred from individual scores.",
    scores: { stress_score: 4, burnout_score: 4, sleep_score: 4, recovery_score: 4, mood_score: 9, focus_score: 4 },
  },
  focus: {
    label: "Concentration and cognitive overload",
    description: "Difficulty focusing is the strongest measured signal. Root can recommend attention and workload support without asserting a diagnosis or underlying cause.",
    scores: { stress_score: 4, burnout_score: 4, sleep_score: 4, recovery_score: 4, mood_score: 4, focus_score: 9 },
  },
  financial: {
    label: "Financial pressure and insecurity",
    description: "Illustrative HR-reported cost-of-living context, paired with anonymous stress. Root cannot infer financial circumstances from an individual wellbeing score.",
    reportedContext: "HR-reported financial pressure or insecurity; private finances are not measured.",
    scores: { stress_score: 9, burnout_score: 5, sleep_score: 4, recovery_score: 4, mood_score: 5, focus_score: 4 },
  },
  other: {
    label: "Other workplace concern — describe it",
    description: "Enter a workplace circumstance not listed. The fictional scores remain a neutral illustration of current wellbeing pressure; the free-text concern is not measured or diagnosed by Root.",
    reportedContext: "Custom HR-described workplace concern; independent evidence and appropriate action are still needed.",
    scores: { stress_score: 7, burnout_score: 4, sleep_score: 4, recovery_score: 5, mood_score: 4, focus_score: 4 },
  },
  physical: {
    label: "Physical health, access and adjustments",
    description: "Illustrative HR-reported accessibility or adjustments concern. A wellbeing assessment cannot identify disability, medical conditions or the adjustments needed; HR should seek appropriate consent and specialist support.",
    reportedContext: "HR-raised accessibility and workplace adjustments needs; no medical inference.",
    scores: { stress_score: 8, burnout_score: 4, sleep_score: 4, recovery_score: 4, mood_score: 4, focus_score: 4 },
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
