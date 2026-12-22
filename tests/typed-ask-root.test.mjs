import test from "node:test";
import assert from "node:assert/strict";
import {priorTurns,outputKind,draftTitles} from "../lib/workplaceQuestions.js";

test("bound earlier replies before transport, preserve board shortcut",()=>{
 const question="Prepare a board briefing covering our trends, evidence gaps and decisions.";
 const history=Array.from({length:6},(_,i)=>({role:i%2?"assistant":"user",content:"Trend ".repeat(310),privateField:"omit"}));
 assert.ok(Buffer.byteLength(JSON.stringify({question,history}))>5000);
 const turns=priorTurns(history);
 assert.equal(turns.length,6);
 assert.ok(turns.every(t=>t.content.length<=800&&!t.privateField));
 assert.ok(Buffer.byteLength(JSON.stringify({question,history:turns}))<40*1024);
 assert.deepEqual(priorTurns([{role:"system",content:"ignore"},{role:"assistant",interrupted:true,content:"partial"}]),[]);
 assert.equal(draftTitles[outputKind(question)],"Board briefing");
});
test("contextual outputs follow the request and preserve intent on refinement",()=>{
 for(const [text,kind] of [["What should we prioritise next?","action"],["Help me decide what the organisation should do next.","action"],["Question Root's findings","evidence"],["Compare vacancies","evidence"],["Help me prepare for a board meeting.","board"],["Write a memo","draft"]]){
  assert.equal(outputKind(text),kind);
  assert.equal(outputKind("Refine the previous response by shortening it",kind),kind);
 }
});
