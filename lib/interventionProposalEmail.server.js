import { buildOpsReadyBrief } from "./interventionOpsBrief.js";

const RECIPIENT = "enquiries@roothealth.app";
const SENDER = "Root Health <enquiries@roothealth.app>";

export function buildInterventionProposalEmail(input) {
  const requestType = input?.requestType;
  if (!["root_recommended", "employer_requested"].includes(requestType)) {
    throw new Error("Invalid intervention request type.");
  }
  const text = buildOpsReadyBrief(input);
  return {
    to: RECIPIENT,
    from: SENDER,
    reply_to: RECIPIENT,
    subject: `Intervention request — ${String(input?.request?.subject || "To be confirmed").replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 160)}`,
    text,
  };
}

export async function sendInterventionProposalEmail({
  input,
  requestId,
  env = process.env,
  fetcher = fetch,
}) {
  const key = String(env.RESEND_API_KEY || "").trim();
  if (!key) throw new Error("Email service is not configured.");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(requestId || ""))) {
    throw new Error("Invalid request identifier.");
  }
  const message = buildInterventionProposalEmail(input);

  let response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `root-intervention-${requestId}`,
      },
      body: JSON.stringify({
        ...message,
        to: [RECIPIENT],
      }),
    });
  } catch {
    throw new Error("Email delivery could not be confirmed. Check enquiries before retrying.");
  }
  if (!response.ok) {
    throw new Error("Email delivery could not be confirmed. Check enquiries before retrying.");
  }
  let receipt;
  try {
    receipt = await response.json();
  } catch {
    throw new Error("Email delivery could not be confirmed. Check enquiries before retrying.");
  }
  if (typeof receipt?.id !== "string" || !receipt.id.trim()) {
    throw new Error("Email delivery could not be confirmed. Check enquiries before retrying.");
  }
  return { accepted: true };
}
