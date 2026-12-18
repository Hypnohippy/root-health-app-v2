export const MAX_REALTIME_SESSION_BYTES = 512 * 1024;

export class RealtimeSessionSecurityError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "RealtimeSessionSecurityError";
    this.status = status;
  }
}

export function readRealtimeBearer(request) {
  return request?.headers?.get?.("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
}

export async function readLimitedRealtimeBody(request, maxBytes = MAX_REALTIME_SESSION_BYTES) {
  const contentLength = Number(request?.headers?.get?.("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new RealtimeSessionSecurityError(413, "Request is too large.");
  }

  if (!request?.body?.getReader) {
    throw new RealtimeSessionSecurityError(400, "Request body is unavailable.");
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new RealtimeSessionSecurityError(413, "Request is too large.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch (error) {
    if (error instanceof RealtimeSessionSecurityError) throw error;
    throw new RealtimeSessionSecurityError(400, "Request body could not be read.");
  }

  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid JSON body");
    return body;
  } catch {
    throw new RealtimeSessionSecurityError(400, "Request body is invalid.");
  }
}

async function createAuthenticatedClient(accessToken) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new RealtimeSessionSecurityError(500, "Authentication is not configured.");
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireRealtimeProfileOwner({ request, profileKey, createClientForToken = createAuthenticatedClient }) {
  const token = readRealtimeBearer(request);
  if (!token) throw new RealtimeSessionSecurityError(401, "Authentication is required.");
  if (typeof profileKey !== "string" || !profileKey.trim() || profileKey.length > 200) {
    throw new RealtimeSessionSecurityError(403, "The personal profile is not available to this account.");
  }

  let client;
  try {
    client = await createClientForToken(token);
  } catch {
    throw new RealtimeSessionSecurityError(500, "Authentication could not be verified.");
  }
  const { data, error } = await client.auth.getUser(token);
  const userId = data?.user?.id;
  if (error || !userId) throw new RealtimeSessionSecurityError(401, "Authentication is invalid.");

  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("profile_key")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError || profile?.profile_key !== profileKey) {
    throw new RealtimeSessionSecurityError(403, "The personal profile is not available to this account.");
  }
  return { userId, profileKey: profile.profile_key };
}

export function realtimeSessionSecurityResponse(error) {
  const status = error instanceof RealtimeSessionSecurityError ? error.status : 500;
  const message = status === 401
    ? "Sign in again to start Root Voice."
    : status === 403
      ? "This personal profile is not available to the signed-in account."
      : status === 413
        ? "The voice request is too large. Please restart voice mode."
        : status === 400
          ? "The voice request could not be read. Please restart voice mode."
          : "Root Voice could not verify the session. Please try again.";
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
