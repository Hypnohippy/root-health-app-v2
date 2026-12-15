import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const special = readFileSync(new URL("../app/special-interest-presentations/page.js", import.meta.url), "utf8");
const review = readFileSync(new URL("../app/intervention-review/page.js", import.meta.url), "utf8");
const { buildOpsReadyBrief } = await import("../lib/interventionOpsBrief.js");

const fields = {
  resourceType: "presentation", fillLevel: "draft", title: "Recovery and resilience",
  goal: "Agree practical recovery habits", audience: "Employees", deliverer: "workplace trainer",
  intendedFor: "companies or workplace teams", deliveryContext: "workplace session",
  tone: "calm and professional", duration: "45 minutes", notes: "Use a short reflection exercise.",
};

test("Root Recommended brief has the exact Ops Create Resource labels and evidence boundary", () => {
  const brief = buildOpsReadyBrief({
    requestType: "root_recommended", organisation: "Fictional Works",
    contact: { name: "Alex Example", email: "alex@example.test", phone: "" },
    request: { subject: fields.title, delivery: "Online", requirements: "Accessible slides" },
    fields, context: { recommendation: "Aggregate recovery priority", intendedOutcomes: fields.goal },
  });
  for (const label of ["Resource type:", "Fill level:", "Title / topic:", "Goal:", "Audience:", "Who is delivering this?:", "Who is this for?:", "How will this be used or delivered?:", "Tone:", "Duration:", "Notes:"]) assert.ok(brief.includes(label), label);
  assert.match(brief, /Root Recommended intervention/);
  assert.match(brief, /do not add individual findings/i);
  assert.match(brief, /alex@example\.test/);
  assert.match(brief, /Additional HR requirements: Accessible slides/);
});

test("90 and 120 minute Root Recommended selections reach the Ops-ready email brief", () => {
  for (const duration of ["90 minutes", "120 minutes"]) {
    assert.ok(page.includes(`<option>${duration}</option>`), `Missing duration option: ${duration}`);
    assert.ok(special.includes(`"${duration}"`), `Missing Special Interest duration option: ${duration}`);
    const brief = buildOpsReadyBrief({
      requestType: "root_recommended", organisation: "Fictional Works", contact: {},
      request: { subject: fields.title }, fields: { ...fields, duration },
      context: { recommendation: "Aggregate recovery priority", intendedOutcomes: fields.goal },
    });
    assert.ok(brief.includes(`Duration: ${duration}`), `Duration not preserved: ${duration}`);
  }
  assert.match(page, /duration,\s*notes:/);
  assert.match(special, /duration,notes:opsNotes\.trim\(\)\|\|defaultOpsNotes/);
});

test("Special Interest is explicitly employer-requested and does not claim Root evidence", () => {
  const brief = buildOpsReadyBrief({ requestType: "employer_requested", organisation: "Fictional Works", contact: {}, request: { subject: "Bullying response" }, fields, context: { employerConcern: "HR selected this topic" } });
  assert.match(brief, /Employer-requested Special Interest presentation/);
  assert.match(brief, /not a Root data-led recommendation/);
  assert.match(brief, /no workforce finding is claimed/);
  assert.match(brief, /Root recommendation context: Not supplied/);
});

test("live page makes one same-origin email handoff and Intervention Review remains separate", () => {
  assert.match(page, /fetch\("\/api\/intervention-proposal-email"/);
  assert.match(page, /No separate Ops proposal record was created automatically/);
  assert.match(review, /Record intervention|Confirm and save record/);
  assert.match(review, /Confirm and save delivery/);
  assert.match(review, /attendance|wellbeing/i);
});
