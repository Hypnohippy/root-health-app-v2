import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const coach=await readFile(new URL("../app/coach/page.js",import.meta.url),"utf8");
test("voice startup failure displays a defined error message without crashing the page",()=>{
 const start=coach.indexOf("const startVoiceSession = async () => {");
 const end=coach.indexOf("const stopVoiceSession",start);
 assert.ok(start>=0&&end>start,"Voice flow exists");
 const voice=coach.slice(start,end);
 assert.match(voice,/} catch \(error\) \{\s*console\.error\("VOICE SESSION ERROR:", error\);\s*const introMessage/);
 assert.match(voice,/setVoiceTimeNotice\(introMessage\)/);
 assert.match(voice,/content: introMessage/);
 assert.match(voice,/sender\.track\?\.stop\(\)/);
 assert.doesNotMatch(voice,/const introMessage[\s\S]*?Voice session started[\s\S]*?} catch \(error\)/);
});