import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../app/api/introducer/activation/complete/route.js", import.meta.url), "utf8");

test("activation completion passes the actual trusted origin allowlist binding", () => {
  assert.match(route,/allowedPreviewOrigins=parseExactHttpsOrigins\(process\.env\.ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS\)/);
  assert.match(route,/activationRequestOriginAllowed\(\{requestOrigin,signedActivationOrigin,previewOrigin:previewDeploymentOrigin,previewAllowedOrigins:allowedPreviewOrigins,customerOrigin\}\)/);
  assert.doesNotMatch(route,/previewOrigin:previewDeploymentOrigin,previewAllowedOrigins,customerOrigin/);
});
