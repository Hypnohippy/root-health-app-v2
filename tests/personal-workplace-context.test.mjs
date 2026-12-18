import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describeMindEntry, loadMindHistory } from "../lib/mindHistory.js";
import { latestOrganisationReviews } from "../lib/organisationLearningHistory.js";
import { resolvePersonalRootContext } from "../lib/personalRootContext.js";

test("Mind keeps readings, recovery changes and other historical tools distinct", () => {
  const label = (tool, intensity, extra) => describeMindEntry({ tool, intensity, ...extra });
  assert.equal(label("Root Measurement — Before", "7"), "Before intervention · 7/10");
  assert.equal(label("Root Measurement — After", "0"), "After intervention · 0/10");
  assert.equal(label("Root Measurement - Before", null), "Before intervention");
  assert.equal(label("Check", "", { outcome_label: "after_intervention", outcome_score: 4 }), "After intervention · 4/10");
  assert.equal(label("Panic Reset Journey", "-2"), "Panic Reset Journey · change -2");
  assert.equal(label("Emotional check-in", "5"), "Emotional check-in");
  assert.equal(label("Grounding", "4"), "Grounding");
});

function fixture(tables, user) {
  return {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      let rows = tables[table];
      assert.ok(rows, table);
      return {
        select(fields) {
          if (table === "mind_entries") assert.doesNotMatch(fields, /\*|situation|thought|reframe|next_step/);
          return this;
        },
        eq(key, value) { rows = rows.filter(row => row[key] === value); return this; },
        order() { return this; },
        limit(n) { return { data: rows.slice(0, n) }; },
        range(start, end) { return { data: rows.slice(start, end + 1) }; },
        maybeSingle() { assert.ok(rows.length <= 1); return { data: rows[0] }; },
        then(resolve) { resolve({ data: rows }); },
      };
    },
  };
}

test("Mind uses the authenticated Personal key and pages older records without another owner", async () => {
  const client = fixture({
    profiles: [{ user_id: "a", profile_key: "mine" }, { user_id: "b", profile_key: "other" }],
    mind_entries: [{ profile_key: "other" }, ...Array.from({ length: 21 }, (_, id) => ({ profile_key: "mine", id }))],
  }, { id: "a" });
  const { context } = await resolvePersonalRootContext({ client });
  const first = await loadMindHistory(client, context);
  assert.equal(first.rows.length, 20);
  assert.ok(first.hasOlder && first.rows.every(r => r.profile_key === "mine"));
  const last = await loadMindHistory(client, context, 1);
  assert.deepEqual(last.rows.map(r => r.id), [20]);
  assert.equal(last.hasOlder, false);
  await assert.rejects(loadMindHistory(client, { ...context, scope: "workplace" }));
  await assert.rejects(loadMindHistory(client, null));
});

// Execute the page loader with in-memory Auth, navigation and query fixtures.
const source = readFileSync(new URL("../app/organisation-learning/page.js", import.meta.url), "utf8");
const loader = source.slice(source.indexOf("async function loadPage()"), source.indexOf("const reflection = useMemo"));
async function openLearning({ covered = true, selected = "b", setup = false, recipient = "admin@example.test", roles = ["a", "b"] } = {}) {
  const user = { id: "admin", email: "admin@example.test", user_metadata: {
    root_workplace_approved: true, organisation_name: "Old application", root_workplace_application_id: "old",
  } };
  const ids = ["a", "b", "foreign"];
  const state = {};
  const context = {
    URLSearchParams, latestOrganisationReviews,
    window: { location: { search: setup ? "?setup=secure" : "" } },
    localStorage: { getItem: key => ({ root_active_organisation_v1: selected, root_workplace_setup_token_v1: "fixture" })[key], setItem() {} },
    fetch: async () => ({ ok: true, json: async () => ({ success: true, invitation: { intendedEmail: recipient }, application: { organisationName: "New company" } }) }),
    withOrganisationActionContext: async (_, org) => org,
    supabase: fixture({
      profiles: [{ user_id: user.id, profile_key: "mine" }],
      organisation_members: ids.map(id => ({ organisation_id: id, role: "hr_admin", user_id: roles.includes(id) ? user.id : "other" })),
      organisations: ids.map(id => ({ id })),
      organisation_learning_reviews: ids.map(organisation_id => ({ organisation_id, watch_items: ["priority-" + organisation_id] })),
    }, user),
  };
  context.supabase.rpc = async (name, { org }) => ({ data: covered && name === "root_workplace_access" && roles.includes(org) });
  for (const [name] of loader.matchAll(/\bset[A-Z]\w*/g)) context[name] = value => { state[name] = value; };
  await runInNewContext(loader + "\nloadPage()", context);
  return { ...state, redirect: context.window.location.href };
}

test("selected HR membership wins over old approval and scopes existing reviews", async () => {
  for (const selected of ["a", "b"]) {
    const state = await openLearning({ selected });
    assert.equal(state.setIsOnboarding, false);
    assert.equal(state.setOrganisation.id, selected);
    assert.equal(state.setPreviousReview.organisation_id, selected);
    assert.equal(state.setReviewHistory.length, 1);
    assert.deepEqual(state.setSelectedWatchItems, ["priority-" + selected]);
  }
});
test("expired workplace cannot open historic reviews even with an HR role", async () => {
  const state = await openLearning({ covered:false });
  assert.ok(state.setErrorMessage);
  assert.equal(state.setReviewHistory,undefined);
});
test("foreign selection cannot open another company's reviews", async () => {
  const state = await openLearning({ selected: "foreign" });
  assert.ok(state.setErrorMessage);
  assert.equal(state.setReviewHistory, undefined);
});
test("explicit verified invitation opens additional-company setup only for the recipient", async () => {
  const state = await openLearning({ setup: true });
  assert.equal(state.setIsOnboarding, true);
  assert.equal(state.setOrganisationName, "New company");
  assert.equal((await openLearning({ setup: true, recipient: "other@example.test" })).redirect, "/workplace-setup");
});
test("first-time approved applicant retains onboarding", async () => {
  const state = await openLearning({ roles: [] });
  assert.equal(state.setIsOnboarding, true);
  assert.equal(state.setOrganisationName, "Old application");
});
