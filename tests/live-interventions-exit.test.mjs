import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
test("live interventions retain normal workplace nav and a dashboard exit", () => {
  assert.match(page, /import Nav from "\.\.\/\.\.\/components\/Nav"/);
  assert.match(page, /<Nav \/>/);
  assert.match(page, /href="\/org-insights"/);
  assert.match(page, /Back to Workplace Dashboard/);
  assert.match(page, /buildOrganisationSnapshot\(\{/);
  assert.match(page, /recommendation\.key !== "baseline-participation"/);
});
