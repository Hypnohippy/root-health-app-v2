import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const read = (file) => readFile(new URL("../"+file,import.meta.url),"utf8");
const [sql,gate,transcribe,review,dictation,playbook,report,rootCoach,newMigration] = await Promise.all([
  "supabase/migrations/20261129133000_introducer_shared_playbook_ai_budget.sql",
  "lib/introducerRestrictedActions.server.js",
  "app/api/transcribe/route.js",
  "app/api/playbook-review/route.js",
  "lib/rootDictation.js",
  "app/playbook/page.js",
  "app/api/introducer/root-voice-usage/route.js",
  "app/api/root-coach/route.js",
  "supabase/migrations/20261205150000_introducer_root_coach_shared_ai_budget.sql",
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

test("Playbook and written Root Coach meter Preview requests; Root Coach is no longer blanket-blocked", () => {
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
  assert.doesNotMatch(gate,/"\/api\/root-coach"/);
  assert.match(rootCoach,/beginIntroducerRootCoachAi/);
  assert.match(rootCoach,/finishIntroducerPlaybookAi\(introducerReservation, introducerProviderSucceeded\)/);
  assert.match(newMigration,/professional_introducer_ai_usage_kind_check/);
  assert.match(newMigration,/p_kind = 'root_coach'/);
  assert.match(newMigration,/v_reserved := case[\s\S]*else 0\.30/);
  assert.match(newMigration,/pg_advisory_xact_lock\(707052,1\)/);
});

test("Playbook authenticates its dictation and report includes both AI categories", () => {
  assert.match(dictation,/accessToken \? \{ Authorization:/);
  assert.match(playbook,/purpose: "playbook_review"/);
  assert.match(report,/playbookAiReservedGbp/);
  assert.match(report,/reservedCostGbp \+= playbookAiReservedGbp/);
});
