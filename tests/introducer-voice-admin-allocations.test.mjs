import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const allocation = await readFile(new URL("../app/api/introducer/voice-allocation/route.js", import.meta.url), "utf8");
const budget = await readFile(new URL("../app/introducer/voice-budget/page.js", import.meta.url), "utf8");
const usage = await readFile(new URL("../app/api/introducer/root-voice-usage/route.js", import.meta.url), "utf8");

test("allocation updates require verified Root admin and isolated Preview", () => {
  assert.match(allocation, /isIntroducerDeployment\(process\.env\)/);
  assert.match(allocation, /requireRootAdmin\(request\)/);
  assert.match(allocation, /if \(!access\.authorised\)/);
  assert.match(allocation, /update_professional_introducer_voice_allocation/);
  assert.match(allocation, /if \(error \|\| data !== true\)/);
});
test("allocation validates exact grant identity, session limits and duration before write", () => {
  assert.match(allocation, /uuid\.test\(String\(body\.userId/);
  assert.match(allocation, /uuid\.test\(String\(body\.grantId/);
  assert.match(allocation, /body\.sessionsPer24h > 25/);
  assert.match(allocation, /planned \+ 2 \* Number\(policy\.completion_grace_seconds\) > 3600/);
  assert.match(allocation, /p_update_sessions_override: hasSessions/);
});
test("shared ceiling and per-person quota remain separate explicit admin changes", () => {
  assert.match(budget, /Save revised ceiling/);
  assert.match(budget, /Save individual session allowance/);
  assert.match(budget, /monthlyBudgetGbp: Number\(newBudget\)/);
  assert.match(budget, /sessionsPer24h: Number\(individualSessions\)/);
  assert.match(usage, /allocations: \(allocationResult\.data \|\| \[\]\)/);
  assert.match(usage, /monthly_budget_gbp/);
});
