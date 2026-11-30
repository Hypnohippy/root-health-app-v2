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
test("fictional employee reflection is optional, includes nonattendance and stays in-memory",()=>{
 assert.match(source,/Have you put anything/);
 assert.match(source,/I didn't attend/);
 assert.match(source,/Skip/);
 assert.match(source,/Nothing was submitted or saved/);
 assert.match(source,/setReflection/);
});
test("demo marks a non-delivered intervention inconclusive",()=>{
 assert.match(source,/deliveryStatus==="not_delivered"/);
 assert.match(source,/status:"inconclusive"/);
 assert.match(source,/No session was delivered/);
});
