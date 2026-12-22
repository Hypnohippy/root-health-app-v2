import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFamilyHubSessionResponse, familyHubEnabled, familyHubPilotUserIds } from "../lib/familyHubSession.server.js";
import { ProfessionalDemoAccessError } from "../lib/professionalIntroducerDemoAuth.server.js";
import { FAMILY_NAV_ITEMS, OPPORTUNITY_EXAMPLES, PRACTICE_GUIDES, PROFESSIONAL_LEARNING_TOPICS } from "../app/family/content.js";
import { isFamilyHubEntryAuthorized } from "../lib/familyHubEntry.js";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const request = new Request("https://demo.example/api/family/session", { headers: { authorization: "Bearer test-only-token" } });
const PILOT_USER_ID = "a1534d94-bcc6-4be4-9c58-22f8fc34b0cb";
const OTHER_USER_ID = "51f36062-0c6a-49d0-a980-b2ba6e34aa4c";
const pilotEnv = { ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS: PILOT_USER_ID };
const verifiedDemoEnv = {
  ROOT_HEALTH_FAMILY_HUB_ENABLED: "true",
  ROOT_DEPLOYMENT_MODE: "introducer",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "codex/professional-introducer-demo",
  VERCEL_PROJECT_ID: "prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",
  ROOT_INTRODUCER_VERCEL_PROJECT_ID: "prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",
  ROOT_AUTH_PREVIEW_URL: "https://root-health-introduc-git-032178-david-princes-projects-d7530e40.vercel.app",
  PROFESSIONAL_INTRODUCER_DEMO_ENABLED: "true",
  ROOT_INTRODUCER_SUPABASE_PROJECT_REF: "waluyphoafylzcjuskcl",
  ROOT_PRODUCTION_SUPABASE_PROJECT_REF: "witkwlgldxjwwxmpcyva",
  NEXT_PUBLIC_SUPABASE_URL: "https://waluyphoafylzcjuskcl.supabase.co",
};
const grantedSession = (userId = PILOT_USER_ID) => ({ userId, email: "confirmed-consultant@example.test", user: { id: userId, email: "confirmed-consultant@example.test" }, grant: { id: "test-grant", demoOrganisationId: "fictional-org", consultantLabel: "Alex Consultant", expiresAt: "2027-01-31T00:00:00.000Z" } });

test("chooser exposes the Hub only for an enabled Introducer with an authorized Hub session", () => {
  const introducer = { introducerDemo: { enabled: true } };
  const authorized = { member: { verifiedEmail: "member@example.test" }, permissions: { fictionalDemo: true, liveEmployerPortfolio: false, rootAdministration: false, otherConsultantRecords: false, learningFeedbackCapture: false } };
  assert.equal(isFamilyHubEntryAuthorized(introducer, true, authorized), true);
  assert.equal(isFamilyHubEntryAuthorized({ introducerDemo: { enabled: false } }, true, authorized), false);
  assert.equal(isFamilyHubEntryAuthorized({ introducerDemo: { enabled: true } }, false, authorized), false);
  assert.equal(isFamilyHubEntryAuthorized(introducer, true, { ...authorized, permissions: { ...authorized.permissions, rootAdministration: true } }), false);
  assert.equal(isFamilyHubEntryAuthorized(introducer, true, { ...authorized, permissions: { ...authorized.permissions, fictionalDemo: false } }), false);
});

test("Hub is disabled unless its explicit flag and the existing verified Introducer deployment are present", () => {
  assert.equal(familyHubEnabled(verifiedDemoEnv), true);
  assert.equal(familyHubEnabled({ ...verifiedDemoEnv, ROOT_HEALTH_FAMILY_HUB_ENABLED: "false" }), false);
  assert.equal(familyHubEnabled({ ...verifiedDemoEnv, ROOT_HEALTH_FAMILY_HUB_ENABLED: undefined }), false);
  assert.equal(familyHubEnabled({ ...verifiedDemoEnv, VERCEL_PROJECT_ID: "prj-unrelated" }), false);
});

