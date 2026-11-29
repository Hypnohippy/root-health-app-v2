import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../components/IntroducerInterventionShowcase.js", import.meta.url), "utf8");
test("demo interventions provide dashboard navigation for authorised users and a public exit", () => {
  assert.match(page, /useRoot\(\)/);
  assert.match(page, /hasWorkplaceAccess/);
  assert.match(page, /href="\/org-insights"/);
  assert.match(page, /href="\/welcome"/);
  assert.match(page, /Back to Workplace Dashboard/);
  assert.match(page, /Back to Root/);
  assert.doesNotMatch(page, /\bfetch\s*\(|roothealthops\.com/);
});
