import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const nav=await readFile(new URL("../components/Nav.js",import.meta.url),"utf8");
const overview=await readFile(new URL("../app/introducer/workplace-overview/page.js",import.meta.url),"utf8");
const restrictions=await readFile(new URL("../lib/introducerRestrictedActions.server.js",import.meta.url),"utf8");

test("missing Workplace menu entries now have safe Introducer Preview destinations",()=>{
  for (const section of ["organisation-learning","ask-root","interventions","pricing"]) {
    assert.ok(nav.includes(`/introducer/workplace-overview?section=${section}`));
    assert.ok(overview.includes(`  "${section}": {`) || section === "interventions" && overview.includes("  interventions: {") || section === "pricing" && overview.includes("  pricing: {"));
  }
  assert.match(nav,/label: "Launch Kit"/);
  assert.match(nav,/label: "Structure & People"/);
  assert.match(nav,/label: "Executive Review"/);
});

test("read-only preview verifies introducer identity before showing content",()=>{
  assert.match(overview,/getRootIdentity\(\)/);
  assert.match(overview,/identity\?\.introducerDemo\?\.enabled === true/);
  assert.match(overview,/identity\?\.capabilities\?\.canUseWorkplace === true/);
  assert.match(overview,/status === "denied"/);
  assert.doesNotMatch(overview,/fetch\([^)]*method:\s*["']POST/);
  assert.doesNotMatch(overview,/api\/organisation-coach/);
});

test("paid routes and live outreach stay gated in Preview",()=>{
  for (const p of ["/api/organisation-coach","/api/hr-voice-session"]) assert.ok(restrictions.includes(`"${p}"`));
  assert.ok(restrictions.includes('["/api/stripe/workplace-checkout", "workplace_subscription"]'));
  assert.ok(restrictions.includes('["/api/organisation/workforce-invitations", "employee_invitation"]'));
});
