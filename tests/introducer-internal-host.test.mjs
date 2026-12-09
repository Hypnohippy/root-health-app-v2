import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  INTRODUCER_PREVIEW_PROJECT_ID,
  INTRODUCER_PREVIEW_SUPABASE_REF,
  INTRODUCER_PREVIEW_INTERNAL_HOST,
  introducerInternalTargetOrigin,
  introducerInternalRequestHostAllowed,
} from "../lib/professionalIntroducerOnboarding.server.js";

const internalOrigin = `https://${INTRODUCER_PREVIEW_INTERNAL_HOST}`;
const env = {
  ROOT_INTRODUCER_VERCEL_PROJECT_ID: INTRODUCER_PREVIEW_PROJECT_ID,
  ROOT_INTRODUCER_SUPABASE_PROJECT_REF: INTRODUCER_PREVIEW_SUPABASE_REF,
  ROOT_INTRODUCER_HANDOFF_MODE: "customer",
  ROOT_AUTH_PREVIEW_URL: internalOrigin,
  ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS: internalOrigin,
};

test("internal onboarding API accepts the exact protected branch alias", () => {
  const request = new Request(`${internalOrigin}/api/internal/introducer-onboarding`, {
    method: "POST",
    headers: { host: new URL(internalOrigin).host },
  });
  assert.equal(introducerInternalRequestHostAllowed(request, env), true);
});

test("internal onboarding API rejects the public customer host and every unapproved host", () => {
  for (const origin of [
    "https://introducers.roothealth.app",
    "https://root-health-introducer-demo-tduqhk1fs.vercel.app",
    "https://attacker.example",
    "http://root-health-introduc-git-032178-david-princes-projects-d7530e40.vercel.app",
  ]) {
    const request = new Request(`${origin}/api/internal/introducer-onboarding`, {
      method: "POST",
      headers: { host: new URL(origin).host },
    });
    assert.equal(introducerInternalRequestHostAllowed(request, env), false, origin);
  }
  const spoofedHost = new Request(`${internalOrigin}/api/internal/introducer-onboarding`, {
    method: "POST",
    headers: { host: "introducers.roothealth.app" },
  });
  assert.equal(introducerInternalRequestHostAllowed(spoofedHost, env), false);
});

test("the target setting rejects other deployment URLs even when they are explicitly allowlisted", () => {
  const otherPreview = "https://root-health-introducer-demo-tduqhk1fs.vercel.app";
  assert.throws(() => introducerInternalTargetOrigin({
    ...env,
    ROOT_AUTH_PREVIEW_URL: otherPreview,
    ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS: otherPreview,
  }));
});

test("the route rejects unapproved hosts before reading request content", async () => {
  const route = await readFile(new URL("../app/api/internal/introducer-onboarding/route.js", import.meta.url), "utf8");
  const guard = route.indexOf("introducerInternalRequestHostAllowed(request,process.env)");
  const bodyRead = route.indexOf("await request.text()");
  assert.notEqual(guard, -1);
  assert.ok(bodyRead > guard, "host guard must run before parsing an assertion or touching Supabase");
});
