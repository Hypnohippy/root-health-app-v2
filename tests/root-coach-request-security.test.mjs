import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  MAX_ROOT_COACH_REQUEST_BYTES,
  RootCoachRequestError,
  readLimitedRootCoachBody,
  requireRootCoachOwner,
} from "../lib/rootCoachRequestSecurity.js";

function request({ token = "token", body = "{}", contentLength } = {}) {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (contentLength !== undefined) headers.set("content-length", String(contentLength));
  return new Request("https://roothealth.app/api/root-coach", { method: "POST", headers, body });
}

function client({ user = { id: "user-a" }, profileKey = "profile-a", authError = null, profileError = null } = {}) {
  const filters = [];
  return {
    auth: { getUser: async () => ({ data: { user }, error: authError }) },
    from(table) {
      assert.equal(table, "profiles");
      const query = {
        select() { return this; },
        eq(column, value) { filters.push([column, value]); return this; },
        maybeSingle: async () => ({ data: profileKey ? { profile_key: profileKey } : null, error: profileError }),
      };
      return query;
    },
    filters,
  };
}

test("Root Coach accepts only a bearer session mapped to the requested user's own profile", async () => {
  const supabase = client();
  const result = await requireRootCoachOwner({
    request: request(), profileKey: "profile-a", createClientForToken: async () => supabase,
  });
  assert.equal(result.user.id, "user-a");
  assert.deepEqual(supabase.filters, [["user_id", "user-a"]]);
});

test("Root Coach rejects missing authentication, invalid sessions and cross-user profiles", async () => {
  await assert.rejects(
    requireRootCoachOwner({ request: request({ token: "" }), profileKey: "profile-a", createClientForToken: async () => client() }),
    (error) => error instanceof RootCoachRequestError && error.status === 401,
  );
  await assert.rejects(
    requireRootCoachOwner({ request: request(), profileKey: "profile-a", createClientForToken: async () => client({ user: null, authError: new Error("invalid") }) }),
    (error) => error.status === 401,
  );
  await assert.rejects(
    requireRootCoachOwner({ request: request(), profileKey: "profile-b", createClientForToken: async () => client() }),
    (error) => error.status === 403,
  );
});

test("Root Coach rejects malformed and oversized bodies, including streamed bodies without a length", async () => {
  await assert.rejects(readLimitedRootCoachBody(request({ body: "{" })), (error) => error.status === 400);
  await assert.rejects(
    readLimitedRootCoachBody(request({ body: "{}", contentLength: MAX_ROOT_COACH_REQUEST_BYTES + 1 })),
    (error) => error.status === 413,
  );
  const oversized = new Request("https://roothealth.app/api/root-coach", {
    method: "POST",
    body: "x".repeat(MAX_ROOT_COACH_REQUEST_BYTES + 1),
  });
  await assert.rejects(readLimitedRootCoachBody(oversized), (error) => error.status === 413);
});

test("the browser sends its existing Supabase session and the server authenticates before provider access", async () => {
  const page = await readFile(new URL("../app/coach/page.js", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/root-coach/route.js", import.meta.url), "utf8");
  assert.match(page, /Authorization: `Bearer \$\{rootCoachAccessToken\}`/);
  assert.match(route, /readLimitedRootCoachBody\(req\)[\s\S]*?requireRootCoachOwner/);
  assert.ok(route.indexOf("requireRootCoachOwner") < route.indexOf("https://api.openai.com"));
});