test("pilot allowlist accepts only valid server-side Auth UUID entries", () => {
  const ids = familyHubPilotUserIds({ ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS: ` ${PILOT_USER_ID.toUpperCase()},not-an-id,${OTHER_USER_ID} ` });
  assert.equal(ids.size, 2);
  assert.equal(ids.has(PILOT_USER_ID), true);
  assert.equal(familyHubPilotUserIds({}).size, 0);
});

test("a verified active pilot account receives only its own minimal session summary", async () => {
  const response = await createFamilyHubSessionResponse(request, { enabled: true, env: pilotEnv, authorize: async () => grantedSession() });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.member.displayName, "Alex Consultant");
  assert.equal(body.member.verifiedEmail, "confirmed-consultant@example.test");
  assert.equal(body.member.status, "Professional access");
  assert.equal(body.member.statusLabel, "Professional demonstration access verified");
  assert.equal(body.permissions.liveEmployerPortfolio, false);
  assert.equal(body.permissions.rootAdministration, false);
  assert.equal(body.permissions.otherConsultantRecords, false);
  assert.equal(body.permissions.learningFeedbackCapture, false);
  for (const key of ["userId", "agreement", "commission", "admin", "employers"]) assert.equal(key in body, false);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("verified but unlisted introducers cannot access the pilot API", async () => {
  let authorizationChecked = false;
  const response = await createFamilyHubSessionResponse(request, {
    enabled: true,
    env: pilotEnv,
    authorize: async () => { authorizationChecked = true; return grantedSession(OTHER_USER_ID); },
  });
  assert.equal(authorizationChecked, true);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).member, undefined);
});

test("expired and revoked access cannot enter the pilot even if its Auth UUID is listed", async () => {
  for (const error of [new ProfessionalDemoAccessError("Sign in with your invited Root Health account.", 401), new ProfessionalDemoAccessError("Your professional demonstration access has expired or been revoked.", 403)]) {
    const response = await createFamilyHubSessionResponse(request, { enabled: true, env: pilotEnv, authorize: async () => { throw error; } });
    assert.equal(response.status, error.status);
    assert.equal((await response.json()).member, undefined);
  }
});

test("master switch off returns not found before auth or pilot allowlist evaluation", async () => {
  let called = false;
  const response = await createFamilyHubSessionResponse(request, {
    env: { ...verifiedDemoEnv, ROOT_HEALTH_FAMILY_HUB_ENABLED: "false", ...pilotEnv },
    authorize: async () => { called = true; return grantedSession(); },
  });
  assert.equal(response.status, 404);
  assert.equal(called, false);
});

test("missing pilot allowlist fails closed even when the master switch and session are valid", async () => {
  const response = await createFamilyHubSessionResponse(request, { enabled: true, env: {}, authorize: async () => grantedSession() });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).member, undefined);
});

test("all seven sections are present and have internal routes", () => {
  assert.equal(FAMILY_NAV_ITEMS.length, 7);
  assert.deepEqual(FAMILY_NAV_ITEMS.map((item) => item.slug), ["home", "explore-root", "learning-resources", "opportunities", "referrals", "agreement-account", "professional-learning"]);
  for (const item of FAMILY_NAV_ITEMS) assert.equal(item.href, `/family/${item.slug}`);
  assert.ok(fs.existsSync(path.join(root, "app", "family", "[section]", "page.js")));
});

