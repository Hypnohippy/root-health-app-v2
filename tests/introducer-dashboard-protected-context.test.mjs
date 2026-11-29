import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [page,server,identity]=await Promise.all([
 "app/org-insights/page.js",
 "lib/organisationInsightsServer.js",
 "lib/rootIdentity.js",
].map(at));
test("Introducer dashboard uses the same protected employer snapshot, never the customer RPC",()=>{
 assert.match(page,/if \(!verifiedDemoAdmin\) \{\s*setOrganisation\(await withWorkforceContext\(supabase, org\)\)/);
 assert.match(page,/aggregate\.demoWorkforceContext/);
 assert.match(page,/setOrganisation\(\{\s*\.\.\.aggregate\.organisation,\s*workforceContext: aggregate\.demoWorkforceContext/);
 assert.match(page,/setOrganisationSnapshot\(aggregate\.snapshot\)/);
 assert.match(page,/finally \{\s*setLoading\(false\)/);
});
test("Synthetic admin is a presentation-only preview, never a customer membership",()=>{
 assert.match(server,/if \(introducerMode && verifiedDemoGrantId\)/);
 assert.match(server,/id: `fictional-admin:\$\{verifiedDemoGrantId\}`/);
 assert.match(server,/name: "Fictional Organisation Admin"/);
 assert.match(server,/role: "organisation_admin"/);
 assert.match(server,/demoWorkforceContext: workforceContext/);
 assert.match(server,/\(includeMembers \? \{ members: safeMembers \} : \{\}\)/);
 assert.match(identity,/role: "hr_admin"/);
 assert.doesNotMatch(server,/\.insert\(/);
});
test("Original live Root customer path remains unchanged",()=>{
 assert.match(page,/if \(!verifiedDemoAdmin\)/);
 assert.match(server,/if \(introducerMode\)/);
 assert.match(server,/loadWorkforceContext\(userClient, organisationId\)/);
 assert.match(page,/currentMembership\?\.role ===\s*"organisation_admin" && \(/);
});
