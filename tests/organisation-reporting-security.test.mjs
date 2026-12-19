import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { distinctReportingParticipants, protectReportingActivity, reportingCategoryCounts } from "../lib/organisationReportingPrivacy.js";

const reporting = await readFile(new URL("../app/api/organisation/reporting/route.js", import.meta.url), "utf8");
const companion = await readFile(new URL("../app/founder/companion/page.js", import.meta.url), "utf8");
const setup = await readFile(new URL("../app/organisation-learning/page.js", import.meta.url), "utf8");

test("employer reporting authenticates the organisation before loading private evidence", () => {
  const auth = reporting.indexOf("await requireHRCoachOrganisationAccess");
  const evidence = reporting.indexOf("await createHRCoachEvidenceClient");
  assert.ok(auth >= 0 && evidence > auth);
  assert.match(reporting, /buildAuthorisedHRCoachEvidence|loadAuthorisedHRCoachEvidence/);
  assert.match(reporting, /Cache-Control.*no-store/);
});
test("employer pages request server-generated summaries instead of raw wellbeing rows", () => {
  assert.match(companion, /\/api\/organisation\/reporting\?organisation_id=.*mode=executive/);
  assert.doesNotMatch(companion, /from\("(?:wellbeing_assessments|journal_entries|mind_entries|voice_sessions)"\)/);
  assert.match(companion, /Authorization: `Bearer \$\{session\.access_token\}`/);
});

test("reporting responses suppress small groups and never serialize row identifiers or private text", () => {
  assert.match(reporting, /distinctReportingParticipants\(evidence\.assessments\) >= snapshot\.privacyMinimum/);
  assert.match(reporting, /snapshot\.baselineSuppressed \? \[\]/);
  assert.match(reporting, /outcomesSuppressed \? null : metric\.repeatCurrentAverage/);
  assert.match(reporting, /supportPeople < snapshot\.privacyMinimum/);
  assert.doesNotMatch(reporting, /responseBody\.assessments\s*=\s*evidence\.assessments/);
  assert.doesNotMatch(reporting, /responseBody\.executiveContext\.rawCounts/);
  assert.doesNotMatch(reporting, /select\([^\n]*(content|notes|automatic_thought|emotion)/);
});

test("repeated activity cannot satisfy the reporting cohort or category threshold", () => {
  const repeated = Array.from({ length: 8 }, () => ({ profile_key: "one", thought_theme: "private", tool: "one-tool" }));
  assert.equal(distinctReportingParticipants(repeated), 1);
  assert.deepEqual(reportingCategoryCounts(repeated, "thought_theme", 5), []);
  assert.deepEqual(protectReportingActivity({ mindEntries: repeated }, 5).mindEntries, []);
  const group = Array.from({ length: 5 }, (_, i) => ({ profile_key: String(i), thought_theme: "shared" }));
  assert.deepEqual(reportingCategoryCounts(group, "thought_theme", 5), [{ thought_theme: "shared", count: 5 }]);
  const protectedRows = protectReportingActivity({ mindEntries: [...group, ...repeated] }, 5).mindEntries;
  assert.equal(protectedRows.at(-1).thought_theme, null);
});

test("organisation setup requires the existing single-use approved setup token before any legacy browser write", () => {
  const start = setup.indexOf("async function createOrganisationAndFirstReview()");
  const end = setup.indexOf("async function saveReview()", start);
  const flow = setup.slice(start, end);
  const tokenGuard = flow.indexOf("if (!secureSetupToken)");
  const signup = flow.indexOf("supabase.auth.signUp");
  const secureRedemption = flow.indexOf("/api/organisation/setup-invite");
  assert.ok(tokenGuard >= 0 && signup > tokenGuard);
  assert.ok(secureRedemption > tokenGuard);
  assert.match(flow, /use your approved, single-use Workplace setup invitation/i);
});

test("warm reporting refreshes 1 → 5 → 6 and rechecks each identity and organisation", async (t) => {
  const { GET } = await import("../app/api/organisation/reporting/route.js");
  const settings = {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:58321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fictional-anon",
    SUPABASE_SERVICE_ROLE_KEY: "fictional-service",
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const rows = { north: [], south: [] };
  function submit(org) {
    const i = rows[org].length + 1;
    rows[org].push({
      id: `${org}-row-${i}`, organisation_id: org, profile_key: `${org}-person-${i}`,
      assessment_type: "baseline", created_at: "2026-01-01T12:00:00Z", stress_score: 6,
    });
  }

  // Simulate the Next Data Cache beneath the real Supabase clients and route.
  const cache = new Map();
  const cacheable = [];
  const covered = new Set(["north", "south"]);
  const grants = { owner: new Set(["north", "south"]), hr: new Set(["north"]) };
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const table = url.pathname.split("/").at(-1);
    const actor = request.headers.get("authorization").slice(7);
    const org = url.searchParams.get("organisation_id")?.slice(3);
    const key = actor + request.url;
    const reusable = request.method === "GET" && request.cache !== "no-store";
    if (reusable) {
      cacheable.push(table);
      if (cache.has(key)) return Response.json(cache.get(key));
    }
    let data = [];
    if (table === "user") data = { id: actor };
    if (table === "root_workplace_access") {
      const target = (await request.json()).org;
      data = covered.has(target) && grants[actor]?.has(target) === true;
    }
    if (table === "organisation_workforce_context") {
      data = { organisationId: (await request.json()).p_organisation_id };
    }
    if (table === "organisations") data = [{ id: url.searchParams.get("id").slice(3), name: "Fictional", demonstration_access: url.searchParams.get("id") === "eq.north" }];
    if (table === "organisation_members") {
      if (actor === settings.SUPABASE_SERVICE_ROLE_KEY) {
        data = rows[org].map(({ profile_key }) => ({ profile_key, organisation_id: org, user_id: profile_key + "-user", activated_at: "2025-12-01", role: "employee" }));
      } else if (grants[actor]?.has(org)) {
        data = [{ organisation_id: org, user_id: actor, role: "hr_admin" }];
      }
    }
    if (actor === settings.SUPABASE_SERVICE_ROLE_KEY) assert.ok(!["wellbeing_assessments", "mind_entries", "journal_entries", "body_signals", "intervention_outcomes"].includes(table));
    if (table === "reporting_wellbeing_assessments") data = rows[org];
    if (reusable) cache.set(key, structuredClone(data));
    return Response.json(data);
  });

  async function report(actor, org, count) {
    const response = await GET(new Request(`http://localhost/api/organisation/reporting?organisation_id=${org}`, {
      headers: { Authorization: `Bearer ${actor}` },
    }));
    if (count === "denied") return assert.equal(response.status, 403);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.snapshot.organisation.id, org);
    assert.equal(body.snapshot.organisation.demonstration_access, org === "north");
    assert.equal(body.snapshot.baselineCompleted, count);
    assert.equal(body.assessmentCount, count < 5 ? null : count);
    assert.equal(body.assessments.length, count < 5 ? 0 : 1);
  }

  submit("north");
  await report("owner", "north", 1);
  for (let i = 0; i < 4; i++) submit("north");
  await report("owner", "north", 5);
  submit("north");
  await report("owner", "north", 6);
  await report("owner", "south", 0);
  await report("owner", "north", 6);
  await report("hr", "north", 6);
  await report("hr", "south", "denied");
  covered.delete("north");
  await report("owner", "north", "denied");
  await report("owner", "south", 0);
  covered.add("north");
  grants.hr.clear();
  await report("hr", "north", "denied");
  assert.deepEqual(cacheable, []);
});
