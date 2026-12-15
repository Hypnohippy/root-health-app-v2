const text = (value, fallback = "To be confirmed") => String(value ?? "").trim() || fallback;

export function buildIntroducerOpsReadyBrief({
  resourceType,
  fillLevel,
  title,
  goal,
  audience,
  deliverer,
  intendedFor,
  deliveryContext,
  tone,
  duration,
  notes,
}) {
  return [
    "A. FICTIONAL DEMONSTRATION CONTEXT — NO SEND",
    "Organisation: Northstar Studio — fictional demonstration only",
    "Evidence source: synthetic scenario data; not actual employee measurements",
    "Status: not an employer enquiry and not submitted to Root Health Ops or any recipient",
    "",
    "B. COPY INTO ROOT HEALTH OPS — CREATE RESOURCE",
    `Resource type: ${text(resourceType, "presentation")}`,
    `Fill level: ${text(fillLevel, "draft")}`,
    `Title / topic: ${text(title)}`,
    `Goal: ${text(goal, "To be agreed with HR")}`,
    `Audience: ${text(audience)}`,
    `Who is delivering this?: ${text(deliverer, "workplace trainer")}`,
    `Who is this for?: ${text(intendedFor, "companies or workplace teams")}`,
    `How will this be used or delivered?: ${text(deliveryContext, "workplace session")}`,
    `Tone: ${text(tone, "calm and professional")}`,
    `Duration: ${text(duration)}`,
    "Notes:",
    text(notes, "No additional fictional requirements supplied."),
    "",
    "FICTIONAL EVIDENCE BOUNDARY: The selected scenario and workforce figures are synthetic. They do not describe Northstar's stored employee records, establish a cause, or guarantee an outcome.",
    "NO-SEND GUARANTEE: This copy-ready example is for demonstration only. It does not send email, create a real Ops request, or create an operational record.",
  ].join("\n");
}
