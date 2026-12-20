import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {readSpreadsheet} from '../lib/readSpreadsheet.js';
import {recordRows,validateBatch,importHistory,performance,windowFor,around,preceding,evidenceText} from '../lib/businessPeriods.js';
import {recordedPair} from '../lib/organisationLearningHistory.js';
import {fictional,readPeriods,coachPeriods} from '../lib/businessSource.js';

const jan=['2024-01-01','2024-01-31'],feb=['2024-02-01','2024-02-29'];
const data={rows:[...recordRows({sickness_days:31,departures:5,agency_spend:20,overtime_hours:0,vacancies:3,headcount:100},...jan),
 ...recordRows({sickness_days:29,departures:2,agency_spend:'',vacancies:0,headcount:200},...feb)],
 costs:[{id:1,effective_on:jan[0],sickness:100,departure:4000},{id:2,effective_on:'2024-03-01',sickness:200}]};
test('legacy sparse reviews retain explicit zero and date',()=>{
 assert.deepEqual(recordedPair([{n:2},{n:0,review_date:'2020-01-01'},{n:null}],'n'),{current:0,previous:2,date:'2020-01-01'});
});
test('ISO week, calendar, financial, quarterly and rolling boundaries',()=>{
 assert.deepEqual(windowFor('week','2024-01-03'),['2024-01-01','2024-01-07']);
 assert.deepEqual(windowFor('financial','2024-03-10',4),['2023-04-01','2024-03-31']);
 assert.deepEqual(windowFor('year','2024-02-29'),['2024-01-01','2024-12-31']);
 assert.deepEqual(windowFor('quarter','2024-02-29'),['2024-01-01','2024-03-31']);
 assert.deepEqual(windowFor('rolling','2024-02-29'),['2023-03-01','2024-02-29']);
 assert.deepEqual(preceding(feb,'month'),jan);
 assert.deepEqual(around('2024-02-01','1m'),[jan,feb]);
 assert.deepEqual(around('2024-01-10',2),[['2024-01-08','2024-01-09'],['2024-01-10','2024-01-11']]);
});
test('latest date is independent of entry order and partial blanks',()=>{
 const r=performance(data,jan,feb);
 assert.equal(r.latest.agency_spend.value,20);
 assert.equal(r.latest.agency_spend.end,jan[1]);
 assert.equal(r.after.items.agency_spend.value,null);
 assert.equal(r.after.items.vacancies.value,0);
 assert.equal(r.before.items.overtime_hours.value,0);
 assert.equal(r.changes.turnover.difference,-4);
 assert.equal(r.changes.sickness_days.normalised.percent,-50);
 assert.equal(r.estimates.sickness_days.gbp,200);
 assert.equal(r.estimates.departures.gbp,12000);
 assert.equal(r.estimates.total,undefined);
});
test('totals, day-weighted denominator, no snapshot summation, incomplete and split periods',()=>{
 const r=performance(data,[jan[0],feb[1]],['2024-03-01','2024-03-31']);
 assert.equal(r.before.items.headcount.value,148.3333);
 assert.equal(r.before.items.departures.value,7);
 assert.equal(r.before.items.sickness_days.value,60);
 assert.equal(r.before.items.vacancies.value,0);
 assert.equal(r.before.items.agency_spend.complete,false);
 assert.equal(r.after.items.vacancies.complete,false);
 assert.deepEqual(r.changes,{});
 const x=performance(data,['2024-01-15',jan[1]],feb);
 assert.equal(x.before.items.sickness_days.split,true);
 assert.equal(x.before.items.sickness_days.value,null);
});
test('zero comparisons and no denominator produce no fabricated percentage',()=>{
 const r=performance({rows:[...recordRows({departures:0,headcount:0},...jan),...recordRows({departures:2},...feb)]},jan,feb);
 assert.equal(r.changes.departures.percent,null);
 assert.equal(r.before.items.turnover.value,null);
 assert.equal(r.after.items.turnover.value,null);
});
test('correction history and same-measure overlap guards',()=>{
 const prior={...data.rows[0],id:'a'};
 assert.throws(()=>validateBatch([prior],[prior]));
 assert.throws(()=>validateBatch([], [prior,prior]));
 const revised={...prior,id:'b',supersedes:'a',amount:44};
 validateBatch([prior],[revised]);
 assert.equal(performance({rows:[{...prior,replaced_at:'2025'},revised]},jan,feb).before.items.sickness_days.value,44);
 assert.throws(()=>recordRows({departures:0.5},...jan));
 assert.throws(()=>recordRows({agency_spend:-1},...jan));
 assert.throws(()=>recordRows({sickness_days:1},'2024-02-30',feb[1]));
});
for(const type of ['csv','xls','xlsx'])test(type+' bulk historical import',()=>{
 const sheet=XLSX.utils.aoa_to_sheet([['Period start','Period end','Sickness days','Staff departures','Average workforce'],[...jan,0,1,80],[...feb,4,'',90]]);
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'Periods');
 const buffer=XLSX.write(book,{type:'array',bookType:type});
 const source=readSpreadsheet(XLSX,'history.'+type,buffer,{cellDates:true,raw:true});
 const rows=importHistory(XLSX.utils.sheet_to_json(source.Sheets[source.SheetNames[0]]));
 assert.equal(rows.length,5);assert.equal(rows[0].amount,0);validateBatch([],rows);
});
test('Ask Root receives calculated evidence only and ignores arbitrary range text',async()=>{
 const client={rpc:async()=>({data})};
 const output=await coachPeriods(client,'org',[...jan,...feb]);
 assert.match(output,/selected/);
 assert.ok(!evidenceText(data,['inject']).includes('inject'));
 if(fictional){
  const a=await readPeriods();a.rows.pop();const b=await readPeriods();
  assert.equal(b.rows.length,a.rows.length+1);assert.equal(b.events[0].status,'delivered');
  assert.ok(b.rows.some(r=>r.period_end<b.adoption));
 }
});

test('dated prices never create a combined savings claim or price a partial window',()=>{
 const x=performance({...data,costs:[...data.costs,{id:9,effective_on:'2024-02-01',sickness:0}]},jan,feb);
 assert.equal(x.estimates.sickness_days.gbp,0);
 assert.equal(x.estimates.departures,undefined);
 assert.deepEqual(performance(data,jan,['2024-02-01','2024-02-27']).estimates,{});
 assert.deepEqual(performance(data,jan,jan).changes,{});
});
test('milestones exclude plans and use only definite measurement windows',()=>{
 const report=evidenceText({...data,adoption:'2024-02-01',events:[{planned:'2024-03-01',date:null,title:'NOT_FOR_AI'}]});
 assert.doesNotMatch(report,/NOT_FOR_AI|"delivery":/);
 assert.match(report,/"adoption":/);
 assert.deepEqual(around("2024-02-15","1m"),[jan,["2024-03-01","2024-03-31"]]);
});
test('historical entry and custom dates cannot counterfeit complete business evidence',()=>{
 assert.throws(()=>importHistory([{"Period start":"01/04/2020","Period end":"2020-04-30","Staff departures":2}]));
 assert.throws(()=>recordRows({sickness_days:"   "},...jan));
 assert.equal(evidenceText(data,['2025-01-01','2025-02-01','2025-01-01','2025-02-01']).includes('"selected"'),false);
});
