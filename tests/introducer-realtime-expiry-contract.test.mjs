import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const route = await readFile(new URL("../app/api/realtime-session/route.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../lib/introducerRealtimeTermination.server.js", import.meta.url), "utf8");

test("Realtime call session does not send unsupported expiry parameter", () => {
  const start = route.indexOf('form.append(\n      "session"');
  const end = route.indexOf('const response = await fetch("https://api.openai.com/v1/realtime/calls"', start);
  assert.ok(start >= 0 && end > start);
  const payload = route.slice(start, end);
  assert.doesNotMatch(payload, /expires_at\s*:/);
  assert.match(payload, /model: "gpt-realtime"/);
});
test("Introducer session duration is reserved, tracked and independently terminated", () => {
  assert.match(route, /introducerReservation\.maxSessionSeconds/);
  assert.match(route, /immediatelyHangupRealtimeCall/);
  assert.match(route, /hangupRealtimeCall/);
  assert.match(worker, /claim_due_professional_introducer_voice_terminations/);
  assert.match(worker, /\/hangup/);
});
