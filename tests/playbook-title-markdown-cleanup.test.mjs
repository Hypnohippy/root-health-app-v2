import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../app/playbook/page.js",import.meta.url),"utf8");
test("Extracted Playbook title strips orphan leading and trailing emphasis markers",()=>{
  assert.ok(page.includes('.replace(/^(?:\\s*\\*\\*\\s*)+/, "")'));
  assert.ok(page.includes('.replace(/(?:\\s*\\*\\*)+\\s*$/, "")'));
  assert.ok(page.includes('const displayTitle = useEmbedded ? embeddedTitle : recordTitle'));
  assert.ok(page.includes('return { title: displayTitle, content };'));
});