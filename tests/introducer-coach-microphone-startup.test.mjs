import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const coach=await readFile(new URL("../app/coach/page.js",import.meta.url),"utf8");
const start=coach.indexOf("const startVoiceSession = async () => {");
const end=coach.indexOf("const stopVoiceSession",start);
const flow=coach.slice(start,end);
test("Voice asks for microphone before reserving paid provider time and times out blocked permission",()=>{
 assert.ok(start>=0&&end>start);
 assert.ok(flow.indexOf("getUserMedia({ audio: true })")>=0);
 assert.ok(flow.indexOf("getUserMedia({ audio: true })")<flow.indexOf('fetch("/api/realtime-session"'));
 assert.match(flow,/microphoneTimedOut = true/);
 assert.match(flow,/stream\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/);
 assert.match(flow,/}, 12000\)/);
 assert.match(flow,/Microphone permission did not complete/);
 assert.match(flow,/Microphone ready\. Requesting the Root Voice session/);
 assert.match(flow,/Root Voice accepted the connection\. Connecting audio/);
});
test("Open voice data channel clears transient status and enters listening state",()=>{
 assert.ok(flow.includes('dc.onopen = () => {'));
 assert.ok(flow.includes('setVoiceTimeNotice("");'));
 assert.ok(flow.includes('setVoiceState("listening");'));
});
