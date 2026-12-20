import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { latestRecordedFictionalMeasures } from "../lib/introducerDemoMeasureHistory.js";

test("historical fictional figures survive a later review with observation priorities only", () => {
  const values = latestRecordedFictionalMeasures([
    { sickness_days: null, turnover: null, agency_spend: null, overtime_hours: null, vacancies: null, watch_items: ["Recovery"] },
    { sickness_days: 122, turnover: 7.5, agency_spend: 16900, overtime_hours: 505, vacancies: 6 },
    { sickness_days: 134, turnover: 8, agency_spend: 18200, overtime_hours: 560, vacancies: 7 },
  ]);
  assert.deepEqual(values, { sickness_days: "122", turnover: "7.5", agency_spend: "16900", overtime_hours: "505", vacancies: "6" });
});
test("latest edited figures persist, including a zero, with older values retained only when missing", () => {
  const values = latestRecordedFictionalMeasures([
    { sickness_days: 98, turnover: 0, agency_spend: null, overtime_hours: 430, vacancies: 3 },
    { sickness_days: 122, turnover: 7.5, agency_spend: 16900, overtime_hours: 505, vacancies: 6 },
  ]);
  assert.deepEqual(values, { sickness_days: "98", turnover: "0", agency_spend: "16900", overtime_hours: "430", vacancies: "3" });
});
test("fictional previous figures stay inside verified introducer branch, with protected GET and saved readback", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const page = read("app/organisation-learning/page.js");
  const route = read("app/api/introducer/organisation-learning/route.js");
  assert.match(page, /setDemoPreviousMeasures\(recordedFictionalMeasures\)/);
  assert.match(page, /membership\?\.isIntroducerDemo/);
  assert.match(page, /setDemoPreviousMeasures\(confirmed\)/);
  assert.doesNotMatch(page, /setMeasures\((confirmed|recordedFictionalMeasures)\)/);
  assert.match(route, /authorizeProfessionalIntroducer/);
  assert.match(route, /created_by: access\.userId/);
  assert.match(route, /organisation_id: access\.grant\.demoOrganisationId/);
});
