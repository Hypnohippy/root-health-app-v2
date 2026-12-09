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

test("receiver accepts the pinned alias without sender handoff mode or canonical request URL origin", () => {
  const receiverEnv = { ...env };
  delete receiverEnv.ROOT_INTRODUCER_HANDOFF_MODE;
  const request = new Request("https://deployment-canonical.vercel.app/api/internal/introducer-onboarding", {
    method: "POST",
    headers: { host: new URL(internalOrigin).host },
  });

  assert.equal(introducerInternalRequestHostAllowed(request, receiverEnv), true);
  assert.throws(() => introducerInternalTargetOrigin(receiverEnv), /handoff mode is not explicitly configured/);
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

test("receiver rejects incorrect project or database pins and an unapproved allowlist", () => {
  const request = new Request(`${internalOrigin}/api/internal/introducer-onboarding`, {
    method: "POST",
    headers: { host: new URL(internalOrigin).host },
  });
  assert.equal(introducerInternalRequestHostAllowed(request, {
    ...env,
    ROOT_INTRODUCER_VERCEL_PROJECT_ID: "prj_unapproved",
  }), false);
  assert.equal(introducerInternalRequestHostAllowed(request, {
    ...env,
    ROOT_INTRODUCER_SUPABASE_PROJECT_REF: "unapproved-project-ref",
  }), false);
  assert.equal(introducerInternalRequestHostAllowed(request, {
    ...env,
    ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS: "https://introducers.roothealth.app",
  }), false);
});

test("the route rejects unapproved hosts before reading request content", async () => {
  const route = await readFile(new URL("../app/api/internal/introducer-onboarding/route.js", import.meta.url), "utf8");
  const guard = route.indexOf("introducerInternalRequestHostAllowed(request,process.env)");
  const bodyRead = route.indexOf("await request.text()");
  const bearerCheck = route.indexOf('const bearer=request.headers.get("authorization")');
  const assertionCheck = route.indexOf("verifyOnboardingAssertion(bearer,secret)");
  const databaseClient = route.indexOf("db=clients()");
  assert.notEqual(guard, -1);
  assert.ok(bodyRead > guard, "host guard must run before parsing an assertion or touching Supabase");
  assert.ok(bearerCheck > bodyRead && assertionCheck > bearerCheck && databaseClient > assertionCheck,
    "signed authorization must still be verified before creating an isolated database client");

  const helpers = await readFile(new URL("../lib/professionalIntroducerOnboarding.server.js", import.meta.url), "utf8");
  const receiverStart = helpers.indexOf("export function introducerInternalRequestHostAllowed");
  const receiverEnd = helpers.indexOf("/** Select only the recipient-facing activation URL", receiverStart);
  const receiverHelper = helpers.slice(receiverStart, receiverEnd);
  assert.doesNotMatch(receiverHelper, /introducerInternalTargetOrigin|ROOT_INTRODUCER_HANDOFF_MODE/);
  assert.match(helpers, /if \(!\[.?preview.?\s*,\s*.?customer.?\].*ROOT_INTRODUCER_HANDOFF_MODE/);
});

