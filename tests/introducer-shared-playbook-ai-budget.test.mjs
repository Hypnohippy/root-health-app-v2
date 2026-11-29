import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const read = (file) => readFile(new URL("../"+file,import.meta.url),"utf8");
const [sql,gate,transcribe,review,dictation,playbook,report] = await Promise.all([
  "supabase/migrations/20261129133000_introducer_shared_playbook_ai_budget.sql",
  "lib/introducerRestrictedActions.server.js",
  "app/api/transcribe/route.js",
  "app/api/playbook-review/route.js",
  "lib/rootDictation.js",
  "app/playbook/page.js",
  "app/api/introducer/root-voice-usage/route.js",
].map(read));

test("AI operations and Realtime Voice reserve under identical project lock", () => {
  assert.match(sql,/pg_advisory_xact_lock\(707052,1\)/);
  assert.match(sql,/pg_advisory_xact_lock\(707052, 1\)/);
  assert.match(sql,/professional_introducer_ai_usage/);
  assert.match(sql,/professional_introducer_voice_usage/);
  assert.match(sql,/v_total \+ v_reserved > v_policy\.monthly_budget_gbp/);
  assert.match(sql,/v_budget_used_gbp \+ v_reserve_gbp > v_policy\.monthly_budget_gbp/);
  assert.match(sql,/grant_inactive/);
  assert.match(sql,/monthly_fx_rate_unconfigured/);
  assert.match(sql,/daily_ai_limit/);
  assert.match(sql,/revoke all on function public\.reserve_professional_introducer_ai_operation\(uuid,uuid,text\) from public,anon,authenticated/);
});

test("Only Playbook AI routes are allowed beyond proxy and both meter Preview requests", () => {
  assert.ok(!gate.includes('  "/api/transcribe",'));
  assert.ok(!gate.includes('  "/api/playbook-review",'));
  for (const route of [transcribe,review]) {
    assert.match(route,/isIntroducerDeployment\(process\.env\)/);
    assert.match(route,/beginIntroducerPlaybookAi/);
    assert.match(route,/finishIntroducerPlaybookAi/);
  }
  assert.match(transcribe,/incomingForm\.get\("purpose"\) !== "playbook_review"/);
  assert.match(transcribe,/audio\.size > 2_000_000/);
  assert.match(review,/currentContent\.length > 7000/);
  assert.match(review,/max_completion_tokens: 1200/);
});

test("Playbook authenticates its dictation and report includes both AI categories", () => {
  assert.match(dictation,/accessToken \? \{ Authorization:/);
  assert.match(playbook,/purpose: "playbook_review"/);
  assert.match(report,/playbookAiReservedGbp/);
  assert.match(report,/reservedCostGbp \+= playbookAiReservedGbp/);
});
