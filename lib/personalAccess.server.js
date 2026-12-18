import { createClient } from "@supabase/supabase-js";

export async function personalAccessDenied(request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const denied = () => Response.json({ error: "Active Personal access required." }, { status: token ? 403 : 401 });
  if (!token) return denied();
  try {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.rpc("root_personal_access");
    return !error && data === true ? null : denied();
  } catch { return denied(); }
}
