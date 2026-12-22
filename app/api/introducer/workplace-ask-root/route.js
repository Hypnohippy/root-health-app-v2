import {demoEmployerEvidence} from "../../../../lib/demoEmployerEvidence.server.js";
import { authorizeProfessionalIntroducer, professionalDemoErrorResponse } from "../../../../lib/professionalIntroducerDemoAuth.server.js";

import { beginIntroducerPlaybookAi, finishIntroducerPlaybookAi } from "../../../../lib/introducerPlaybookAiBudget.server.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const reply = (data, status = 200) => Response.json(data, { status, headers: HEADERS });

export async function POST(request) {
  if (!isIntroducerDeployment(process.env)) return reply({ error: "Preview-only route." }, 404);

  let access;
  try { access = await authorizeProfessionalIntroducer({ request }); }
  catch (error) { return professionalDemoErrorResponse(error); }

  let body;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 40 * 1024) return reply({ error: "Conversation context is too large. Please start a new conversation." }, 413);
    body = JSON.parse(raw);
  } catch { return reply({ error: "Enter a valid question." }, 400); }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 2 || question.length > 1000) return reply({ error: "Enter a question of 2–1000 characters." }, 400);
  const history = (Array.isArray(body?.history) ? body.history : [])
    .slice(-6)
    .filter((msg) => msg && ["user","assistant"].includes(msg?.role) && typeof msg?.content === "string")
    .map(({ role, content }) => ({ role, content: content.trim().slice(0, 800) }))
    .filter(({ content }) => content.length > 0);

  let context;
  try { context=await demoEmployerEvidence(request,access,body.businessRange); }
  catch { return reply({error:"The protected employer snapshot could not be verified."},503); }
  const {evidence,instructions}=context;
  let reservation = null;
  let providerSucceeded = false;
  try {
    reservation = await beginIntroducerPlaybookAi({ request, kind: "workplace_ask_root" });
    if (reservation?.userId !== access.userId) throw new Error("Introducer identity mismatch.");
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${reservation.apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.25,
        max_completion_tokens: 700,
        messages: [
          { role: "system", content: instructions },
          ...history,
          { role: "user", content: question },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      console.error("INTRODUCER_WORKPLACE_ASK_ROOT_PROVIDER_REJECTED", response.status);
      return reply({ error: "Ask Root could not respond just now. The protected evidence has not changed." }, 502);
    }
    const data = await response.json();
    providerSucceeded = true;
    const answer = typeof data?.choices?.[0]?.message?.content === "string"
      ? data.choices[0].message.content.trim().slice(0, 6000) : "";
    if (!answer) return reply({ error: "Ask Root did not return a useful answer." }, 502);
    return reply({ answer, fictional: true, organisationName: evidence.employer });
  } catch (error) {
    console.error("INTRODUCER_WORKPLACE_ASK_ROOT_REQUEST_FAILED", error?.name || "unknown");
    return reply({ error: error?.message?.includes("£10")
      ? "Ask Root is temporarily unavailable for this demonstration."
      : "Ask Root is temporarily unavailable. No employer data has been changed." }, 503);
  } finally {
    await finishIntroducerPlaybookAi(reservation, providerSucceeded);
  }
}
