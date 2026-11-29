import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const migration = await readFile(new URL("../supabase/migrations/20261129122000_exclude_rejected_voice_calls_from_budget.sql", import.meta.url), "utf8");
const usage = await readFile(new URL("../app/api/introducer/root-voice-usage/route.js", import.meta.url), "utf8");

test("monthly reservation ledger excludes definitively rejected call creation",()=>{
  assert.match(migration,/sum\(u\.reserved_cost_gbp\)/);
  assert.match(migration,/u\.termination_status <> 'creation_failed'/);
  assert.match(migration,/pg_advisory_xact_lock\(707052, 1\)/);
  assert.match(migration,/if v_budget_used_gbp \+ v_reserve_gbp > v_policy\.monthly_budget_gbp/);
});
test("admin report and reservation ledger agree while retaining failed audit rows",()=>{
  assert.match(usage,/const rejectedBeforeCall = row\.termination_status === "creation_failed" && !row\.provider_call_id/);
  assert.match(usage,/const cost = rejectedBeforeCall \? 0 :/);
  assert.match(usage,/const costGbp = rejectedBeforeCall \? 0 :/);
  assert.match(usage,/current\.sessionStarts \+= 1/);
});
