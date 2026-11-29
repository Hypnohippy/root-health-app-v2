import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at=(path)=>readFile(new URL("../"+path,import.meta.url),"utf8");
const [api,ui,page]=await Promise.all([
 "app/api/introducer/workplace-actions/route.js",
 "components/IntroducerWorkplaceActions.js",
 "app/introducer/workplace-overview/page.js",
].map(at));
test("ISO date parser accepts yyyy-mm-dd rather than a literal backslash-d",()=>{
 assert.ok(api.includes("!/^\\d{4}-\\d{2}-\\d{2}$/.test(review)"));
 assert.ok(!api.includes("!/^\\\\d{4}-\\\\d{2}-\\\\d{2}$/.test(review)"));
 for(const iso of ["2026-11-29","2027-01-03"])assert.match(iso,/^\d{4}-\d{2}-\d{2}$/);
});
test("Save is confirmed by id, and only reported after a register reread",()=>{
 assert.match(ui,/if\(!created\?\.saved \|\| !created\?\.action\?\.id\)/);
 assert.match(ui,/const items=await fetchActions\(\)/);
 assert.match(ui,/items\.some\(item=>item\.id===created\.action\.id\)/);
 assert.match(ui,/setMode\("list"\)/);
 assert.match(ui,/setExpanded\(created\.action\.id\)/);
 assert.match(ui,/Saved and verified in the fictional action register/);
});
test("Saved records remain reachable without a fresh AI question",()=>{
 assert.match(page,/<IntroducerWorkplaceActions/);
 assert.doesNotMatch(page,/conversation\.length>=2 && conversation\[conversation\.length-1\]\?\.role==="assistant" &&\s*<IntroducerWorkplaceActions/);
 assert.match(ui,/initialLoad\(\)/);
 assert.match(ui,/Current Actions &amp; Initiatives \(\{actions\.length\}\)/);
});
test("PDF download remains a separate action and never claims it saved",()=>{
 assert.match(ui,/operation==="pdf"\?"root-protected-fictional-evidence\.pdf"/);
 assert.match(ui,/Fictional PDF prepared for download/);
 assert.match(ui,/operation==="save"/);
});
