import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mergeWorkforceSheets } from "../lib/workforceWorkbookSheets.js";
import { buildSourceColumns, proposeWorkforceMappings, buildWorkforcePreview } from "../lib/workforceImportPreview.js";

test("different department and site headings in two sheets combine into a single reviewed workforce", () => {
  const sheets = [
    { name:"Office A", headers:["Full Name","Work Email","Dept","Office"], rows:[["Amy Example","amy@example.org","Operations","London"]] },
    { name:"Office B", headers:["Employee Name","Business Email","Department","Work Location"], rows:[["Ben Example","ben@example.org","Support","Leeds"]] },
  ];
  const result = mergeWorkforceSheets(sheets, ["Office A","Office B"]);
  assert.equal(result.rows.length,2);
  const columns = buildSourceColumns(result.headings,result.rows);
  const mappings = proposeWorkforceMappings(columns);
  const mapped = Object.values(mappings).map(x=>x.field);
  for (const required of ["name","email","department","location"]) assert.ok(mapped.includes(required), required);
  const preview=buildWorkforcePreview({rows:result.rows,columns,mappings});
  assert.equal(preview.summary.people,2);
  assert.equal(preview.summary.departments,2);
  assert.equal(preview.summary.locations,2);
});
test("unselected tabs are excluded and extra columns do not generate accounts", () => {
  const sheets = [
    {name:"Staff",headers:["Name","Email","Department"],rows:[["A Person","a@corp.example","Operations"]]},
    {name:"Unrelated",headers:["Private Notes","Payroll Data"],rows:[["Not for Root","123"]]},
  ];
  const result=mergeWorkforceSheets(sheets,["Staff"]);
  assert.equal(result.rows.length,1);
  assert.ok(!result.headings.some(x=>x.includes("Payroll")));
});
test("manual roster API requires authenticated explicit organisation admin and doesn't create accounts",()=>{
  const api=readFileSync(new URL("../app/api/organisation/workforce-people/route.js",import.meta.url),"utf8");
  assert.match(api,/requireOrganisationAdmin/);
  assert.match(api,/\.eq\("organisation_id", organisationId\)/);
  assert.match(api,/organisation_people/);
  assert.match(api,/business_email: email \|\| null/);
  assert.match(api,/created_by: access\.user\.id/);
  assert.match(api,/account_created: false/);
  assert.doesNotMatch(api,/auth\.admin\.createUser|sendMail\(/);
});
test("HR reviews eligible invitation recipients and caps explicit sending at 100",()=>{
  const page=readFileSync(new URL("../app/organisation-structure/page.js",import.meta.url),"utf8");
  assert.match(page,/p_eligible_only: true/);
  assert.match(page,/p_status: "not_invited"/);
  assert.match(page,/ids: ids\.slice\(0, 100\)/);
  assert.match(page,/bulkConfirmed/);
  assert.match(page,/chunk = bulkPlan\.ids\.slice\(index, index \+ 50\)/);
  assert.match(page,/Delivery uncertain/);
  assert.match(page,/Save employee record/);
});
test("workforce workbook provides selectable sheets and existing final-review server gate",()=>{
  const client=readFileSync(new URL("../components/workplace/WorkforceImportPreview.js",import.meta.url),"utf8");
  const api=readFileSync(new URL("../app/api/organisation/workforce-import/route.js",import.meta.url),"utf8");
  assert.match(client,/changeSelectedSheets/);
  assert.match(client,/mergeWorkforceSheets/);
  assert.match(client,/Review final organisation changes/);
  assert.match(api,/expected_plan_fingerprint/);
  assert.match(api,/requireOrganisationAdmin/);
});
