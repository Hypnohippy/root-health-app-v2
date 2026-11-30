// Employer observations inform action selection but never become diagnosed causes
// or employee-derived measurements. This module is deterministic and contains no I/O.
const ORGANISATIONAL_FIRST = [
  "Workplace bullying and harassment",
  "Accessibility and adjustments",
];
const PARALLEL_ACTION = [
  "Workload and time pressure",
  "Workplace conflict",
  "Management support",
  "Organisational change",
  "Manager confidence",
  "Family and caring pressures",
  "Financial pressure",
  "Isolation and belonging",
];
const canonical = (value) => String(value || "").trim().toLowerCase();
export function decideInterventionPathway({
  initiative = null,
  priorities = [],
  baselineSuppressed = true,
} = {}) {
  const valid = Array.isArray(priorities) ? priorities : [];
  const employerConcerns = valid
    .filter((entry) => entry?.source === "employer_reported")
    .map((entry) => String(entry?.label || "").trim())
    .filter(Boolean);
  const names = employerConcerns.map(canonical);
  const first = ORGANISATIONAL_FIRST.filter((name) => names.includes(canonical(name)));
  const parallel = PARALLEL_ACTION.filter((name) => names.includes(canonical(name)));
  const unclassified = employerConcerns.filter((name) => canonical(name).startsWith("other: "));
  const hasReliableBaseline = !baselineSuppressed && initiative?.key !== "baseline-participation";
  if (!hasReliableBaseline) {
    return {
      kind: "gather-evidence",
      title: "Build the evidence before choosing an intervention",
      rationale: "Root has not released an anonymous organisational baseline. HR concerns remain unverified context, not measured employee findings.",
      organisationalAction: employerConcerns.length
        ? "Review the reported workplace concerns through suitable confidential HR processes without waiting for wellbeing scores."
        : "Encourage anonymous baseline participation and record relevant organisational context.",
      workshopAppropriate: false,
      workshopTitle: null,
      measuredOutcome: null,
      employerConcerns,
      reviewRequired: true,
    };
  }
  if (first.length) {
    return {
      kind: "organisational-first",
      title: "Review organisational conditions before proposing a workshop",
      rationale: "HR has raised a matter that may require employer responsibilities or specialist review. Wellbeing scores do not establish its cause or verify the allegation.",
      organisationalAction: first.some((x) => canonical(x).includes("bullying"))
        ? "Use the organisation's confidential bullying/harassment reporting and safeguarding procedures; assess protective action and fair investigation as appropriate."
        : "Review reasonable adjustments, accessibility barriers and applicable employer duties with appropriate HR expertise.",
      workshopAppropriate: false,
      workshopTitle: null,
      measuredOutcome: null,
      employerConcerns,
      reviewRequired: true,
    };
  }
  if (parallel.length || unclassified.length) {
    return {
      kind: "combined-response",
      title: "Combine organisational review with targeted wellbeing support",
      rationale: "Root has an anonymous wellbeing baseline and HR has highlighted contextual concerns. The connection is a hypothesis, not a proven cause.",
      organisationalAction: unclassified.length
        ? "Clarify the free-text workplace concern with HR and determine whether organisational or specialist action is needed before agreeing workshop delivery."
        : "Review the reported conditions with HR and managers, including workloads, flexibility, support and practical workplace changes where relevant.",
      workshopAppropriate: Boolean(initiative?.workshopTitle),
      workshopTitle: initiative?.workshopTitle || null,
      measuredOutcome: null,
      employerConcerns,
      reviewRequired: true,
    };
  }
  return {
    kind: "targeted-workshop",
    title: "Evidence-led wellbeing intervention",
    rationale: "An anonymous workforce baseline supports the wellbeing focus. No employer-reported condition currently requires a separate organisational action pathway.",
    organisationalAction: "Confirm the proposed intervention with HR, agree the primary measured outcome and follow-up date.",
    workshopAppropriate: Boolean(initiative?.workshopTitle),
    workshopTitle: initiative?.workshopTitle || null,
    measuredOutcome: null,
    employerConcerns,
    reviewRequired: false,
  };
}
