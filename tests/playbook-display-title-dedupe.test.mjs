import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../app/playbook/page.js",import.meta.url),"utf8");
test("Playbook derives specific plan heading from embedded Title while preserving saved content",()=>{
  assert.match(page,/function playbookDisplay\(entry\)/);
  assert.match(page,/Title\\s\*:/);
  assert.match(page,/const displayTitle = useEmbedded \? embeddedTitle : recordTitle/);
  assert.match(page,/content = clean\.join/);
  assert.match(page,/return \{ title: displayTitle, content \}/);
  assert.match(page,/\{display\.title\}<\/strong>/);
  assert.match(page,/\{display\.title\}<\/h2>/);
  assert.match(page,/<PlaybookContent content=\{display\.content\} \/>/);
});
test("Editing and history continue to receive original plan content",()=>{
  assert.match(page,/currentContent: entryForReview\.content/);
  assert.match(page,/content: reviewPreview/);
  assert.match(page,/loadVersionHistory\(entry\.id\)/);
});
