import {optionalEvidence, interpretation} from "./checkInPriorities.js";
import { verifiedJourneys, reportingScores as keys, validScore as valid } from "./organisationReportingPrivacy.js";
// No private narrative, identity, individual scores, or small outcome subgroups
// cross this boundary. Each metric requires five distinct contributors.
export function buildOrganisationModelEvidence({ organisation, assessments = [], members = [] }) {
  const journeys = verifiedJourneys(organisation?.id, members, assessments);
  const baselines = [], pairs = [];
  for (const rows of journeys.values()) {
    baselines.push(rows[0]);
    if (rows.length > 1) pairs.push([rows[0], rows.at(-1)]);
  }
  const mean = values => Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10;
  const observedEvidence = keys.map(key => {
    const values = baselines.map(r => r[key]).filter(valid);
    return { metric: key, mean: values.length >= 5 ? mean(values) : null,
      contributors: values.length >= 5 ? values.length : "fewer than 5", suppressed: values.length < 5 };
  });
  const longitudinal = keys.map(key => {
    const matched = pairs.filter(pair => pair.every(r => valid(r[key])));
    return { metric: key, change: matched.length >= 5 ? mean(matched.map(([a, b]) => b[key] - a[key])) : null,
      contributors: matched.length >= 5 ? matched.length : "fewer than 5", suppressed: matched.length < 5 };
  });
  const protectedEvidence = baselines.length < 5;
  return {
    optionalDifficulties: optionalEvidence(journeys.values()), interpretation,
    evidenceReviewed: { baselineCohort: protectedEvidence ? "fewer than 5" : baselines.length, matchedCohort: pairs.length < 5 ? "fewer than 5" : pairs.length },
    confidence: { status: protectedEvidence ? "Evidence protected" : "Aggregate evidence only" },
    executiveHeadline: protectedEvidence ? "Wellbeing evidence remains protected" : "Recorded aggregate wellbeing evidence",
    executiveSummary: "Workforce membership and invitations are not wellbeing participation. No private narratives or individual outcomes are supplied.",
    observedEvidence, longitudinal, reasoningSummary: [], contradictions: [],
    evidenceGaps: ["Roster completeness is not established."], nextEvidence: [], interventionReadiness: {},
    boardSummary: { observedEvidence, longitudinal }, cautions: ["No causal conclusions; small cohorts are suppressed."],
  };
}
