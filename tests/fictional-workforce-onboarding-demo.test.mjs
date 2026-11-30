import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/organisation-structure/page.js", import.meta.url), "utf8");
const fixture = readFileSync(new URL("../components/workplace/FictionalWorkforceOnboardingDemo.js", import.meta.url), "utf8");

test("introducer role opens a fictional onboarding walkthrough, never real importer", () => {
  assert.match(page, /introducerAdmin && showFictionalOnboarding/);
  assert.match(page, /showWorkforceImport && !introducerAdmin/);
  assert.match(page, /Preview fictional staff import/);
});
test("fictional preview cannot upload, persist or email actual employees", () => {
  assert.match(fixture, /No emails sent\. No access created/);
  assert.match(fixture, /mergeWorkforceSheets/);
  assert.match(fixture, /buildWorkforcePreview/);
  assert.doesNotMatch(fixture, /fetch\(|\.insert\(|\.upsert\(|sendMail\(|\.rpc\(/);
});
