import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const source=readFileSync(new URL("../app/intervention-review/page.js",import.meta.url),"utf8");
test("fictional delivery offers all responsible delivery options, no writes",()=>{
 for(const marker of ["Online","In person","Company's own team","Root Health / external presenter","Fictional attendance","Partially delivered","Not delivered"])
   assert.ok(source.includes(marker),marker);
 assert.match(source,/nothing is saved or sent/);
 assert.doesNotMatch(source,/fetch\(|\.insert\(|\.upsert\(|\.rpc\(|supabase/);
});
test("admin demonstration shows attendance and aggregate feedback instead of simulated employee answers",()=>{
 for(const marker of [
   "How many attendees found it useful", "How many would use this knowledge in the future",
   "How many felt it was not for them", "How many were unsure",
   "No response", "Response rate", "Post-workshop feedback summary",
 ]) assert.ok(source.includes(marker),marker);
 assert.doesNotMatch(source,/Preview the one-touch question|Have you put anything from the recent Recovery/);
 assert.match(source,/totalFeedback>attendanceNumber/);
 assert.match(source,/attendanceNumber-totalFeedback/);
 assert.match(source,/Entries remain on this page until refresh/);
 assert.match(source,/response rate is not a success score/);
});
test("demo marks a non-delivered intervention inconclusive",()=>{
 assert.match(source,/deliveryStatus==="not_delivered"/);
 assert.match(source,/status:"inconclusive"/);
 assert.match(source,/No session was delivered/);
});
