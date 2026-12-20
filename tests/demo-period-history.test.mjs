import test from "node:test";
import assert from "node:assert/strict";
import {demoPeriods} from "../lib/businessSource.js";
import {demoDelta,history} from "../lib/demoPeriodHistory.js";
import {recordRows,performance} from "../lib/businessPeriods.js";

test("fictional review replay is presenter and grant scoped, including corrections",async()=>{
 const rows=recordRows({sickness_days:0},"2022-01-01","2022-01-31");
 const change=demoDelta(demoPeriods(),rows,{}, {business_events:["Peak trading"]});
 const clauses=[];
 const query={select(){return this},eq(...args){clauses.push(args);return this},gt(){return this},order(){return this},limit(){return {data:[change]}}};
 const loaded=await history({admin:{from:()=>query},grant:{demoOrganisationId:"demo"},userId:"presenter"});
 assert.deepEqual(clauses,[["organisation_id","demo"],["created_by","presenter"]]);
 assert.equal(loaded.rows[0].amount,0);
 assert.throws(()=>demoDelta(loaded,rows));
 assert.throws(()=>demoDelta(loaded,[{...rows[0],supersedes:"other",reason:"Fix"}]));
 assert.equal(demoDelta(loaded,[{...rows[0],supersedes:loaded.rows[0].id,reason:"Fix",amount:1}]).demo_revision,2);
 const comparison=performance(loaded,["2024-01-01","2024-12-31"],["2025-01-01","2025-12-31"]);
 assert.ok(comparison.estimates.sickness_days.gbp>0);
});
