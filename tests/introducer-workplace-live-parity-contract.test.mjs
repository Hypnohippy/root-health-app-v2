import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [nav,preview,workshop]=await Promise.all([
 "components/Nav.js",
 "app/introducer/workplace-overview/page.js",
 "app/presentation-support/page.js",
].map(at));
const liveHeadings=["Dashboard","Organisation Learning","Structure & People","Ask Root","Executive Review","Interventions","Pricing"];
test("The introducer Workplace menu matches the live customer menu: no extra top-level product",()=>{
 const section=nav.split("const workplaceLinks = [")[1].split("const links =")[0];
 const labels=[...section.matchAll(/label:\s*"([^"]+)"/g)].map(m=>m[1]).filter((v,i,a)=>a.indexOf(v)===i);
 assert.deepEqual(labels,liveHeadings);
 assert.doesNotMatch(section,/Launch Kit/);
 assert.match(section,/identity\?\.introducerDemo\?\.employerAdminAvailable === true/);
 assert.match(section,/activeWorkplaceMembership\?\.role === "organisation_admin"/);
});
test("The Interventions overview never links to the unrelated Launch Kit",()=>{
 assert.doesNotMatch(preview,/link:\s*"\/launch-kit"/);
 assert.doesNotMatch(preview,/Open the fictional Launch Kit/);
 assert.match(preview,/link:\s*"\/executive-review"/);
});
test("Fictional intervention has all live proposal choices and no real send",()=>{
 for(const option of [
  "Employees","Managers","Leadership Team","Employees and Managers",
  "30 minutes","45 minutes","60 minutes","To be agreed",
  "Self-delivery pack","Bespoke presentation development","Presentation development and delivery",
  "Online","In person"
 ]){
  assert.ok(workshop.includes(option), "Option missing from live workshop: "+option);
  assert.ok(preview.includes(option), "Option missing from demo: "+option);
 }
 for(const label of ["Preferred duration","Support option","Delivery format","Location (if in person)","Contact name","Work email","Phone number (optional)","Additional notes","I would like to discuss this proposal with a specialist"]){
  assert.ok(workshop.includes(label));
  assert.ok(preview.includes(label));
 }
 assert.doesNotMatch(preview,/formspree\.io|Submit Proposal Request|roothealthops\.com\/api\/proposal-requests/);
 assert.match(preview,/Preview Workshop Proposal — no request sent/);
});
