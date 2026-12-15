import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { distinctReportingParticipants, protectReportingActivity, reportingCategoryCounts } from "../lib/organisationReportingPrivacy.js";

const reporting = await readFile(new URL("../app/api/organisation/reporting/route.js", import.meta.url), "utf8");
const companion = await readFile(new URL("../app/founder/companion/page.js", import.meta.url), "utf8");
const setup = await readFile(new URL("../app/organisation-learning/page.js", import.meta.url), "utf8");

test("employer reporting authenticates the organisation before loading private evidence", () => {
  const auth = reporting.indexOf("await requireHRCoachOrganisationAccess");
  const evidence = reporting.indexOf("await createHRCoachEvidenceClient");
  assert.ok(auth >= 0 && evidence > auth);
  assert.match(reporting, /buildAuthorisedHRCoachEvidence|loadAuthorisedHRCoachEvidence/);
  assert.match(reporting, /Cache-Control.*no-store/);
});
test("employer pages request server-generated summaries instead of raw wellbeing rows", () => {
  assert.match(companion, /\/api\/organisation\/reporting\?organisation_id=.*mode=executive/);
  assert.doesNotMatch(companion, /from\("(?:wellbeing_assessments|journal_entries|mind_entries|voice_sessions)"\)/);
  assert.match(companion, /Authorization: `Bearer \$\{session\.access_token\}`/);
});

test("reporting responses suppress small groups and never serialize row identifiers or private text", () => {
  assert.match(reporting, /distinctReportingParticipants\(evidence\.assessments\) >= snapshot\.privacyMinimum/);
  assert.match(reporting, /snapshot\.baselineSuppressed \? \[\]/);
  assert.match(reporting, /outcomesSuppressed \? null : metric\.repeatCurrentAverage/);
  assert.match(reporting, /supportPeople < snapshot\.privacyMinimum/);
  assert.doesNotMatch(reporting, /responseBody\.assessments\s*=\s*evidence\.assessments/);
  assert.doesNotMatch(reporting, /responseBody\.executiveContext\.rawCounts/);
  assert.doesNotMatch(reporting, /select\([^\n]*(content|notes|automatic_thought|emotion)/);
});

test("repeated activity cannot satisfy the reporting cohort or category threshold", () => {
  const repeated = Array.from({ length: 8 }, () => ({ profile_key: "one", thought_theme: "private", tool: "one-tool" }));
  assert.equal(distinctReportingParticipants(repeated), 1);
  assert.deepEqual(reportingCategoryCounts(repeated, "thought_theme", 5), []);
  assert.deepEqual(protectReportingActivity({ mindEntries: repeated }, 5).mindEntries, []);
  const group = Array.from({ length: 5 }, (_, i) => ({ profile_key: String(i), thought_theme: "shared" }));
  assert.deepEqual(reportingCategoryCounts(group, "thought_theme", 5), [{ thought_theme: "shared", count: 5 }]);
  const protectedRows = protectReportingActivity({ mindEntries: [...group, ...repeated] }, 5).mindEntries;
  assert.equal(protectedRows.at(-1).thought_theme, null);
});

test("organisation setup requires the existing single-use approved setup token before any legacy browser write", () => {
  const start = setup.indexOf("async function createOrganisationAndFirstReview()");
  const end = setup.indexOf("async function saveReview()", start);
  const flow = setup.slice(start, end);
  const tokenGuard = flow.indexOf("if (!secureSetupToken)");
  const signup = flow.indexOf("supabase.auth.signUp");
  const secureRedemption = flow.indexOf("/api/organisation/setup-invite");
  assert.ok(tokenGuard >= 0 && signup > tokenGuard);
  assert.ok(secureRedemption > tokenGuard);
  assert.match(flow, /use your approved, single-use Workplace setup invitation/i);
});
