export const OPS_BRIEF_OPTIONS = Object.freeze({
  resourceTypes: [
    ["presentation", "Presentation"],
    ["webinar_outline", "Webinar"],
    ["course", "Course"],
    ["guide", "Guide"],
    ["worksheet", "Worksheet"],
  ],
  fillLevels: [
    ["skeleton", "Skeleton"],
    ["draft", "Draft"],
    ["ready", "Ready"],
  ],
  deliverers: [
    ["educator", "Educator / business expert"],
    ["therapist", "Therapist"],
    ["coach", "Coach"],
    ["lifestyle coach", "Lifestyle coach"],
    ["workplace trainer", "Workplace trainer"],
    ["peer facilitator", "Peer facilitator"],
  ],
  intendedFor: [
    ["members of the public", "Members of the public"],
    ["clients or sufferers", "Clients or sufferers"],
    ["peer group", "Peer group"],
    ["therapists or practitioners", "Therapists / practitioners"],
    ["companies or workplace teams", "Companies / workplace teams"],
    ["mixed audience", "Mixed audience"],
  ],
  deliveryContexts: [
    ["one-to-one", "One-to-one"],
    ["group session", "Group session"],
    ["workshop", "Workshop"],
    ["course", "Course"],
    ["cpd training", "CPD training"],
    ["workplace session", "Workplace session"],
    ["community session", "Community session"],
  ],
});

const clean = (value, limit = 2000) => String(value ?? "").trim().slice(0, limit);

export function buildOpsReadyBrief({
  requestType,
  organisation,
  contact,
  request,
  fields,
  context,
}) {
  const isEmployerRequested = requestType === "employer_requested";
  const requestLabel = isEmployerRequested
    ? "Employer-requested Special Interest presentation — not a Root data-led recommendation"
    : "Root Recommended intervention — recommendation context from the live V2 view; verify before delivery";
  const lines = [
    "A. EMPLOYER ENQUIRY",
    `Organisation: ${clean(organisation, 200) || "Not supplied"}`,
    `Contact name: ${clean(contact?.name, 160) || "Not supplied"}`,
    `Work email: ${clean(contact?.email, 254) || "Not supplied"}`,
    `Phone: ${clean(contact?.phone, 80) || "Not supplied"}`,
    `Request type: ${requestLabel}`,
    `Intervention subject: ${clean(request?.subject, 200) || "To be confirmed"}`,
    `Delivery preferences: ${clean(request?.delivery, 600) || "To be confirmed"}`,
    `Additional HR requirements: ${clean(request?.requirements, 1800) || "None supplied"}`,
    "",
    "B. COPY INTO ROOT HEALTH OPS — CREATE RESOURCE",
    `Resource type: ${clean(fields?.resourceType, 40) || "presentation"}`,
    `Fill level: ${clean(fields?.fillLevel, 40) || "draft"}`,
    `Title / topic: ${clean(fields?.title, 200) || "To be confirmed"}`,
    `Goal: ${clean(fields?.goal, 1200) || "To be agreed with HR"}`,
    `Audience: ${clean(fields?.audience, 300) || "To be confirmed"}`,
    `Who is delivering this?: ${clean(fields?.deliverer, 80) || "workplace trainer"}`,
    `Who is this for?: ${clean(fields?.intendedFor, 100) || "companies or workplace teams"}`,
    `How will this be used or delivered?: ${clean(fields?.deliveryContext, 100) || "workplace session"}`,
    `Tone: ${clean(fields?.tone, 200) || "calm and professional"}`,
    `Duration: ${clean(fields?.duration, 100) || "To be agreed"}`,
    "Notes:",
    clean(fields?.notes, 5000) || "To be confirmed with HR.",
    "",
    "REQUEST CONTEXT",
    `Classification: ${requestLabel}`,
    `Root recommendation context: ${clean(context?.recommendation, 1800) || "Not supplied"}`,
    `Employer concern: ${clean(context?.employerConcern, 1200) || "Not supplied"}`,
    `Intended outcomes: ${clean(context?.intendedOutcomes, 1200) || "To be agreed with HR"}`,
    isEmployerRequested
      ? "Evidence boundary: no workforce finding is claimed for this employer-selected topic."
      : "Evidence boundary: use only the anonymous aggregate context shown in Root V2; do not add individual findings or imply causation.",
    "",
    "Prepared for manual entry. This message does not create an Ops resource or proposal record.",
  ];
  return lines.join("\n");
}
