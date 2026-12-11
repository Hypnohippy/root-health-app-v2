export const FICTIONAL_ENGAGEMENT_CASE = Object.freeze({
  employer: "Acorn Field Services (fictional)",
  observation: "Aggregate repeat use was 74% in one 28-day period and 42% in the next comparable 28-day period. Each period has 8 contributors, above the example privacy minimum of 5.",
  limitation: "This is a fictional learning case. A usage change does not tell us why it happened, identify who changed, or show that wellbeing worsened.",
});

const clean = (value) => String(value || "").trim() || "Not yet discussed";

export function buildProfessionalLearningBrief({ observation, possibleExplanations, hrQuestions, service, review } = {}) {
  return [
    `FICTIONAL HR CONVERSATION BRIEF — ${FICTIONAL_ENGAGEMENT_CASE.employer}`,
    "",
    "Observed aggregate evidence",
    clean(observation),
    "",
    "Possible explanations to explore (not conclusions)",
    clean(possibleExplanations),
    "",
    "Questions for HR",
    clean(hrQuestions),
    "",
    "Proportionate professional support to discuss",
    clean(service),
    "",
    "Review plan",
    clean(review),
    "",
    `Evidence limitation: ${FICTIONAL_ENGAGEMENT_CASE.limitation}`,
  ].join("\n");
}
