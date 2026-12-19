import { NextResponse } from "next/server";
import { requireRootAdmin } from "../../../../lib/rootAdminAuth.js";
import { callIntroducerAiBudgetBridge, IntroducerAiBudgetBridgeError } from "../../../../lib/introducerAiBudgetBridge.server.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function verifyAdmin(request) {
  const admin = await requireRootAdmin(request);
  if (!admin.authorised) {
    return { response: NextResponse.json({ ok: false, error: admin.error }, { status: admin.status, headers: NO_STORE }) };
  }
  return { user: admin.user };
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return origin === new URL(request.url).origin; }
  catch { return false; }
}

function bridgeError(error) {
  const safe = error instanceof IntroducerAiBudgetBridgeError
    ? error
    : new IntroducerAiBudgetBridgeError("The isolated Introducer budget service is unavailable.");
  return NextResponse.json({ ok: false, code: safe.code, error: safe.message }, { status: safe.status, headers: NO_STORE });
}

export async function GET(request) {
  const auth = await verifyAdmin(request);
  if (auth.response) return auth.response;
  try {
    const report = await callIntroducerAiBudgetBridge({ action: "snapshot", actor: auth.user, request });
    return NextResponse.json({ ok: true, report }, { headers: NO_STORE });
  } catch (error) {
    return bridgeError(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "This administrator request did not come from the Root application." }, { status: 403, headers: NO_STORE });
  }
  const auth = await verifyAdmin(request);
  if (auth.response) return auth.response;

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return NextResponse.json({ ok: false, error: "The budget request is too large." }, { status: 413, headers: NO_STORE });
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "A valid budget confirmation is required." }, { status: 400, headers: NO_STORE });
  }
  if (!body || body.confirmed !== true || !UUID.test(String(body.requestId || "")) ||
      ![25, 50, 100].includes(Number(body.incrementGbp)) ||
      typeof body.reason !== "string" || body.reason.trim().length < 8 || body.reason.trim().length > 500) {
    return NextResponse.json({ ok: false, error: "Choose an approved increase and provide a reason before confirming." }, { status: 400, headers: NO_STORE });
  }

  try {
    const adjustment = await callIntroducerAiBudgetBridge({
      action: "increase",
      actor: auth.user,
      request,
      requestId: body.requestId,
      incrementGbp: Number(body.incrementGbp),
      reason: body.reason,
    });
    return NextResponse.json({ ok: true, adjustment }, { headers: NO_STORE });
  } catch (error) {
    return bridgeError(error);
  }
}
