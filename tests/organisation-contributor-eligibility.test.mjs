import test from "node:test";
import assert from "node:assert/strict";
import { buildOrganisationSnapshot } from "../lib/rootOrganisationEngine.js";
import { buildOrganisationModelEvidence } from "../lib/organisationModelEvidence.js";
import { buildRootExecutiveMeetingContext } from "../lib/rootExecutiveMeetingContext.js";
import { verifiedJourneys, employeeEvidenceFilter, distinctReportingParticipants } from "../lib/organisationReportingPrivacy.js";
import { evaluateInterventionOutcome } from "../lib/organisationInterventionOutcomes.js";

function sample(n = 5) {
  const organisation = { id: "north" };
  const members = Array.from({ length: n }, (_, i) => ({
    organisation_id: "north", role: "employee", activated_at: "2026-01-01",
    user_id: "employee-" + i, profile_key: "profile-" + i,
  }));
  const assessments = members.flatMap(({ profile_key }, i) => {
    const first = { organisation_id: organisation.id, profile_key, id: "base-" + i,
      assessment_type: "baseline", created_at: "2026-03-01", stress_score: 7 };
    return [first, { ...first, id: "later-" + i, assessment_type: "checkin",
      created_at: "2026-03-24", stress_score: 4 }];
  });
  return { organisation, members, assessments };
}

function check(input, baselines, pairs) {
  const snapshot = buildOrganisationSnapshot(input);
  const model = buildOrganisationModelEvidence(input);
  const executive = buildRootExecutiveMeetingContext({ ...input, snapshot });
  const histories = verifiedJourneys(input.organisation.id, input.members, input.assessments);
  const intervention = evaluateInterventionOutcome({
    action: { type: "intervention", success_measure: "ROOT_PRIMARY_OUTCOME:stress_score",
      completed_date: "2026-03-15", review_date: "2026-04-01" },
    memberProfileKeys: [...histories.keys()], assessments: [...histories.values()].flat(),
    now: new Date("2026-05-01"),
  });
  assert.equal(snapshot.baselineCompleted, baselines);
  assert.equal(snapshot.participation.matchedParticipants, pairs);
  assert.equal(snapshot.baselineSuppressed, baselines < 5);
  assert.equal(snapshot.outcomeSuppressed, pairs < 5);
  assert.equal(snapshot.metricResults[0].start, baselines < 5 ? null : 7);
  assert.equal(snapshot.metricResults[0].change, pairs < 5 ? null : -3);
  assert.equal(model.observedEvidence[0].mean, baselines < 5 ? null : 7);
  assert.equal(model.longitudinal[0].change, pairs < 5 ? null : -3);
  assert.equal(executive.wellbeing.metrics[0].repeatMovement, pairs < 5 ? null : -3);
  assert.equal(intervention.count, pairs < 5 ? null : pairs);
}

test("four, five and six eligible employees agree across reporting surfaces", () => {
  for (const n of [4, 5, 6]) check(sample(n), n, n);
  const x = sample();
  x.assessments.pop();
  check(x, 5, 4);
  assert.equal(buildOrganisationSnapshot(x).currentScore, null);
});

test("two profiles for one account count once, without mutating historical evidence", () => {
  const x = sample();
  x.members[4].user_id = x.members[0].user_id;
  const original = structuredClone(x);
  check(x, 4, 4);
  assert.equal(distinctReportingParticipants(employeeEvidenceFilter("north", x.members)(x.assessments)), 4);
  assert.deepEqual(x, original);
});

test("unlinked, inactive, non-employee and foreign memberships cannot release a cohort", () => {
  for (const patch of [{ user_id: null }, { user_id: " " }, { activated_at: null },
    { role: "hr_admin" }, { organisation_id: "south" }]) {
    const x = sample();
    Object.assign(x.members[4], patch);
    check(x, 4, 4);
  }
  check({ ...sample(), members: [] }, 0, 0);
});

