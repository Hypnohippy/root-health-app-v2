import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/executive-review/page.js", import.meta.url), "utf8");

test("all executive report wrappers grow and never hide overflowing text", () => {
  for (const key of ["executiveBriefPage", "coverPage", "reportPage", "finalPage"]) {
    const block = page.match(new RegExp("  " + key + ": \\{([\\s\\S]*?)\\n  \\},"));
    assert.ok(block, key + " style exists");
    assert.match(block[1], /height: "auto"/, key);
    assert.match(block[1], /maxHeight: "none"/, key);
    assert.match(block[1], /overflow: "visible"/, key);
    assert.doesNotMatch(block[1], /overflow: "hidden"/, key);
  }
});
test("all report sections still render their original content", () => {
  for (const section of ["What Root knows today", "What would increase confidence", "How to read this report", "How success will be measured", "Executive Closing Summary"]) {
    assert.ok(page.includes(section) || page.toLowerCase().includes(section.toLowerCase()), section);
  }
});
test("print output is not clipped by any fixed report page height", () => {
  assert.match(page, /@media print/);
  assert.match(page, /max-height: none !important/);
  assert.match(page, /overflow: visible !important/);
});
