import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chronologicalReviews, previousRecordedBusinessValue } from "../lib/organisationLearningHistory.js";
import { buildOrganisationBusinessEvidenceReview } from "../lib/rootOrganisationBusinessEvidence.js";

const history = [
  { id: "sep", review_date: "2026-09-30", created_at: "2026-09-30T12:00:00Z", sickness_days: 134, turnover: 8, agency_spend: 18200, overtime_hours: 560, vacancies: 7 },
  { id: "oct", review_date: "2026-10-31", created_at: "2026-10-31T12:00:00Z", sickness_days: 122, turnover: 7.5, agency_spend: 16900, overtime_hours: 505, vacancies: 6 },
  { id: "watch", review_date: "2026-11-29", created_at: "2026-11-29T12:00:00Z", sickness_days: null, turnover: null, agency_spend: null, overtime_hours: null, vacancies: null, watch_items: ["Recovery"] },
  { id: "new", review_date: "2026-11-30", created_at: "2026-11-30T12:00:00Z", sickness_days: 110, turnover: 7, agency_spend: 16500, overtime_hours: 480, vacancies: 5 },
];

test("recent prior business measurement skips a review containing only watch priorities", () => {
  const ordered = chronologicalReviews(history);
  assert.equal(previousRecordedBusinessValue(ordered, "sickness_days"), 122);
  assert.equal(previousRecordedBusinessValue(ordered, "agency_spend"), 16900);
  assert.equal(previousRecordedBusinessValue(ordered, "vacancies"), 6);
});
test("business evidence compares new figures to most recent measured figures without fabricating causation", () => {
  const result = buildOrganisationBusinessEvidenceReview({ organisationReviews: history });
  const sickness = result.measures.find(m => m.key === "sickness_days");
  assert.equal(sickness.current, 110);
  assert.equal(sickness.previous, 122);
  assert.equal(sickness.change, -12);
  assert.equal(sickness.direction, "reduced");
  assert.deepEqual(result.demonstratedRelationships, []);
});
test("missing current figure is not misrepresented as a fresh measurement", () => {
  const result = buildOrganisationBusinessEvidenceReview({ organisationReviews: history.slice(0, 3) });
  const sickness = result.measures.find(m => m.key === "sickness_days");
  assert.equal(sickness.current, 122);
  assert.equal(sickness.lastRecorded, "2026-10-31");
  assert.equal(sickness.previous, 134);
});
test("business events and initiatives are selected by buttons and saved as context", () => {
  const form = readFileSync(new URL("../app/organisation-learning/page.js", import.meta.url), "utf8");
  assert.match(form, /setSelectedEvents\(\(current\) =>/);
  assert.match(form, /setSelectedInitiatives\(\(current\) =>/);
  assert.match(form, /business_events: selectedEvents/);
  assert.match(form, /initiatives: selectedInitiatives/);
});
