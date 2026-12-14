import { supabase } from "./supabase.js";

/** Fetch Root's server-computed, HR-authorised aggregate report. */
export async function loadAuthorisedOrganisationReport(organisationId) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (sessionError || !accessToken || !organisationId) {
    throw new Error("Sign in as an authorised workplace administrator to view this report.");
  }
  const response = await fetch(`/api/organisation/reporting?organisation_id=${encodeURIComponent(organisationId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body?.snapshot) {
    throw new Error(body?.error || "Root could not prepare the authorised organisation report.");
  }
  return body;
}
