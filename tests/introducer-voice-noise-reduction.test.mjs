import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const api=await readFile(new URL("../app/api/realtime-session/route.js",import.meta.url),"utf8");
const coach=await readFile(new URL("../app/coach/page.js",import.meta.url),"utf8");
test("Introducer only: far-field noise filtering and conservative speech threshold",()=>{
  assert.match(api,/access\.mode === "introducer" \? \{/);
  assert.match(api,/noise_reduction: \{ type: "far_field", strength: 1 \}/);
  assert.match(api,/threshold: access\.mode === "introducer" \? 0\.9 : 0\.82/);
  assert.match(api,/interrupt_response: false/);
  assert.match(api,/create_response: false/);
});
test("Introducer microphone avoids auto-gain amplification without changing normal Root",()=>{
  assert.match(coach,/audio: identity\?\.introducerDemo\?\.enabled === true\s*\? \{ echoCancellation: true, noiseSuppression: true, autoGainControl: false \}\s*: true/);
  assert.match(coach,/if \(!voiceResponseInProgressRef\.current\) setVoiceState\("listening"\)/);
});
