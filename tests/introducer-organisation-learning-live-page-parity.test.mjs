import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [page,nav,overview,route,auth]=await Promise.all([
 "app/organisation-learning/page.js","components/Nav.js",
 "app/introducer/workplace-overview/page.js",
 "app/api/introducer/organisation-learning/route.js",
 "lib/professionalIntroducerDemoAuth.server.js",
].map(at));
test("The real Organisation Learning page is the only menu destination",()=>{
 assert.match(nav,/href: "\/organisation-learning", label: "Organisation Learning"/);
 assert.doesNotMatch(nav,/href: "\/introducer\/workplace-overview\?section=organisation-learning", label: "Organisation Learning"/);
 assert.match(overview,/window\.location\.replace\("\/organisation-learning"\)/);
});
test("Live component retains original upload and intelligence workflow",()=>{
 for(const marker of [
  'const XLSX = await import("xlsx")', 'buildOrganisationIntelligence({',
  'processSpreadsheetFile(file)', 'applyDetectedMeasures',
  'spreadsheetPreviewRows', 'selectedEvents', 'selectedInitiatives',
  'copyPreviousMeasures', 'confidence', 'Learning timeline',
  'Update Organisation Picture'
 ]) assert.ok(page.includes(marker),marker);
});
test("Verified grant uses isolated read and readback after POST, not customer membership insert",()=>{
 assert.match(page,/verifiedIdentity\?\.introducerDemo\?\.enabled === true/);
 assert.match(page,/verifiedIdentity\.introducerDemo\.organisationId ===/);
 assert.match(page,/fetch\("\/api\/introducer\/organisation-learning"/);
 assert.match(page,/membership\?\.isIntroducerDemo === true/);
 assert.match(page,/saved\.saved !== true/);
 assert.match(page,/readback\.reviews\.some\(\(entry\) => entry\.id === saved\.review\.id\)/);
 assert.match(page,/if \(!membership\?\.isIntroducerDemo\) setReviewHistory/);
});
test("Save server controls organisation id, user id and deployment mode",()=>{
 assert.match(route,/if \(!isIntroducerDeployment\(process\.env\)\)/);
 assert.match(route,/authorizeProfessionalIntroducer/);
 assert.match(route,/organisation_id: access\.grant\.demoOrganisationId/);
 assert.match(route,/created_by: access\.userId/);
 assert.match(route,/created_by\.is\.null,created_by\.eq\.\$\{access\.userId\}/);
 assert.match(route,/root_reflection,confidence_label,created_at/);
 assert.match(auth,/memberKeys\.size < 5/);
});
