import test from "node:test";
import React from "react";
import TestRenderer from "react-test-renderer";
import PartnerSuccessErrorBoundary, { PARTNER_SUCCESS_ERROR_FALLBACK } from "../components/PartnerSuccessErrorBoundary.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  addSyntheticLearningRequest,
  addSyntheticPaidWebinarInterest,
  addSyntheticRelationshipAction,
  addSyntheticSupportRequest,
  addSyntheticTopicExploration,
  buildPartnerSuccessOverview,
  buildPartnerSuccessRecommendations,
  createSyntheticPartnerRecords,
  describeHubRecency,
  resolveSyntheticSupportRequest,
} from "../lib/partnerSuccessIntelligence.js";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const byId = (records, id) => records.find((partner) => partner.id === id);

test("synthetic fixtures generate explainable current recommendations", () => {
  const records = createSyntheticPartnerRecords(NOW);
  const overview = buildPartnerSuccessOverview(records, NOW);
  assert.equal(overview.fictional, true);
  assert.equal(overview.totalCurrentIntroducers, 6);
  assert.ok(overview.openSupportRequests > 0);
  assert.ok(overview.recommendations.some((item) => item.kind === "support_request" && item.triggeredAt && item.whatRemainsUnknown));
  assert.ok(overview.recommendations.some((item) => item.kind === "overdue_follow_up"));
  assert.ok(overview.recommendations.some((item) => item.kind === "referral_check_in"));
  assert.ok(overview.recommendations.some((item) => item.kind === "learning_request"));
});

test("adding and resolving an explicit support request creates then withdraws its prompt without mutating old state", () => {
  const records = createSyntheticPartnerRecords(NOW).map((partner) => ({ ...partner, supportRequests: [] }));
  assert.equal(buildPartnerSuccessRecommendations(byId(records, "partner-06"), NOW).some((item) => item.kind === "support_request"), false);
  const requested = addSyntheticSupportRequest(records, "partner-06", "Help with a client conversation", NOW);
  const request = byId(requested, "partner-06").supportRequests[0];
  assert.ok(buildPartnerSuccessRecommendations(byId(requested, "partner-06"), NOW).some((item) => item.id === "support:" + request.id));
  const resolved = resolveSyntheticSupportRequest(requested, "partner-06", request.id, NOW);
  assert.equal(buildPartnerSuccessRecommendations(byId(resolved, "partner-06"), NOW).some((item) => item.id === "support:" + request.id), false);
  assert.equal(byId(records, "partner-06").supportRequests.length, 0);
});

test("a promised follow-up is overdue only after the due timestamp", () => {
  const records = createSyntheticPartnerRecords(NOW).map((partner) => ({ ...partner, actions: [] }));
  const dueAt = new Date(NOW.getTime() + 60_000).toISOString();
  const withAction = addSyntheticRelationshipAction(records, "partner-06", {
    status: "follow_up", summary: "Share the guide", owner: "David", dueAt,
  }, NOW);
  assert.equal(buildPartnerSuccessRecommendations(byId(withAction, "partner-06"), NOW).some((item) => item.kind === "overdue_follow_up"), false);
  const afterDue = new Date(NOW.getTime() + 120_000);
  assert.equal(buildPartnerSuccessRecommendations(byId(withAction, "partner-06"), afterDue).some((item) => item.kind === "overdue_follow_up"), true);
});

test("topic exploration, guidance requests and paid webinar interest are distinct", () => {
  let records = createSyntheticPartnerRecords(NOW).map((partner) => ({ ...partner, learning: { topicsExplored: [], guidanceRequests: [], formatInterests: [] } }));
  records = addSyntheticTopicExploration(records, "partner-06", "Conflict-informed conversations", NOW);
  let overview = buildPartnerSuccessOverview(records, NOW);
  assert.equal(overview.recommendations.some((item) => item.kind === "learning_request"), false);
  assert.equal(overview.learning.paidWebinarCount, null);
  assert.equal(overview.learning.formats.some((item) => item.format === "paid_webinar"), false);

  records = addSyntheticLearningRequest(records, "partner-06", "Conflict-informed conversations", NOW);
  assert.ok(buildPartnerSuccessRecommendations(byId(records, "partner-06"), NOW).some((item) => item.kind === "learning_request"));
  records = addSyntheticPaidWebinarInterest(records, "partner-06", "Conflict-informed conversations", NOW);
  const partner = byId(records, "partner-06");
  assert.equal(partner.learning.formatInterests.filter((item) => item.format === "paid_webinar" && item.explicit).length, 1);
});

test("small professional-learning groups are suppressed and paid interest requires explicit expression", () => {
  const records = createSyntheticPartnerRecords(NOW);
  const overview = buildPartnerSuccessOverview(records, NOW);
  assert.ok(overview.learning.paidWebinarCount === null || overview.learning.paidWebinarCount >= 5);
  const onlyExploration = records.map((partner) => ({ ...partner, learning: { topicsExplored: [], guidanceRequests: [], formatInterests: [] } }));
  const explored = addSyntheticTopicExploration(onlyExploration, "partner-01", "One-person topic", NOW);
  const one = buildPartnerSuccessOverview(explored, NOW).learning.topics.find((item) => item.topicId === "synthetic-topic");
  assert.equal(one.exploredBy, null);
  assert.equal(one.exploredSuppressed, true);
  const onePaid = addSyntheticPaidWebinarInterest(explored, "partner-01", "One-person topic", NOW);
  assert.equal(buildPartnerSuccessOverview(onePaid, NOW).learning.paidWebinarCount, null);
});

