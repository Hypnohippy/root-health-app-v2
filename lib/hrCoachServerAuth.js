import { employeeEvidenceFilter } from "./organisationReportingPrivacy.js";
import { latestOrganisationReviews } from "./organisationLearningHistory.js";
import { loadOrganisationActionContext } from "./organisationActions.js";
export const HR_COACH_ROLES = ["organisation_admin", "hr_admin"];

export class HRCoachAccessError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "HRCoachAccessError";
    this.status = status;
  }
}

function bearerToken(request) {
  const header = request?.headers?.get?.("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || "";
}

// A no-store route response alone does not prevent Next from caching upstream reads.
function fetchReportingData(input, init) {
  return fetch(input, { ...init, cache: "no-store" });
}

async function createAuthenticatedClient(accessToken) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new HRCoachAccessError(
      "HR Coach authentication is not configured.",
      500
    );
  }

  const { createClient } = await import("@supabase/supabase-js");

  return createClient(url, anonKey, {
    global: {
      fetch: fetchReportingData,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function createHRCoachEvidenceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new HRCoachAccessError("Authorised reporting is not configured.", 500);
  }
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, serviceRoleKey, {
    global: { fetch: fetchReportingData },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Only the server reporting client uses these restricted database views.
  // User-token clients retain their original RLS and table names.
  const views = new Set(["wellbeing_assessments", "mind_entries", "journal_entries"]);
  return {
    from(table) {
      return client.from(views.has(table) ? `reporting_${table}` : table);
    },
  };
}

export async function requireHRCoachOrganisationAccess({
  request,
  organisationId,
  createClientForToken = createAuthenticatedClient,
}) {
  const accessToken = bearerToken(request);

  if (!accessToken) {
    throw new HRCoachAccessError("Authentication is required.", 401);
  }

  if (!String(organisationId || "").trim()) {
    throw new HRCoachAccessError(
      "An authorised organisation membership is required.",
      403
    );
  }

  const supabase = await createClientForToken(accessToken);
  const { data: userData, error: userError } =
    await supabase.auth.getUser(accessToken);
  const user = userData?.user || null;

  if (userError || !user?.id) {
    throw new HRCoachAccessError("Authentication is invalid.", 401);
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("organisation_members")
    .select("id, organisation_id, user_id, profile_key, role")
    .eq("user_id", user.id)
    .eq("organisation_id", organisationId)
    .in("role", HR_COACH_ROLES)
    .limit(1);

  if (membershipError) {
    throw new HRCoachAccessError(
      "Root could not verify the organisation membership.",
      403
    );
  }

  const membership = Array.isArray(memberships)
    ? memberships[0] || null
    : null;

  if (!membership) {
    throw new HRCoachAccessError(
      "An authorised organisation membership is required.",
      403
    );
  }

  const coverage = await supabase.rpc("root_workplace_access", { org: organisationId });
  if (coverage.error || coverage.data !== true) {
    throw new HRCoachAccessError("Workplace access is unavailable for this organisation.", 403);
  }

  return {
    accessToken,
    supabase,
    user,
    membership,
    organisationId: membership.organisation_id,
  };
}

function assertQuery(result, source) {
  if (result?.error) {
    throw new Error(`Root could not load authorised ${source} evidence.`);
  }
  return result?.data;
}

export async function loadAuthorisedHRCoachEvidence({
  supabase,
  organisationId,
  buildSharedContext,
}) {
  const [
    organisationResult,
    membersResult,
    assessmentsResult,
    mindResult,
    journalResult,
    voiceResult,
    reviewsResult,
    organisationContext,
  ] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", organisationId).maybeSingle(),
    supabase.from("organisation_members").select("*").eq("organisation_id", organisationId),
    supabase.from("wellbeing_assessments").select("id, organisation_id, profile_key, assessment_type, created_at, stress_score, burnout_score, sleep_score, recovery_score, mood_score, focus_score,optional_scores").eq("organisation_id", organisationId).order("created_at", { ascending: true }),
    supabase.from("mind_entries").select("id, organisation_id, profile_key, created_at, thought_theme, tool").eq("organisation_id", organisationId).limit(200),
    supabase.from("journal_entries").select("id, organisation_id, profile_key, created_at").eq("organisation_id", organisationId).limit(200),
    supabase.from("voice_sessions").select("id, organisation_id, profile_key, created_at").eq("organisation_id", organisationId).limit(200),
    latestOrganisationReviews(supabase, organisationId),
    buildSharedContext({ supabase, organisationId }),
  ]);

  const organisation = assertQuery(organisationResult, "organisation");
  if (!organisation) {
    throw new Error("Root could not load the authorised organisation.");
  }

  const members = assertQuery(membersResult, "membership") || [];
  const eligible = employeeEvidenceFilter(organisationId, members);
  return {
    organisation: { ...organisation, workforceContext: organisationContext.workforce,
      actionContext: await loadOrganisationActionContext(supabase, organisationId) },
    organisationContext,
    members: members.filter(member => !member.revoked_at),
    assessments: eligible(assertQuery(assessmentsResult, "assessment") || []),
    mindEntries: eligible(assertQuery(mindResult, "Mind") || []),
    journalEntries: eligible(assertQuery(journalResult, "journal") || []),
    voiceSessions: eligible(assertQuery(voiceResult, "voice") || []),
    organisationReviews: assertQuery(reviewsResult, "organisation review") || [],
  };
}

export function hrCoachAccessResponse(error) {
  const status = error instanceof HRCoachAccessError ? error.status : 500;
  return Response.json(
    {
      error:
        status === 401
          ? "Authentication is required."
          : status === 403
            ? "This account cannot access HR Coach for that organisation."
            : "Root could not verify HR Coach access.",
    },
    { status }
  );
}
