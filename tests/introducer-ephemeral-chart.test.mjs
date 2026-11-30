import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildConfirmedWorkforcePlan } from "../lib/workforceImportApply.js";

test("demo chart changes are local-only and refreshing reads original seed from API",()=>{
 const page=readFileSync(new URL("../app/organisation-structure/page.js",import.meta.url),"utf8");
 const server=readFileSync(new URL("../lib/introducerOrganisationAdmin.server.js",import.meta.url),"utf8");
 const clientBranch=page.slice(page.indexOf("async function createOrganisationUnit()"),page.indexOf("const { data: { user }, error: userError }"));
 assert.match(clientBranch,/if \(introducerAdmin\)/);
 assert.match(clientBranch,/demo-local-/);
 assert.match(clientBranch,/setUnits\(\(current\) =>/);
 assert.doesNotMatch(clientBranch,/fetch\(|\.insert\(|\.rpc\(/);
 assert.match(server,/if \(action\.type === "unit.create"\)/);
 assert.match(server,/throw new IntroducerOrganisationAdminError/);
 assert.match(page,/setUnits\(data\.units \|\| \[\]\)/);
});
test("real workbook hierarchy can create Sales department with Sales SW child",()=>{
 const plan=buildConfirmedWorkforcePlan({
  canonicalRows:[{source_row:2,name:"Example Employee",email:"sample@example.org",employee_id:"123",department:"Sales",team:"Sales SW",location:"Bristol"}],
  validation:{issues:[]},hierarchyFields:["department","team","location"],
  existingUnits:[],existingPeople:[],existingMembers:[],
 });
 assert.deepEqual(plan.units.map(unit=>unit.name),["Sales","Sales SW","Bristol"]);
 assert.equal(plan.units[1].parentKey,plan.units[0].key);
 assert.equal(plan.units[2].parentKey,plan.units[1].key);
});
