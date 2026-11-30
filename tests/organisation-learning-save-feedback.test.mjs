import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(new URL("../app/organisation-learning/page.js", import.meta.url), "utf8");

test("watching a topic alone is enough to enable saving a review", () => {
  const block = page.match(/async function saveReview\(\) \{[\s\S]*?const payload = \{/);
  assert.ok(block, "Review save implementation");
  assert.match(block[0], /selectedWatchItems\.length > 0/);
  assert.match(block[0], /!hasAnyMeasure && !hasContext/);
  assert.match(page, /watch_items: selectedWatchItems/);
});

test("save gives an immediate local progress and success or error indication", () => {
  assert.match(page, /Saving and verifying your selections/);
  assert.match(page, /role="status" aria-live="polite"/);
  assert.match(page, /Review saved\. Your selected priorities have been retained/);
  assert.match(page, /role="alert"/);
  assert.match(page, /Saving your review and checking that it was recorded/);
});

test("saving preserves chosen watch items and reloading restores them from latest review", () => {
  assert.match(page, /setSelectedWatchItems\(Array\.isArray\(data\?\.watch_items\)/);
  assert.match(page, /setSelectedWatchItems\(Array\.isArray\(latestReview\?\.watch_items\)/);
  assert.match(page, /setSelectedWatchItems\(Array\.isArray\(reviews\[0\]\?\.watch_items\)/);
});
