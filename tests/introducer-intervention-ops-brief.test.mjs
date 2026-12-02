import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildIntroducerOpsReadyBrief } from "../lib/introducerInterventionOpsBrief.js";

const component = readFileSync(new URL("../components/IntroducerInterventionShowcase.js", import.meta.url), "utf8");
const helper = readFileSync(new URL("../lib/introducerInterventionOpsBrief.js", import.meta.url), "utf8");
const review = readFileSync(new URL("../app/intervention-review/page.js", import.meta.url), "utf8");

test("demo Ops brief maps editable values to the Create Resource field contract", () => {
  const brief = buildIntroducerOpsReadyBrief({
    resourceType: "presentation", fillLevel: "draft", title: "Synthetic recovery session",
    goal: "Practice recovery habits", audience: "Managers", deliverer: "workplace trainer",
    intendedFor: "companies or workplace teams", deliveryContext: "workplace session",
    tone: "calm and professional", duration: "45 minutes", notes: "Use a fictional reflection prompt.",
  });
  for (const value of [
    "Resource type: presentation", "Fill level: draft", "Title / topic: Synthetic recovery session",
    "Goal: Practice recovery habits", "Audience: Managers", "Who is delivering this?: workplace trainer",
    "Who is this for?: companies or workplace teams", "How will this be used or delivered?: workplace session",
    "Tone: calm and professional", "Duration: 45 minutes", "Notes:", "fictional reflection prompt",
    "Northstar Studio — fictional demonstration only", "synthetic scenario data",
  ]) assert.ok(brief.includes(value), value);
});

test("90 and 120 minute choices remain editable and are retained in the copy-ready Ops brief", () => {
  for (const duration of ["90 minutes", "120 minutes"]) {
    assert.ok(component.includes(`"${duration}"`), `Missing duration option: ${duration}`);
    const brief = buildIntroducerOpsReadyBrief({
      resourceType: "presentation", fillLevel: "draft", title: "Synthetic recovery session",
      goal: "Practice recovery habits", audience: "Managers", deliverer: "workplace trainer",
      intendedFor: "companies or workplace teams", deliveryContext: "workplace session",
      tone: "calm and professional", duration, notes: "Use a fictional reflection prompt.",
    });
    assert.ok(brief.includes(`Duration: ${duration}`), `Duration not retained: ${duration}`);
  }
});

test("existing no-send and copy actions remain local and no operational request can be made", () => {
  assert.match(component, /Prepare example proposal · no send/);
  assert.match(component, /Copy fictional brief/);
  assert.match(component, /Copy Ops-ready brief/);
  assert.match(component, /navigator\.clipboard\.writeText\(opsReadyBrief\)/);
  assert.doesNotMatch(component, /fetch\(|\/api\/proposal-requests|api\.resend\.com|mailto:/i);
  assert.match(helper, /not submitted to Root Health Ops or any recipient/);
});

test("scenario engine selection and Intervention Review remain untouched", () => {
  assert.match(component, /buildFictionalInterventionScenario\(selected\)/);
  assert.match(component, /INTERVENTION_SCENARIOS/);
  assert.match(review, /delivery|attendance|feedback|wellbeing/i);
  assert.match(review, /synthetic|fictional/i);
});
