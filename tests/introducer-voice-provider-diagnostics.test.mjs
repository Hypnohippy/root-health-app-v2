import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const coach=await readFile(new URL("../app/coach/page.js",import.meta.url),"utf8");
const route=await readFile(new URL("../app/api/realtime-session/route.js",import.meta.url),"utf8");
test("Voice session success/failure does not force the chat to scroll away from its controls",()=>{
 const i=coach.indexOf("const startVoiceSession = async () => {");
 const j=coach.indexOf("const stopVoiceSession",i);
 assert.ok(i>=0&&j>i);
 const flow=coach.slice(i,j);
 assert.match(flow,/setVoiceTimeNotice\(introMessage\)/);
 assert.doesNotMatch(flow,/content: "Voice session started/);
 assert.doesNotMatch(flow,/content: introMessage/);
});
test("Rejected realtime calls expose only allowlisted provider metadata",()=>{
 assert.match(route,/INTRODUCER_REALTIME_PROVIDER_REJECTED/);
 assert.match(route,/status: response.status, code: providerCode, param: providerParam/);
 assert.match(route,/providerError\?\.error\?\.code/);
 assert.match(route,/providerError\?\.error\?\.param/);
 assert.match(route,/markRealtimeCallCreationFailed/);
 assert.doesNotMatch(route,/console\.error\([^\n]*providerError/);
});