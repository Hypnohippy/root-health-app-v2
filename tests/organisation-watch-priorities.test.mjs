import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normaliseWatchPriorities, buildOrganisationPriorityFocus } from "../lib/rootOrganisationPriorities.js";

test("all ten employer priorities survive normalisation with no invented topics", () => {
  const values = ["Stress","Burnout","Recovery","Sleep","Retention","Sickness absence","Productivity","Customer satisfaction","Agency spend","Manager confidence"];
  assert.deepEqual(normaliseWatchPriorities([...values, "Stress", "unknown", null]), values);
});
test("preferences cannot expose employee scores before the five-person privacy gate", () => {
  const focus = buildOrganisationPriorityFocus({
    selected: ["Stress", "Agency spend"],
    metricResults: [{ label: "Stress", key: "stress_score", current: 9 }],
    businessMeasures: [{ key: "agency_spend", current: 550 }],
    baselineSuppressed: true,
  });
  assert.equal(focus[0].availability, "awaiting_evidence");
  assert.doesNotMatch(focus[0].detail, /9\.0/);
  assert.equal(focus[1].availability, "recorded_context");
});
test("measured workforce priorities are reported without overriding other material risks", () => {
  const focus = buildOrganisationPriorityFocus({
    selected: ["Sleep", "Manager confidence"],
    metricResults: [{ label: "Sleep difficulty", key: "sleep_score", current: 6.5 }],
    baselineSuppressed: false,
  });
  assert.equal(focus[0].availability, "measured");
  assert.match(focus[0].detail, /6\.5/);
  assert.equal(focus[1].availability, "awaiting_evidence");
  assert.match(focus[1].detail,/Insufficient optional responses/);
});
test("shared engine, Dashboard, Executive Review and Ask Root consume priority context", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const engine = read("lib/rootOrganisationEngine.js");
  assert.match(engine, /priorityFocus = buildOrganisationPriorityFocus/);
  assert.match(engine, /Employer observation priority/);
  assert.match(engine, /organisationLearning\.priorityFocus = priorityFocus/);
  assert.match(read("app/org-insights/page.js"), /<OrganisationPriorityPanel priorities=\{snapshot\.priorityFocus/);
  assert.match(read("app/executive-review/page.js"), /<OrganisationPriorityPanel priorities=\{snapshot\.priorityFocus/);
  assert.match(read("lib/hrOrganisationPrompt.js"), /watch items in the latest Organisation Learning Review/);
});
test("review form permits observation-only save, without autoselecting priorities", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const form = read("app/organisation-learning/page.js");
  assert.match(form, /\[selectedWatchItems, setSelectedWatchItems\] = useState\(\[\]\)/);
  assert.match(form, /selectedWatchItems\.length > 0/);
  assert.match(form, /watch_items: selectedWatchItems/);
});

test("recovery selection uses Recovery difficulty score instead of reporting missing evidence", () => {
  const focus = buildOrganisationPriorityFocus({
    selected: ["Recovery", "Sleep", "Stress"],
    metricResults: [
      { key: "recovery_score", label: "Recovery difficulty", current: 3.5 },
      { key: "sleep_score", label: "Sleep difficulty", current: 3.5 },
      { key: "stress_score", label: "Stress", current: 3.6 },
    ],
    baselineSuppressed: false,
  });
  assert.deepEqual(focus.map((entry) => entry.availability), ["measured", "measured", "measured"]);
  assert.match(focus[0].detail, /3\.5 out of 10/);
  assert.match(focus[1].detail, /3\.5 out of 10/);
});
test("recovery data stays protected below threshold, even with scores in source input", () => {
  const focus = buildOrganisationPriorityFocus({
    selected: ["Recovery", "Sleep"],
    metricResults: [
      { key: "recovery_score", label: "Recovery difficulty", current: 9.5 },
      { key: "sleep_score", label: "Sleep difficulty", current: 7.5 },
    ],
    baselineSuppressed: true,
  });
  assert.deepEqual(focus.map((entry) => entry.availability), ["awaiting_evidence", "awaiting_evidence"]);
  assert.doesNotMatch(JSON.stringify(focus), /9\.5|7\.5/);
});