test("inactivity remains a factual recency note and never creates a failure recommendation", () => {
  const records = createSyntheticPartnerRecords(NOW).map((partner) => ({
    ...partner, lastHubSessionAt: "2026-10-01T00:00:00.000Z", referrals: [], supportRequests: [], actions: [],
    learning: { topicsExplored: [], guidanceRequests: [], formatInterests: [] },
  }));
  const quiet = byId(records, "partner-06");
  assert.equal(buildPartnerSuccessRecommendations(quiet, NOW).length, 0);
  assert.match(describeHubRecency(quiet, NOW).message, /does not imply a support need/);
});

test("synthetic partner updates remain isolated by partner identity", () => {
  const records = createSyntheticPartnerRecords(NOW).map((partner) => ({ ...partner, supportRequests: [] }));
  const updated = addSyntheticSupportRequest(records, "partner-01", "Requested support", NOW);
  assert.equal(byId(updated, "partner-01").supportRequests.length, 1);
  assert.equal(byId(updated, "partner-02").supportRequests.length, 0);
  const resolved = resolveSyntheticSupportRequest(updated, "partner-01", byId(updated, "partner-01").supportRequests[0].id, NOW);
  assert.equal(byId(resolved, "partner-02").supportRequests.length, 0);
  assert.equal(buildPartnerSuccessRecommendations(byId(resolved, "partner-02"), NOW).some((item) => item.kind === "support_request"), false);
});

test("overview excludes non-synthetic records and output excludes sensitive answers or employee content", () => {
  const records = createSyntheticPartnerRecords(NOW);
  const contaminated = { id: "live", source: "live", status: "active", privateAnswers: "NEVER-RETURN", employeeName: "NEVER-RETURN", copiedBrief: "NEVER-RETURN" };
  const output = JSON.stringify(buildPartnerSuccessOverview([...records, contaminated], NOW));
  assert.equal(output.includes('"id":"live"'), false);
  assert.equal(output.includes("NEVER-RETURN"), false);
});

test("Global Admin panel is gated on successful existing Root-admin API response", async () => {
  const page = await readFile(new URL("../app/admin/introducers/page.js", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/admin/introducers/route.js", import.meta.url), "utf8");
  assert.match(page, /setAdminVerified\(false\)/);
  assert.match(page, /setAdminVerified\(true\)/);
  assert.match(page, /adminVerified\s*\?\s*\(\s*<PartnerSuccessErrorBoundary>\s*<PartnerSuccessIntelligence introducers=\{introducers\.map\(\(\{ id, name, status \}\) => \(\{ id, name, status \}\)\)\} \/>/);
  assert.match(route, /async function requireRootAdmin/);
  assert.match(route, /!rootAdminEmails\.includes\s*\(/);
});

test("Stage 1 does not create a data route or send/store/copy consultant activity", async () => {
  const page = await readFile(new URL("../app/admin/introducers/page.js", import.meta.url), "utf8");
  const component = await readFile(new URL("../components/PartnerSuccessIntelligence.jsx", import.meta.url), "utf8");
  const engine = await readFile(new URL("../lib/partnerSuccessIntelligence.js", import.meta.url), "utf8");
  assert.equal(page.includes("/api/admin/partner-success"), false);
  assert.equal(component.includes("fetch("), false);
  assert.equal(component.includes("localStorage"), false);
  assert.equal(component.includes("navigator.clipboard"), false);
  assert.equal(component.includes("mailto:"), false);
  assert.match(component, /reset on refresh/);
  assert.match(engine, /source === "synthetic_fixture"/);
});


function renderExpectedPanelFailure(element) {
  const originalError = console.error;
  console.error = () => {};
  try {
    let renderer;
    TestRenderer.act(() => { renderer = TestRenderer.create(element); });
    return renderer;
  } finally {
    console.error = originalError;
  }
}

function IntentionallyFailingPanel() {
  throw new Error("intentional Partner Success boundary test");
}

test("the local boundary renders healthy panel content normally", () => {
  let tree;
  TestRenderer.act(() => {
    tree = TestRenderer.create(
      React.createElement(
        PartnerSuccessErrorBoundary,
        null,
        React.createElement("section", { "aria-label": "Partner Success panel" }, "Synthetic panel content"),
      ),
    );
  });
  assert.equal(tree.root.findByProps({ "aria-label": "Partner Success panel" }).children[0], "Synthetic panel content");
});

test("a render failure is replaced by the accessible local fallback", () => {
  const tree = renderExpectedPanelFailure(
    React.createElement(
      PartnerSuccessErrorBoundary,
      null,
      React.createElement(IntentionallyFailingPanel),
    ),
  );
  const fallback = tree.root.findByProps({ role: "alert" });
  assert.equal(fallback.children.join(""), PARTNER_SUCCESS_ERROR_FALLBACK);
  assert.equal(fallback.props["aria-live"], "polite");
});

test("a failed panel leaves surrounding Introducers administration rendered and usable", () => {
  const tree = renderExpectedPanelFailure(
    React.createElement(
      "main",
      null,
      React.createElement(
        PartnerSuccessErrorBoundary,
        null,
        React.createElement(IntentionallyFailingPanel),
      ),
      React.createElement("button", { id: "existing-admin-control", type: "button" }, "Mark commission paid"),
    ),
  );
  assert.equal(tree.root.findByProps({ role: "alert" }).children.join(""), PARTNER_SUCCESS_ERROR_FALLBACK);
  const adminControl = tree.root.findByProps({ id: "existing-admin-control" });
  assert.equal(adminControl.children[0], "Mark commission paid");
  assert.equal(adminControl.props.disabled, undefined);
});