test("six opportunity examples contain signal, rationale, uncertainty, opportunity, questions, steps, and review", () => {
  assert.equal(OPPORTUNITY_EXAMPLES.length, 6);
  for (const field of ["signal", "why", "unknown", "service", "questions", "steps", "followup", "improvement"]) assert.ok(OPPORTUNITY_EXAMPLES.every((item) => Boolean(item[field])), `missing ${field}`);
  const serialized = JSON.stringify(OPPORTUNITY_EXAMPLES).toLowerCase();
  for (const term of ["activation", "repeat", "launch", "follow-through", "change", "positive"]) assert.ok(serialized.includes(term), `missing scenario ${term}`);
  assert.ok(OPPORTUNITY_EXAMPLES.every((item) => /fictional/i.test(item.signal)));
  assert.match(serialized, /does not prove|does not establish|does not tell us|does not show/);
  const source = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  assert.match(source, /Suggested professional service/);
  assert.match(source, /Why Root identified this opportunity/);
  assert.match(source, /Explore suggested actions/);
  assert.match(source, /What might indicate improvement/);
  assert.ok(source.indexOf("family-opportunity-service") < source.indexOf("family-opportunity-evidence"), "professional service should lead the supporting evidence");
});

test("Home briefing uses calculated fictional fixture metrics rather than static client counts", () => {
  const source = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  const engineSource = fs.readFileSync(path.join(root, "lib", "familyHubIntelligence.js"), "utf8");
  assert.match(source, /Welcome back, \{greetingName\}\./);
  assert.match(source, /Discover opportunities to support your clients and grow your consultancy\./);
  for (const phrase of ["Fictional clients in this scenario", "Engaging well", "Potentially needs support", "Most significant current opportunity", "Suggested next action"]) assert.ok(source.includes(phrase), `missing ${phrase}`);
  assert.match(source, /buildFamilyHubIntelligence\(fixtureClients\)/);
  assert.match(engineSource, /Separate fictional test fixtures/);
  assert.doesNotMatch(source, /<strong>3<\/strong>|<strong>2<\/strong>/);
});

test("learning resources and professional learning are useful static content without collection", () => {
  assert.ok(PRACTICE_GUIDES.length >= 5 && PRACTICE_GUIDES.every((guide) => guide.steps.length >= 3));
  assert.ok(PROFESSIONAL_LEARNING_TOPICS.length >= 4);
  const source = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  const apiSource = fs.readFileSync(path.join(root, "lib", "familyHubSession.server.js"), "utf8");
  assert.match(source, /Root records the professional topic you deliberately open, guidance or support you request, and learning formats you explicitly select/);
  assert.match(source, /does not collect your five exercise answers, copied brief, clipboard contents, or employee information/);
  assert.match(source, /Optional paid-webinar interest/);
  assert.match(source, /buildProfessionalLearningBrief/);
  assert.match(source, /Copy conversation brief/);
  const learningStart = source.indexOf("function ProfessionalLearningContent");
  const learningEnd = source.indexOf("const SECTION_CONTENT", learningStart);
  assert.doesNotMatch(source.slice(learningStart, learningEnd), /method:\s*["']POST|JSON\.stringify\(brief\)/);
});

test("Root administration and existing fictional demo remain separate", () => {
  const source = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  const apiSource = fs.readFileSync(path.join(root, "lib", "familyHubSession.server.js"), "utf8");
  assert.match(apiSource, /rootAdministration:\s*false/);
  assert.match(apiSource, /otherConsultantRecords:\s*false/);
  assert.match(source, /href="\/demo\/interventions"/);
  assert.ok(fs.existsSync(path.join(root, "app", "demo", "interventions", "page.js")));
  assert.ok(fs.existsSync(path.join(root, "app", "api", "admin", "introducers", "route.js")));
  assert.doesNotMatch(source, /href="\/admin|href="\/api\/admin/);
});

test("mobile navigation has a labelled menu, active state, and responsive styling", () => {
  const component = fs.readFileSync(path.join(root, "app", "family", "RootHealthFamilyHub.jsx"), "utf8");
  const css = fs.readFileSync(path.join(root, "app", "family", "family.css"), "utf8");
  assert.match(component, /aria-label="Root Health Family mobile navigation"/);
  assert.match(component, /aria-current=\{item\.slug === section \? "page" : undefined\}/);
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /prefers-reduced-motion/);
});
