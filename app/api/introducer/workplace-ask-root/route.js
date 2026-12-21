import {coachPeriods} from "../../../../lib/businessSource.js";
import { authorizeProfessionalIntroducer, professionalDemoErrorResponse } from "../../../../lib/professionalIntroducerDemoAuth.server.js";
import { handleOrganisationInsights } from "../../../../lib/organisationInsightsServer.js";
import { beginIntroducerPlaybookAi, finishIntroducerPlaybookAi } from "../../../../lib/introducerPlaybookAiBudget.server.js";
import { isIntroducerDeployment } from "../../../../lib/introducerRestrictedActions.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const reply = (data, status = 200) => Response.json(data, { status, headers: HEADERS });

function approvedEvidence(snapshot, organisationName) {
  // Only from protectOrganisationSnapshot(), NEVER raw employee rows.
  const metrics = (Array.isArray(snapshot?.metricResults) ? snapshot.metricResults : [])
    .slice(0, 10)
    .map((metric) => ({
      name: String(metric?.label || metric?.key || "").slice(0, 75),
      baseline: metric?.start ?? null,
      current: metric?.current ?? null,
      movement: snapshot?.outcomeSuppressed ? null : metric?.change ?? null,
    }));
  const participation = snapshot?.participation || {};
  return {
    employer: String(organisationName || "Fictional employer").slice(0, 90),
    isFictionalDemo: true,
    observationPriorities:(snapshot.priorityFocus||[]).map(({label,availability,detail})=>({label,availability,detail})),
    privacyMinimum: snapshot?.privacyMinimum ?? 5,
    baselineSuppressed: snapshot?.baselineSuppressed !== false,
    outcomeSuppressed: snapshot?.outcomeSuppressed !== false,
    participation: {
      invited: participation.invited ?? null,
      baselineCompleted: participation.baselineCompleted ?? null,
      matchedParticipants: participation.matchedParticipants ?? null,
      participationRate: participation.participationRate ?? null,
    },
    metrics,
    optionalDifficulties:snapshot.baselineSuppressed?[]:snapshot.optionalResults||[],
    interpretation:"Self-reported difficulty only. Never infer incidents, business output, customer satisfaction or causation.",
    watchArea: snapshot?.outcomeSuppressed ? null : snapshot?.watchArea ?? null,
    recommendedFocus: snapshot?.recommendedFocus ?? null,
    confidenceLabel: snapshot?.confidenceLabel ?? null,
    workforceNarrative: snapshot?.workforceNarrative ? {
      insight: snapshot.workforceNarrative.insight ?? null,
      executiveSummary: snapshot.workforceNarrative.executiveSummary ?? null,
    } : null,
    initiative: snapshot?.initiative ? {
      title: snapshot.initiative.title ?? null,
      reason: snapshot.initiative.reason ?? null,
      expectedOutcome: snapshot.initiative.expectedOutcome ?? null,
    } : null,
  };
}

export async function POST(request) {
  if (!isIntroducerDeployment(process.env)) return reply({ error: "Preview-only route." }, 404);

  let access;
  try { access = await authorizeProfessionalIntroducer({ request }); }
  catch (error) { return professionalDemoErrorResponse(error); }

  let body;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 5000) return reply({ error: "Question is too long." }, 413);
    body = JSON.parse(raw);
  } catch { return reply({ error: "Enter a valid question." }, 400); }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 2 || question.length > 1000) return reply({ error: "Enter a question of 2–1000 characters." }, 400);
  const history = (Array.isArray(body?.history) ? body.history : [])
    .slice(-6)
    .filter((msg) => ["user","assistant"].includes(msg?.role) && typeof msg?.content === "string")
    .map(({ role, content }) => ({ role, content: content.trim().slice(0, 800) }))
    .filter(({ content }) => content.length > 0);

  // The aggregate API re-authorises the same named invitee and ensures that
  // a caller cannot substitute another organisation or disable suppression.
  const url = new URL("/api/organisation/insights", request.url);
  url.searchParams.set("organisationId", access.grant.demoOrganisationId);
  const safeRequest = new Request(url, {
    headers: { Authorization: request.headers.get("authorization") || "" },
    method: "GET",
  });
  const result = await handleOrganisationInsights(safeRequest);
  if (!result.ok) return reply({ error: "The fictional employer's protected evidence is unavailable." }, 503);
  const payload = await result.json();
  if (payload?.organisationId !== access.grant.demoOrganisationId || !payload?.snapshot) {
    return reply({ error: "The protected employer snapshot could not be verified." }, 503);
  }
  const evidence = approvedEvidence(payload.snapshot, payload.organisation?.name);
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
          { role: "system", content: [
            "You are Root Workplace Ask Root in a strictly FICTIONAL authorised employer demonstration.",
            "Only use the supplied privacy-protected aggregate evidence; never invent metrics, employee records, causes, or interventions already implemented.",
            "Never reveal or infer employee identities or small-cohort characteristics.",
            "Explain uncertain patterns honestly. Treat correlation as noncausal; recommend a practical leadership next question or step.",
            "If baseline or outcomes are suppressed, say why and do not infer hidden values.",
            "Do not give medical diagnoses or personalised medical advice. Answer calmly, concretely, in 3–6 short paragraphs.",
            "Authoritative evidence JSON:", JSON.stringify(evidence), await coachPeriods(access,"fictional",body.businessRange),
          ].join("\n") },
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
      ? "The shared £10 monthly demonstration AI allowance has been reached."
      : "Ask Root is temporarily unavailable. No employer data has been changed." }, 503);
  } finally {
    await finishIntroducerPlaybookAi(reservation, providerSucceeded);
  }
}
