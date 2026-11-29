import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../app/api/internal/introducer-onboarding/route.js", import.meta.url), "utf8");

test("signed replacement allows Preview record absence after Root verified expired invite", () => {
  assert.match(route, /if\(body\.action==="prepare" \|\| body\.action==="replace"\)/);
  assert.match(route, /const replacement=body\.action==="replace" \? \(existing \? replacementDisposition\(existing,\{requestId:assertion\.requestId\}\) : "begin"\) : null;/);
  assert.match(route, /if\(body\.action==="replace" && existing && !replacementRetry\)/);
  assert.match(route, /if\(existing\) \{[\s\S]*?\.update\(rowValues\)[\s\S]*?\} else \{[\s\S]*?\.insert\(rowValues\)/);
});

test("replacement still requires signed Root assertion and an identity preflight", () => {
  assert.match(route, /verifyOnboardingAssertion\(bearer,secret\)/);
  assert.match(route, /if\(!assertion \|\| assertion\.action!==body\.action/);
  assert.match(route, /if\(body\.action==="replace" && replacement==="reject"\)/);
  assert.match(route, /if\(userPage\.users\.some\(user=>user\.email\?\.toLowerCase\(\)===assertion\.recipientEmail\)\)/);
});