test("ambiguous profile ownership fails closed in either order", () => {
  const x = sample();
  x.members.push({ ...x.members[4], user_id: "another" });
  check(x, 4, 4);
  x.members.reverse();
  check(x, 4, 4);
});

test("foreign rows, missing dates, repeat baselines and non-comparable pairs do not count", () => {
  for (const patch of [{ organisation_id: "south" }, { assessment_type: "baseline" },
    { created_at: "2026-03-01" }, { created_at: "bad-date" }, { user_id: "other" },
    { stress_score: null, sleep_score: 2 }, { stress_score: 11 }]) {
    const x = sample();
    Object.assign(x.assessments.at(-1), patch);
    check(x, 5, 4);
  }
});

test("a second check-in by only one employee and sparse metrics remain suppressed", () => {
  const x = sample();
  x.assessments.slice(0, 8).forEach(row => { row.sleep_score = 8; });
  x.assessments.push({ ...x.assessments[1], id: "extra", created_at: "2026-03-25" });
  const snapshot = buildOrganisationSnapshot(x);
  assert.equal(snapshot.trendRows.length, 2);
  assert.equal(snapshot.metricResults.find(m => m.key === "sleep_score").start, null);
  assert.equal(buildOrganisationModelEvidence(x).longitudinal[2].change, null);
});

test("live route handlers use one employee cohort for executive, Insights and intervention reviews", async t => {
  const { GET: reporting } = await import("../app/api/organisation/reporting/route.js");
  const { GET: reviews } = await import("../app/api/organisation/intervention-reviews/route.js");
  const env = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:58321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fictional-anon", SUPABASE_SERVICE_ROLE_KEY: "fictional-service" };
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  const x = sample();
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    assert.equal(url.hostname, "127.0.0.1");
    const name = url.pathname.split("/").at(-1);
    const service = req.headers.get("authorization") === "Bearer fictional-service";
    if (name === "organisation_members" && service) {
      const columns = url.searchParams.get("select");
      for (const c of ["role", "user_id", "activated_at", "profile_key", "organisation_id"])
        assert.ok(columns === "*" || columns.split(",").includes(c));
    }
    const tables = {
      root_workplace_access: true, user: { id: "hr" }, organisations: [x.organisation],
      organisation_workforce_context: { organisationId: "north" },
      organisation_members: service ? x.members : [{ user_id: "hr", role: "hr_admin", organisation_id: "north" }],
      reporting_wellbeing_assessments: x.assessments,
      business_periods: { rows: [], events: [], context: [] },
      organisation_actions: [{ id: "workshop", organisation_id: "north", type: "intervention",
        success_measure: "ROOT_PRIMARY_OUTCOME:stress_score", completed_date: "2026-03-15", review_date: "2026-04-01" }],
      organisation_intervention_deliveries: [{ action_id: "workshop", organisation_id: "north", delivery_status: "delivered" }],
    };
    return Response.json(tables[name] ?? []);
  });
  const request = () => new Request("http://localhost/?organisation_id=north&mode=executive",
    { headers: { Authorization: "Bearer hr" } });
  async function verify(baseline, movement) {
    const response = await reporting(request());
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.snapshot.baselineSuppressed, !baseline);
    assert.equal(body.snapshot.outcomeSuppressed, !movement);
    const metrics = body.executiveContext.wellbeing.metrics;
    assert.equal(metrics[0]?.baselineAverage ?? null, baseline ? 7 : null);
    assert.equal(metrics[0]?.repeatMovement ?? null, movement ? -3 : null);
    const result = await reviews(request());
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.reviews[0].count, movement ? 5 : null);
    assert.doesNotMatch(JSON.stringify([body, data]), /employee-\d|profile-\d/);
  }
  await verify(true, true);
  x.members[4].user_id = null;
  await verify(false, false);
  x.members[4].user_id = x.members[0].user_id;
  await verify(false, false);
  x.members[4].user_id = "employee-4";
  x.assessments.pop();
  await verify(true, false);
});
