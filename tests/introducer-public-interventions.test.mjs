import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("public demo is explicitly routed without granting access to the private introducer experience", () => {
  const navigator = read("lib/rootNavigator.js");
  const route = read("app/demo/interventions/page.js");
  assert.match(navigator, /"\/demo\/interventions"/);
  assert.match(route, /isIntroducerDeployment\(process\.env\)/);
  assert.match(route, /notFound\(\)/);
  assert.doesNotMatch(navigator, /"\/org-insights"\s*,\s*"\/demo\/interventions"/);
});

test("showcase uses synthetic data through Root's canonical engine", async () => {
  const { buildFictionalInterventionScenario } = await import("../lib/introducerInterventionShowcase.js");
  const expected = {
    recovery: "recovery-reset",
    stress: "stress-resilience",
    sleep: "sleep-recovery",
    mood: "emotional-resilience",
  };
  for (const [scenario, key] of Object.entries(expected)) {
    const result = buildFictionalInterventionScenario(scenario);
    assert.equal(result.privacy.baselineParticipants, 18);
    assert.equal(result.privacy.matchedParticipants, 15);
    assert.equal(result.privacy.baselineSuppressed, false);
    assert.equal(result.privacy.outcomeSuppressed, false);
    assert.equal(result.initiative.key, key);
  }
  assert.throws(() => buildFictionalInterventionScenario("not-a-scenario"));
});

test("public showcase has no external data request or send", () => {
  const demo = read("components/IntroducerInterventionShowcase.js");
  const fixture = read("lib/introducerInterventionShowcase.js");
  assert.doesNotMatch(demo, /\bfetch\s*\(|supabase|roothealthops|formspree|axios|localStorage|sessionStorage/);
  assert.doesNotMatch(fixture, /\bfetch\s*\(|supabase|roothealthops|formspree|axios/);
  assert.match(demo, /not sent to Root Health Ops or any recipient/i);
});

test("introducer navigation and sign-in expose the standalone demo", () => {
  assert.match(read("components/Nav.js"), /href: "\/demo\/interventions", label: "Interventions"/);
  assert.match(read("components/RootLoginClient.js"), /href="\/demo\/interventions"/);
  assert.match(read("app/introducer/page.js"), /href="\/demo\/interventions"/);
});
