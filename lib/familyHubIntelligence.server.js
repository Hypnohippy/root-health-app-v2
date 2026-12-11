import { authorizeFamilyHubPilot, familyHubEnabled } from "./familyHubSession.server.js";
import { professionalDemoErrorResponse } from "./professionalIntroducerDemoAuth.server.js";
import { buildIntroducerEmployerScenario } from "./professionalIntroducerDemoScenario.server.js";
import { loadIntroducerDemoState } from "./professionalIntroducerDemoStore.server.js";

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", Vary: "Authorization" } });
}

function safeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Return only threshold-protected aggregate data from the current fictional demo grant. */
export async function createFamilyHubIntelligenceResponse(request, {
  env = process.env,
  enabled = familyHubEnabled(env),
  authorize,
  loadState = loadIntroducerDemoState,
  buildAggregate = buildIntroducerEmployerScenario,
} = {}) {
  try {
    const session = await authorizeFamilyHubPilot(request, { env, enabled, ...(authorize ? { authorize } : {}) });
    const state = await loadState({ admin: session.admin, grantId: session.grant.id });
    const aggregate = buildAggregate({ grantId: session.grant.id, members: state.members, assessments: state.assessments });
    const privacyMinimum = 5;
    const periods = (Array.isArray(aggregate?.assessmentWindow) ? aggregate.assessmentWindow : [])
      .filter((period) => Number(period?.participants) >= privacyMinimum)
      .map((period) => ({
        label: String(period.label || "Aggregate review period").slice(0, 80),
        participants: Number(period.participants),
        stress: safeNumber(period.stress),
        sleep: safeNumber(period.sleep),
        recovery: safeNumber(period.recovery),
        burnout: safeNumber(period.burnout),
      }));
    return json({
      fictional: true,
      readOnly: true,
      asOf: new Date().toISOString(),
      sourceLabel: "Existing fictional Introducer Demo aggregate",
      organisationLabel: "Northstar Studio (fictional)",
      baselineSuppressed: aggregate?.baselineSuppressed !== false,
      outcomeSuppressed: aggregate?.outcomeSuppressed !== false,
      privacyMinimum,
      organisationSize: safeNumber(aggregate?.organisationSize),
      wellbeingIndex: aggregate?.baselineSuppressed === false ? safeNumber(aggregate?.wellbeingIndex) : null,
      confidenceLabel: String(aggregate?.confidence?.label || "Evidence protected"),
      assessmentPeriods: periods,
      periodComparability: "The existing stored source has baseline/follow-up labels but no approved calendar reporting-window contract for platform engagement comparisons.",
      supportedMeasures: ["fictional workforce baseline and follow-up wellbeing assessments"],
      unavailableMeasures: ["platform activation", "repeat platform use", "learning follow-through", "employer-authorised organisational change"],
      cautions: Array.isArray(aggregate?.cautions) ? aggregate.cautions.map((item) => String(item).slice(0, 280)) : [],
      privacyNote: "Only whole-workforce measures that meet the five-contributor floor are returned. No employee names, identifiers, individual responses, emails, or row-level records are included.",
    });
  } catch (error) {
    return professionalDemoErrorResponse(error);
  }
}
