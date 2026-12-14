import { requireHRCoachOrganisationAccess, createHRCoachEvidenceClient, hrCoachAccessResponse } from "../../../../lib/hrCoachServerAuth.js";
import { loadAuthorisedHRCoachEvidence } from "../../../../lib/hrCoachServerAuth.js";
import { loadWorkforceContext } from "../../../../lib/organisationWorkforceContext.js";
import { buildOrganisationSnapshot } from "../../../../lib/rootOrganisationEngine.js";
import { buildRootTrialStatus } from "../../../../lib/rootTrialStatus.js";
import { buildRootExecutiveMeetingContext } from "../../../../lib/rootExecutiveMeetingContext.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Employer reporting boundary. The browser receives a Root-generated,
 * organisation-level snapshot only; employee assessment rows and private
 * journal/Mind/Voice content remain on the server.
 */
export async function GET(request) {
  try {
    const organisationId = new URL(request.url).searchParams.get("organisation_id") || "";
    const access = await requireHRCoachOrganisationAccess({ request, organisationId });
    const reportingDb = await createHRCoachEvidenceClient();
    const evidence = await loadAuthorisedHRCoachEvidence({
      supabase: reportingDb,
      organisationId: access.organisationId,
      buildSharedContext: async ({ organisationId: authorisedOrganisationId }) => ({
        workforce: await loadWorkforceContext(access.supabase, authorisedOrganisationId),
      }),
    });
    const snapshot = buildOrganisationSnapshot(evidence);
    const sourceOrganisation = evidence.organisation;
    const mode = new URL(request.url).searchParams.get("mode");
    const safeSnapshot = {
      ...snapshot,
      supportInteractions: (evidence.mindEntries.length + evidence.journalEntries.length + evidence.voiceSessions.length) >= snapshot.privacyMinimum
        ? evidence.mindEntries.length + evidence.journalEntries.length + evidence.voiceSessions.length
        : null,
      organisation: {
        id: sourceOrganisation.id,
        name: sourceOrganisation.name,
        trial_start: sourceOrganisation.trial_start,
        trial_end: sourceOrganisation.trial_end,
        status: sourceOrganisation.status,
        subscription_status: sourceOrganisation.subscription_status,
        subscription_plan: sourceOrganisation.subscription_plan,
        subscription_active: sourceOrganisation.subscription_active,
        renewal_date: sourceOrganisation.renewal_date,
        workforce_size: sourceOrganisation.workforce_size,
        workforceContext: sourceOrganisation.workforceContext,
        actionContext: sourceOrganisation.actionContext,
      },
    };
    const safeMetricRow = (type, point) => {
      const row = { assessment_type: type };
      for (const metric of snapshot.metricResults || []) {
        const value = metric?.[point];
        row[metric?.key] = typeof value === "number" && Number.isFinite(value) ? value : null;
      }
      return row;
    };
    const countGroups = (rows, key) => {
      const counts = new Map();
      for (const row of rows) {
        const value = String(row?.[key] || "").trim();
        if (value) counts.set(value, (counts.get(value) || 0) + 1);
      }
      return Array.from(counts, ([value, count]) => ({ [key]: value, count }))
        .filter((row) => row.count >= snapshot.privacyMinimum)
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);
    };
    const responseBody = {
      snapshot: safeSnapshot,
      assessmentCount: evidence.assessments.length >= snapshot.privacyMinimum ? evidence.assessments.length : null,
      // These aggregate rows contain no profile key, record ID, or date.
      // Score means are already governed by the engine's minimum-group gates.
      assessments: snapshot.baselineSuppressed ? [] : [
        safeMetricRow("baseline", "start"),
        ...(snapshot.outcomeSuppressed ? [] : [safeMetricRow("checkin", "current")]),
      ],
      mindTopics: countGroups(evidence.mindEntries, "thought_theme"),
      mindTools: countGroups(evidence.mindEntries, "tool"),
      // Suppress small activity totals; no private text is queried or returned.
      supportInteractionCount: (evidence.mindEntries.length + evidence.journalEntries.length + evidence.voiceSessions.length) >= snapshot.privacyMinimum
        ? evidence.mindEntries.length + evidence.journalEntries.length + evidence.voiceSessions.length
        : null,
    };

    if (mode === "executive") {
      const trialStatus = buildRootTrialStatus({ organisation: sourceOrganisation });
      const context = buildRootExecutiveMeetingContext({ ...evidence, snapshot, trialStatus });
      const baselineSuppressed = snapshot.baselineSuppressed === true;
      const outcomesSuppressed = snapshot.outcomeSuppressed === true;
      const supportPeople = new Set([
        ...evidence.mindEntries,
        ...evidence.journalEntries,
        ...evidence.voiceSessions,
      ].map((row) => row?.profile_key).filter(Boolean)).size;
      const supportSuppressed = supportPeople < snapshot.privacyMinimum;
      responseBody.organisation = safeSnapshot.organisation;
      responseBody.executiveContext = {
        generatedAt: context.generatedAt,
        organisation: context.organisation,
        commercial: {
          trial: context.commercial.trial,
          subscriptionStatus: context.commercial.subscriptionStatus,
          subscriptionActive: context.commercial.subscriptionActive,
        },
        participation: baselineSuppressed ? {
          workforceDenominator: context.participation.workforceDenominator,
          workforceDenominatorSource: context.participation.workforceDenominatorSource,
          baselineParticipants: null,
          followUpParticipants: null,
          repeatParticipants: null,
          missingFollowUps: null,
          baselineParticipationRate: null,
          followUpParticipationRate: null,
          repeatRateFromBaseline: null,
          participationInterpretation: { meaning: "Participation evidence is withheld until the minimum group size is reached." },
        } : {
          ...context.participation,
          followUpParticipants: outcomesSuppressed ? null : context.participation.followUpParticipants,
          repeatParticipants: outcomesSuppressed ? null : context.participation.repeatParticipants,
          missingFollowUps: outcomesSuppressed ? null : context.participation.missingFollowUps,
          followUpParticipationRate: outcomesSuppressed ? null : context.participation.followUpParticipationRate,
          repeatRateFromBaseline: outcomesSuppressed ? null : context.participation.repeatRateFromBaseline,
        },
        wellbeing: {
          metrics: baselineSuppressed ? [] : context.wellbeing.metrics.map((metric) => ({
            id: metric.id,
            label: metric.label,
            direction: outcomesSuppressed ? "developing" : metric.direction,
            baselineAverage: metric.repeatStartAverage,
            currentAverage: outcomesSuppressed ? null : metric.repeatCurrentAverage,
            repeatMovement: outcomesSuppressed ? null : metric.repeatMovement,
          })),
          strongestImprovement: outcomesSuppressed ? null : context.wellbeing.strongestImprovement,
          strongestDeterioration: outcomesSuppressed ? null : context.wellbeing.strongestDeterioration,
        },
        engagement: supportSuppressed ? {
          knownEmployees: context.engagement.knownEmployees,
          mindInteractions: null,
          journalInteractions: null,
          voiceInteractions: null,
          supportInteractions: null,
          knownPeopleUsingSupport: null,
          supportReachRate: null,
        } : context.engagement,
        organisationLearning: context.organisationLearning,
        rootIntelligence: baselineSuppressed ? {
          confidenceScore: null,
          confidenceLabel: "Developing",
          primaryConcern: null,
          recommendedFocus: "Continue gathering appropriately aggregated participation evidence.",
          executiveQuestions: [],
          confidenceReasons: [],
        } : context.rootIntelligence,
        meetingIntelligence: baselineSuppressed ? {
          executiveHeadline: { headline: "The evidence is still developing.", detail: "No employee-level conclusions are shown." },
          likelyQuestions: [],
          evidenceWarnings: ["Wellbeing evidence is withheld until the minimum group size is reached."],
          commercialOpportunities: [],
          strongestDefensiblePositive: "There is not yet enough aggregate evidence for a defensible trend.",
          strongestDefensibleConcern: "There is not yet enough aggregate evidence for a defensible trend.",
          caution: "Do not infer individual circumstances from this summary.",
        } : {
          ...context.meetingIntelligence,
          likelyQuestions: outcomesSuppressed ? [] : context.meetingIntelligence.likelyQuestions,
          strongestDefensiblePositive: outcomesSuppressed ? "Longitudinal evidence is still developing." : context.meetingIntelligence.strongestDefensiblePositive,
          strongestDefensibleConcern: outcomesSuppressed ? "Longitudinal evidence is still developing." : context.meetingIntelligence.strongestDefensibleConcern,
        },
      };
    }

    return Response.json(responseBody, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return hrCoachAccessResponse(error);
  }
}
