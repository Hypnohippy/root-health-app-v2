import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/executive-review/page.js", import.meta.url), "utf8");

test("executive cover can grow to fit all three position cards", () => {
  const cover = page.match(/  executiveBriefPage: \{[\s\S]*?\n  \},/);
  assert.ok(cover);
  assert.match(cover[0], /height: "auto"/);
  assert.match(cover[0], /minHeight: "257mm"/);
  assert.match(cover[0], /maxHeight: "none"/);
  assert.match(cover[0], /overflow: "visible"/);
  assert.doesNotMatch(cover[0], /overflow: "hidden"/);
  assert.match(page, /Root Is Still Learning/);
});
test("cover footer follows content rather than overlapping the cards", () => {
  const footer = page.match(/  briefFooter: \{[\s\S]*?\n  \},/);
  assert.ok(footer);
  assert.match(footer[0], /marginTop: "24px"/);
});
