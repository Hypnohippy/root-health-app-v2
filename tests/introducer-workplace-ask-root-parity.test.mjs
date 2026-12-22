import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const read=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [route,ui,migration,auth,privacy] = await Promise.all([
 "app/api/introducer/workplace-ask-root/route.js",
 "app/introducer/workplace-overview/page.js",
 "supabase/migrations/20261129140500_introducer_workplace_ask_root_shared_budget.sql",
 "lib/professionalIntroducerDemoAuth.server.js",
 "lib/organisationInsightsServer.js",
].map(read));

const api=route+await read("lib/demoEmployerEvidence.server.js");
test("AI request authorises actual named introducer and uses only their mapped fake employer",()=>{
 assert.match(api,/isIntroducerDeployment\(process\.env\)/);
 assert.match(api,/authorizeProfessionalIntroducer\(\{ request \}\)/);
 assert.match(api,/access\.grant\.demoOrganisationId/);
 assert.match(api,/handleOrganisationInsights\(safeRequest\)/);
 assert.match(api,/payload\?\.organisationId !== access\.grant\.demoOrganisationId/);
 assert.match(auth,/organisationResult\.data\?\.status !== "demo"/);
});
test("Strict protected model input, bounded prompts and no raw profile evidence",()=>{
 assert.match(api,/function approvedEvidence\(snapshot, organisationName\)/);
 assert.match(api,/baselineSuppressed/);
 assert.match(api,/outcomeSuppressed/);
 assert.match(api,/max_completion_tokens: 700/);
 assert.match(api,/question\.length > 1000/);
 assert.match(api,/\.slice\(-6\)/);
 assert.match(privacy,/protectOrganisationSnapshot\(snapshot, mindEntries/);
 assert.doesNotMatch(api,/\.from\("organisation_members"\)/);
 assert.doesNotMatch(api,/\.from\("journal_entries"\)/);
 assert.doesNotMatch(api,/\.from\("wellbeing_assessments"\)/);
 assert.doesNotMatch(api,/includeMembers=true/);
});
test("Ask Root provider use shares budget locks and private permissions",()=>{
 assert.match(api,/beginIntroducerPlaybookAi\(\{ request, kind: "workplace_ask_root" \}\)/);
 assert.match(api,/finishIntroducerPlaybookAi\(reservation, providerSucceeded\)/);
 assert.match(migration,/pg_advisory_xact_lock\(707052,1\)/);
 assert.match(migration,/workplace_ask_root/);
 assert.match(migration,/else 0\.30 end/);
 assert.match(migration,/v_total \+ v_reserved > v_policy\.monthly_budget_gbp/);
 assert.match(migration,/revoke all on function public\.reserve_professional_introducer_ai_operation/);
});
test("Authorised UI has real form, provider request, and explicit error response",()=>{
 assert.match(ui,/onSubmit=\{askRoot\}/);
 assert.match(ui,/\/api\/introducer\/workplace-ask-root/);
 assert.match(ui,/supabase\.auth\.getSession\(\)/);
 assert.match(ui,/role="alert"/);
 assert.match(ui,/section === "ask-root"/);
});
