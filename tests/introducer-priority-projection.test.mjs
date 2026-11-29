import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../lib/organisationInsightsServer.js", import.meta.url), "utf8");

test("protected organisation insights reconstruct employer priority focus from released metrics", () => {
  assert.match(source, /safe\.priorityFocus = buildOrganisationPriorityFocus/);
  assert.match(source, /selected: selectedPriorities/);
  assert.match(source, /metricResults,/);
  assert.match(source, /baselineSuppressed,/);
  assert.match(source, /normaliseWatchPriorities\(snapshot\?\.organisationLearning\?\.watchItems\)/);
  assert.match(source, /watchItems: selectedPriorities/);
  assert.match(source, /privacyMinimum|const minimum/);
});
