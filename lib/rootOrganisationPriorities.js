// Employer-selected observation priorities are requests to focus analysis,
// not employee-derived evidence or a licence to override measured risks.
// Stable measurement keys, not display labels. Root calls these
// "Recovery difficulty" and "Sleep difficulty" in its aggregate model.
const WELLBEING = Object.freeze({
  Stress: "stress_score",
  Burnout: "burnout_score",
  Recovery: "recovery_score",
  Sleep: "sleep_score",
});
const BUSINESS = Object.freeze({
  "Retention": "turnover", "Sickness absence": "sickness_days",
  "Agency spend": "agency_spend",
});
export const WATCH_PRIORITIES = Object.freeze([
  "Stress", "Burnout", "Recovery", "Sleep", "Retention", "Sickness absence",
  "Productivity", "Customer satisfaction", "Agency spend", "Manager confidence",
  "Workload and time pressure", "Workplace bullying and harassment", "Workplace conflict",
  "Family and caring pressures", "Organisational change", "Management support",
  "Isolation and belonging", "Financial pressure", "Accessibility and adjustments",
  "Concentration and focus",
]);
export const CUSTOM_WATCH_PREFIX = "Other: ";
export function normaliseWatchPriorities(value) {
  if (!Array.isArray(value)) return [];
  const selected = value.slice(0, 30).flatMap(item => {
    if (typeof item !== "string") return [];
    if (WATCH_PRIORITIES.includes(item)) return [item];
    // Free text is employer-reported context, not a measured wellbeing field.
    if (!item.startsWith(CUSTOM_WATCH_PREFIX)) return [];
    const detail = item.slice(CUSTOM_WATCH_PREFIX.length).replace(/[\\r\\n\\t]+/g, " ").replace(/\\s+/g," ").trim().slice(0, 120);
    return detail.length >= 4 ? [CUSTOM_WATCH_PREFIX + detail] : [];
  });
  return [...new Set(selected)];
}
export function buildOrganisationPriorityFocus({ selected = [], metricResults = [], businessMeasures = [], baselineSuppressed = true } = {}) {
  const requested = normaliseWatchPriorities(selected);
  return requested.map((label) => {
    if (WELLBEING[label]) {
      const metric = !baselineSuppressed
        ? metricResults.find((entry) => entry?.key === WELLBEING[label])
        : null;
      const measured = metric && Number.isFinite(metric.current);
      return {
        label,
        source: "anonymous_workforce",
        availability: measured ? "measured" : "awaiting_evidence",
        detail: measured
          ? `Root will review ${label.toLowerCase()} alongside the organisation's other wellbeing measures. The current anonymous difficulty is ${Number(metric.current).toFixed(1)} out of 10; the strongest risk still determines the primary recommendation.`
          : `Root will watch ${label.toLowerCase()} once enough anonymous employee evidence is available. No employee-derived findings are released yet.`,
      };
    }
    if (label.startsWith(CUSTOM_WATCH_PREFIX) || !BUSINESS[label]) {
      return {
        label, source: "employer_reported", availability: "awaiting_context",
        detail: `${label} is an employer-selected concern, not a diagnosed or measured cause. Root will carry it into the HR proposal brief for clarification. Supporting workplace evidence and appropriate organisational action must be considered separately.`,
      };
    }
    const key = BUSINESS[label];
    const record = key && businessMeasures.find((entry) => entry?.key === key);
    const recorded = record && Number.isFinite(record.current);
    return {
      label,
      source: "employer_reported",
      availability: recorded ? "recorded_context" : "needs_business_measure",
      detail: recorded
        ? `${label} is an employer-selected observation priority. Root will compare saved business reviews where comparable measures exist; no connection with employee wellbeing is assumed.`
        : `${label} was selected for observation. Record a comparable business measure in a future Organisation Learning review before Root describes movement.`,
    };
  });
}
