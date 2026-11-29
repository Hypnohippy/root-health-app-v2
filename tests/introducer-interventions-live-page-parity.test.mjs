import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getRootDestination } from "../lib/rootNavigator.js";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [page,nav,overview]=await Promise.all([
 "app/presentation-support/page.js",
 "components/Nav.js",
 "app/introducer/workplace-overview/page.js",
].map(at));
const orgId="7e700070-0070-4070-8070-000000000070";
const identity={
 introducerDemo:{enabled:true,employerAdminAvailable:true,organisationId:orgId},
 workplace:{activeOrganisation:{organisation_id:orgId,role:"hr_admin",isIntroducerDemo:true}},
 capabilities:{canUseWorkplace:true,canUsePersonal:true},activeExperience:"workplace",
};
test("Genuine live interventions screen is now the introducer route",()=>{
 assert.match(nav,/href: "\/presentation-support", label: "Interventions"/);
 assert.doesNotMatch(nav,/href: "\/introducer\/workplace-overview\?section=interventions", label: "Interventions"/);
 assert.match(overview,/window\.location\.replace\("\/presentation-support"\)/);
 assert.equal(getRootDestination(identity,"/presentation-support"),null);
 assert.equal(getRootDestination({...identity,introducerDemo:{...identity.introducerDemo,employerAdminAvailable:false}},"/presentation-support"),"/org-insights");
 assert.equal(getRootDestination({...identity,introducerDemo:{...identity.introducerDemo,organisationId:"different"}},"/presentation-support"),"/org-insights");
});
test("Original live page fields and copy are unchanged",()=>{
 for(const marker of ["Recovery & Resilience Workshop","Expected Outcomes","Improved recovery awareness","Reduced burnout risk",
   "Request Workshop Proposal","Self-delivery pack","Bespoke presentation development",
   "Presentation development and delivery","Contact name","Work email","Preferred duration","Delivery format"])assert.ok(page.includes(marker),marker);
});
test("No demo submission reaches live proposal services",()=>{
 assert.match(page,/if \(previewMode === "fictional"\) \{\s*\/\/ Local-only preview;[\s\S]*?setSubmitted\(true\);\s*return;/);
 assert.match(page,/previewMode === "blocked"/);
 assert.match(page,/previewMode === "checking"/);
 assert.match(page,/fetch\("\/api\/introducer\/access"/);
 assert.match(page,/Preview Proposal — no request sent/);
 assert.match(page,/No proposal has been submitted and nobody will be contacted/);
 assert.match(page,/response\.status === 404 && !isDemoHost/);
 assert.match(page,/https:\/\/roothealthops\.com\/api\/proposal-requests/);
 assert.match(page,/https:\/\/formspree\.io\/f\/xkgvgnkw/);
});
