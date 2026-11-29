import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [server,learning,dashboard]=await Promise.all([
 "lib/organisationInsightsServer.js",
 "app/api/introducer/organisation-learning/route.js",
 "app/org-insights/page.js",
].map(at));

test("The dashboard uses privacy-protected aggregates, never raw personal records",()=>{
 assert.match(dashboard,/\/api\/organisation\/insights\?organisationId=/);
 assert.match(server,/protectOrganisationSnapshot\(snapshot, mindEntries/);
 assert.match(server,/baselineSuppressed/);
 assert.match(server,/outcomeSuppressed/);
 assert.match(server,/themeCounts = baselineSuppressed/);
 assert.match(server,/thresholdedCategories/);
});

test("Shared fictional baseline and owner-authored business reviews are visible only in isolated preview",()=>{
 assert.match(server,/if \(introducerMode\)/);
 assert.match(server,/created_by\.is\.null,created_by\.eq\.\$\{user\.id\}/);
 assert.match(learning,/created_by\.is\.null,created_by\.eq\.\$\{access\.userId\}/);
 assert.match(learning,/if \(!isIntroducerDeployment\(process\.env\)\)/);
 assert.match(learning,/created_by: access\.userId/);
});

test("Every major customer dashboard panel is preserved in the demo JSX",()=>{
 for(const heading of [
   "Global HR Network","HR Action Centre","Workforce Participation",
   "Organisation Intelligence","Latest business measures","Current wellbeing load",
   "What Root noticed","Most used tools","Executive Overview",
   "Current organisational picture","Immediate opportunities","Recommended priorities"
 ]) assert.ok(dashboard.includes(heading),heading+" missing");
});
