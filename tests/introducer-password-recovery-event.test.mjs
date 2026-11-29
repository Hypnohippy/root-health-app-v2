import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../app/reset-password/page.js", import.meta.url), "utf8");

test("callback evidence is captured before lazy Supabase auth initializes and consumes the hash", () => {
  const snapshot = page.indexOf('const hashParams = new URLSearchParams(window.location.hash');
  const subscribe = page.indexOf("supabase.auth.onAuthStateChange(");
  assert.ok(snapshot > 0 && subscribe > snapshot);
  assert.match(page, /const callbackAccessToken = hashParams\.get\("access_token"\)/);
  assert.match(page, /Boolean\(callbackAccessToken && hashParams\.get\("refresh_token"\)\)/);
});

test("invitation SIGNED_IN requires the exact URL callback access token", () => {
  assert.match(page, /session\?\.access_token === callbackAccessToken/);
  assert.match(page, /event === "SIGNED_IN" \|\| event === "INITIAL_SESSION"/);
  assert.match(page, /matchesCallbackSession\(session\)/);
  assert.match(page, /acceptCallback\(callbackType\)/);
});

test("recovery event remains explicit; an ordinary preexisting session cannot enable password form", () => {
  assert.match(page, /event === "PASSWORD_RECOVERY"/);
  assert.match(page, /acceptCallback\("recovery"\)/);
  assert.match(page, /if \(matchesCallbackSession\(session\)\)/);
  assert.match(page, /setCheckingLink\(false\)/);
});

test("only fixed introducer return path can attempt signed server-side completion", () => {
  assert.match(page, /next === "\/introducer" \? "\?next=%2Fintroducer" : ""/);
  assert.match(page, /supabase\.auth\.updateUser\(\{ password \}\)/);
  assert.match(page, /returnToIntroducer && \(linkType === "invite" \|\| linkType === "recovery"\)/);
  assert.match(page, /fetch\("\/api\/introducer\/activation\/complete"/);
});
