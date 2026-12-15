export const MAX_ROOT_COACH_REQUEST_BYTES = 128 * 1024;

export class RootCoachRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "RootCoachRequestError";
    this.status = status;
  }
}

export function readRootCoachBearer(request) {
  const value = request?.headers?.get?.("authorization") || "";
  return value.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
}

export async function readLimitedRootCoachBody(request) {
  const declaredLength = Number(request?.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_ROOT_COACH_REQUEST_BYTES) {
    throw new RootCoachRequestError("The request is too large.", 413);
  }

  let text;
  try {
    text = await request.text();
  } catch {
    throw new RootCoachRequestError("The request body could not be read.", 400);
  }
  if (new TextEncoder().encode(text).byteLength > MAX_ROOT_COACH_REQUEST_BYTES) {
    throw new RootCoachRequestError("The request is too large.", 413);
  }

  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid");
    return body;
  } catch {
    throw new RootCoachRequestError("The request body is invalid.", 400);
  }
}

async function createAuthenticatedClient(accessToken) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new RootCoachRequestError("Authentication is not configured.", 500);
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireRootCoachOwner({
  request,
  profileKey,
  createClientForToken = createAuthenticatedClient,
}) {
  const accessToken = readRootCoachBearer(request);
  if (!accessToken) throw new RootCoachRequestError("Authentication is required.", 401);
  if (!String(profileKey || "").trim()) throw new RootCoachRequestError("A personal profile is required.", 403);

  const supabase = await createClientForToken(accessToken);
  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  const user = authData?.user;
  if (authError || !user?.id) throw new RootCoachRequestError("Authentication is invalid.", 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("profile_key")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError || !profile?.profile_key || profile.profile_key !== profileKey) {
    throw new RootCoachRequestError("This profile is not available to the signed-in account.", 403);
  }

  return { user, profileKey: profile.profile_key };
}

export function rootCoachRequestErrorResponse(error) {
  const status = error instanceof RootCoachRequestError ? error.status : 500;
  return Response.json(
    { error: status === 401 ? "Authentication is required." : status === 403 ? "This profile is not available to the signed-in account." : status === 413 ? "The request is too large." : "The request could not be accepted." },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
