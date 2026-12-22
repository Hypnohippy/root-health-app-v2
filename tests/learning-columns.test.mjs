import test from "node:test";
import assert from "node:assert/strict";
import {suggestMapping,mapFile} from "../lib/learningColumns.js";
import {performance,validateBatch,recordRows} from "../lib/businessPeriods.js";
const jan=["2024-01-01","2024-01-31"],feb=["2024-02-01","2024-02-29"];
test("mixed sources retain zero and skip missing values and private fields",()=>{
 const headers=["Period start","Period end","Sickness days","Agency spend","Name","Turnover %","Event","Initiative"];
 const m=suggestMapping(headers);
 const file=mapFile([[...jan,0,"","private",5,"Peak trading","training"]],m,[]);
 assert.equal(file.rows.length,2);
 assert.equal(file.rows[0].amount,0);
 assert.equal(file.unknown.length,1);
 assert.equal(JSON.stringify(file).includes("private"),false);
 const confirmed=mapFile([[...jan,0,"","private",5,"Peak trading","training"]],m,[],{"initiative:training":"Manager training"});
 assert.equal(confirmed.context.length,2);
 assert.throws(()=>validateBatch([],confirmed.rows.concat(recordRows({sickness_days:0},...jan))));
 assert.throws(()=>mapFile([[1,2]],["departures","departures"],jan));
});
test("reported turnover is never summed or mixed with calculated rates",()=>{
 const rows=[...recordRows({reported_turnover:0},...jan),...recordRows({reported_turnover:6,departures:2,headcount:50},...feb)];
 const x=performance({rows},jan,feb);
 assert.equal(x.before.items.turnover.value,0);
 assert.equal(x.after.items.turnover.value,4);
 assert.equal(x.changes.turnover,undefined);
 assert.equal(performance({rows},jan,[jan[0],feb[1]]).after.items.reported_turnover.value,null);
});
test("undated single row uses selected period and repeated columns fail closed",()=>{
 assert.equal(mapFile([[4]],["departures"],jan).rows[0].period_end,jan[1]);
 assert.throws(()=>mapFile([[4,""]],["departures","end"],jan));
});
