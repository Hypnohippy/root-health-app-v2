import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const page=await readFile(new URL("../app/playbook/page.js",import.meta.url),"utf8");
test("Extracted Playbook title removes leading and trailing Markdown emphasis",()=>{
  assert.match(page,/\.replace\(\/\^\(\?:\\s\*\\\*\\\*\\s\*\)\+\//);
  assert.match(page,/\.replace\(\/\(\?:\\s\*\\\*\\\*\)\+\\s\*\$\//);
  assert.match(page,/const displayTitle = useEmbedded \? embeddedTitle : recordTitle/);
  assert.match(page,/return \{ title: displayTitle, content \}/);
});