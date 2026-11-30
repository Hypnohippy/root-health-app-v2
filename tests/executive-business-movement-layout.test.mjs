import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildExecutiveBusinessMovement } from "../lib/rootExecutiveBusinessMovement.js";

test("reported business changes retain direction and actual values", () => {
 const result=buildExecutiveBusinessMovement([
  {key:"sickness_days",label:"Sickness days",previous:122,current:110},
  {key:"overtime_hours",label:"Overtime hours",previous:505,current:480},
  {key:"agency_spend",label:"Agency spend",previous:16900,current:16900},
 ]);
 assert.equal(result[0].movement,"−12");
 assert.equal(result[0].direction,"down");
 assert.equal(result[1].movement,"−25");
 assert.equal(result[2].status,"No recorded change");
 assert.equal(result[2].current,"£16,900");
});
test("absence of business data is never treated as a measured zero", () => {
 const [row]=buildExecutiveBusinessMovement([{key:"sickness_days",label:"Sickness days",previous:122,current:null}]);
 assert.equal(row.current,"—");
 assert.equal(row.direction,"unavailable");
});
test("the report references the authorised aggregate rather than invented measures",()=>{
 const page=readFileSync(new URL("../app/executive-review/page.js",import.meta.url),"utf8");
 const table=readFileSync(new URL("../components/ExecutiveBusinessEvidence.js",import.meta.url),"utf8");
 assert.match(page,/ExecutiveBusinessEvidence measures=\{snapshot\.organisationLearning\?\.measures \|\| \[\]\}/);
 assert.match(page,/\.root-report-body/);
 assert.match(page,/overflow: visible !important/);
 assert.match(table,/not attributed to/);
 assert.doesNotMatch(table,/\bfetch\s*\(/);
});
