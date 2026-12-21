import test from "node:test";
import assert from "node:assert/strict";
import {checkInPage} from "../lib/checkInArchive.js";
import {latestFigures,evidenceText,recordRows} from "../lib/businessPeriods.js";
const {buildOrganisationSnapshot}=await import('../lib/rootOrganisationEngine.js');
const {optionalMeasures}=await import('../lib/checkInPriorities.js');
const {WATCH_PRIORITIES}=await import('../lib/rootOrganisationPriorities.js');
const members=Array.from({length:5},(_,i)=>({id:'m'+i,user_id:'u'+i,profile_key:'f'+i,organisation_id:'o',role:'employee',activated_at:'2026-08-01'}));
const assessments=members.flatMap((m,i)=>[0,1].map(j=>({id:m.id+'-'+j,organisation_id:'o',profile_key:m.profile_key,assessment_type:j?'checkin':'baseline',created_at:j?'2026-12-01':'2026-09-01',stress_score:i===0?8:null,burnout_score:4,sleep_score:5,recovery_score:5-j,mood_score:4,focus_score:4+j,optional_scores:Object.fromEntries(optionalMeasures.map(({key},k)=>[key,k===1&&i>2?'na':4+(i%3)+j*([1,-1,2,0,-1,0,-1,-2,0,1,0][k])]))})));
const latest={review_date:'2026-12-02',created_at:'2026-12-02',watch_items:[...WATCH_PRIORITIES,'Other: Shift swaps'],business_events:['Recruitment drive'],initiatives:['Manager training']};

test("a sparse measure cannot reveal a small group or count null as zero",()=>{
 const report=buildOrganisationSnapshot({organisation:{id:"o"},members,assessments});
 const stress=report.metricResults.find(x=>x.key==="stress_score");
 assert.equal(stress.start,null);
 assert.equal(stress.current,null);
 assert.equal(stress.matchedParticipantCount,null);
 assert.equal(report.metricResults.find(x=>x.key==="burnout_score").current,4);
 const strangers=buildOrganisationSnapshot({organisation:{id:"o"},members:[],assessments});
 assert.equal(strangers.baselineSuppressed,true);
});
test("dated evidence wins over legacy figures everywhere, including zero",()=>{
 const periods={events:[],context:[],rows:[
 ...recordRows({sickness_days:20},"2025-01-01","2025-01-31"),
 ...recordRows({sickness_days:0},"2025-02-01","2025-02-28")]};
 const report=buildOrganisationSnapshot({organisation:{id:"o"},members,assessments,periods,
 organisationReviews:[{...latest,sickness_days:92,watch_items:["Sickness absence"]}]});
 const item=report.organisationLearning.measures.find(m=>m.key==="sickness_days");
 assert.equal(item.current,0);
 assert.equal(item.previous,20);
 assert.equal(item.change,latestFigures(periods).sickness_days.change);
 assert.match(evidenceText(periods),/latestRecorded/);
 assert.match(report.organisationLearning.priorityFocus[0].detail,/0 days/);
});
test("older owner history stays paged, including contributed entries",async()=>{
 const identity={profileKey:"a",userId:"u"};
 const resolve=async()=>({ok:true,context:identity});
 const client={from(){return this},select(){return this},order(){return this},
 eq(k,v){assert.equal(k,"profile_key");assert.equal(v,"a");return this},
 range(a,b){assert.equal(a,100);assert.equal(b,120);return {data:[{id:"old",optional_scores:{example:0}}]}}};
 assert.equal((await checkInPage(client,identity,5,resolve)).rows[0].id,"old");
 await assert.rejects(checkInPage(client,{...identity,userId:"other"},5,resolve));
});
