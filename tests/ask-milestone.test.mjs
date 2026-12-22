import test from "node:test";
import assert from "node:assert/strict";
import {evidenceText,around,recordRows} from "../lib/businessPeriods.js";
const data={rows:recordRows({agency_spend:0},"2025-01-01","2025-03-31"),
 events:[{title:"Workshop",date:"2025-07-14",status:"delivered"}],
 context:[{kind:"initiative",date:"2025-04-01",title:"Manager training"}],adoption:"2025-01-01"};
const selected=choice=>{
 const text=evidenceText(data,{...choice,measure:"agency_spend",value:9000});
 return JSON.parse(text.slice(text.indexOf("{"))).comparisons.selected;
};
test("use authorised milestones and derive dates and values server-side",()=>{
 for(const marker of [data.context[0],{...data.events[0],kind:"Intervention"},{kind:"Adoption",title:"Root",date:data.adoption}]){
   const evidence=selected(marker);
   assert.equal(evidence.measure,"agency_spend");
   assert.deepEqual([[evidence.before.from,evidence.before.to],[evidence.after.from,evidence.after.to]],around(marker.date,"3m"));
   assert.equal(evidence.value,undefined);
 }
 assert.equal(selected(data.context[0]).before.items.agency_spend.value,0);
 assert.equal(selected({...data.context[0],title:"Unknown employer input"}),undefined);
 assert.equal(selected({...data.context[0],date:"2024-01-01"}),undefined);
});
