import { createRootAdminClient, requireRootAdmin } from "../../../../lib/rootAdminAuth";

export async function POST(request) {
  const admin = await requireRootAdmin(request);
  if (!admin.authorised || !admin.user?.email_confirmed_at) {
    return Response.json({ error: "Root platform administrator required." }, { status: admin.status || 403 });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.organisationId !== "string" ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(body.organisationId) ||
      typeof body.enabled !== "boolean") {
    return Response.json({ error: "Specify an organisation and a demonstration access decision." }, { status: 400 });
  }
  const { data, error } = await createRootAdminClient().from("organisations")
    .update({ demonstration_access: body.enabled })
    .eq("id", body.organisationId).select("id, demonstration_access").single();
  if (error || !data) return Response.json({ error: "Could not confirm demonstration access." }, { status: 409 });
  return Response.json(data);
}
