import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const route = await readFile(new URL("../app/api/introducer/voice-session/end/route.js", import.meta.url), "utf8");
const coach = await readFile(new URL("../app/coach/page.js", import.meta.url), "utf8");
test("Explicit provider hangup is available only in Preview to authenticated grant owner", () => {
  assert.match(route,/isIntroducerDeployment\(process\.env\)/);
  assert.match(route,/authorizeRealtimeSession\(\{ request \}\)/);
  assert.match(route,/access\.mode !== "introducer"/);
  assert.match(route,/\.eq\("id", reservationId\)\.eq\("user_id", access\.user\.id\)\.eq\("grant_id", access\.grant\.id\)/);
  assert.match(route,/immediatelyHangupRealtimeCall/);
  assert.match(route,/if \(!result\.terminated\)/);
});
test("Coach does not clear a server session only by closing local audio", () => {
  const start = coach.indexOf("const stopVoiceSession = async () => {");
  const end = coach.indexOf("const latestSignal",start);
  assert.ok(start >= 0 && end > start);
  const flow = coach.slice(start,end);
  assert.match(flow,/const endingReservationId = voiceReservationRef\.current/);
  assert.match(flow,/const endingAccessToken = voiceAccessTokenRef\.current/);
  assert.match(flow,/fetch\("\/api\/introducer\/voice-session\/end"/);
  assert.match(flow,/setVoiceTimeNotice\("The previous Voice session is still closing/);
  assert.match(flow,/setVoiceState\("ready"\)/);
});
