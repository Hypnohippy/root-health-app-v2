import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../app/org-insights/page.js",import.meta.url),"utf8");
const identity=await readFile(new URL("../lib/rootIdentity.js",import.meta.url),"utf8");

test("reuse the same live dashboard cards, only for a server-verified fictional admin grant",()=>{
 assert.match(page,/identity\.introducerDemo\?\.employerAdminAvailable === true/);
 assert.match(page,/identity\.introducerDemo\.organisationId === membership\.organisation_id/);
 assert.match(page,/membership\.isIntroducerDemo === true/);
 assert.match(page,/\(currentMembership\?\.role === "organisation_admin" \|\| demoAdminPreview\) && \(/);
 assert.match(page,/Global HR Network/);
 assert.match(page,/Organisation Structure/);
 assert.match(page,/Organisation Admin · fictional preview/);
 assert.match(identity,/role: "hr_admin"/);
});
test("demo preview never enables real org admin mutation controls",()=>{
 assert.match(page,/disabled=\{demoAdminPreview \|\| creatingOrganisationUnit\}/);
 assert.match(page,/primaryDisabled=\{demoAdminPreview \|\| !selectedOrganisationUnit\?\.id\}/);
 assert.match(page,/if \(demoAdminPreview\) \{\s*setOrganisationUnitError/);
 assert.match(page,/if \(demoAdminPreview \|\| currentMembership\?\.isIntroducerDemo\) return;/);
 assert.equal((page.match(/\{currentMembership\?\.role ===\s*"organisation_admin" && \(/g)||[]).length,2,"real HR invite and ownership-transfer must remain actual-role gated");
});
test("existing live dashboard remains wired to the protected aggregate, without duplicating cards",()=>{
 assert.match(page,/\/api\/organisation\/insights\?organisationId=/);
 assert.match(page,/setOrganisationSnapshot\(aggregate\.snapshot\)/);
 assert.match(page,/organisationLearning\?\.latestReview/);
});
