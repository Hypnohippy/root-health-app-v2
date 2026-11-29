import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const legacy = readFileSync(new URL("../components/LegacyPresentationSupport.js", import.meta.url), "utf8");
const showcase = readFileSync(new URL("../app/demo/interventions/page.js", import.meta.url), "utf8");

test("old intervention bookmark redirects on verified introducer deployment only", () => {
  assert.match(page, /isIntroducerDeployment\(process\.env\)/);
  assert.match(page, /redirect\("\/demo\/interventions"\)/);
  assert.match(page, /return <LegacyPresentationSupport \/>/);
  assert.match(showcase, /isIntroducerDeployment\(process\.env\)/);
});
test("customer route fallback retains original proposal flow", () => {
  assert.match(legacy, /roothealthops\.com\/api\/proposal-requests/);
  assert.match(legacy, /Root has recommended this workshop/);
});
