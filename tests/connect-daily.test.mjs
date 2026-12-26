import test from "node:test";
import assert from "node:assert/strict";
import {pilot} from "./connect-fixture.mjs";
import {syncDue,runDailyWorker} from "../lib/connect/daily.server.js";
import {parseSheet} from "../lib/connect/sheets.js";
import {fingerprint} from "../lib/connect/google.server.js";

test("opt-in daily processing, corrections, retry, pause and disconnect",async()=>{
 const {db,client,call,files,employers,sheets}=await pilot();
 try{
  const org=employers[0].id;
  const body={org,file:files[0],tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C",sickness_days:"D"},commercial:true,authorised:true};
  const preview=await (await call({...body,op:"preview"})).json();
  assert.equal((await call({...body,op:"apply",expires:preview.expires,proof:preview.proof})).status,200);
  const state=async()=> (await db.query("select * from root_connections")).rows[0];
  const cid=(await state()).id;
  const update=async(op,consent=true)=>call({org,cid,op,zone:"Europe/London",dailyConsent:consent,authorised:true});
  const due=()=>db.exec("update root_connections set next_run=now()-interval '1 minute'");
  const read=async(cfg,id)=>{
    assert.equal(id,org);
    return {schema:fingerprint(sheets[0].slice(1).map(s=>s[0])),
      rows:parseSheet(cfg,id,sheets[0].map((s,i)=>({values:[i?s.slice(1):s]})))};
  };
  assert.equal((await update("schedule",false)).status,409);
  assert.equal((await state()).next_run,null);
  assert.equal((await update("schedule")).status,200);
  assert.equal(await syncDue(client(),read),null);
  await due();
  await db.exec("set app.access='expired'");
  assert.equal(await syncDue(client(),read),null);
  await db.exec("set app.access='allowed'");
  sheets[0][4][1]=4;
  const abort=new AbortController();
  const reports=[];
  await runDailyWorker(client(),{read,signal:abort.signal,report:x=>{reports.push(x);abort.abort()}});
  assert.equal(reports[0].amended,1);
  assert.equal(await syncDue(client(),read),null);
  const success=(await state()).last_success;
  await due();
  assert.equal((await syncDue(client(),async()=>{throw Error("transient")})).ok,false);
  assert.deepEqual((await state()).last_success,success);
  assert.equal(await syncDue(client(),read),null);
  await due();
  const retries=await Promise.all([syncDue(client(),read),syncDue(client(),read)]);
  assert.equal(retries.filter(Boolean).length,1);
  assert.equal(retries.find(Boolean).unchanged,2);
  assert.equal((await state()).last_error,null);
  assert.equal((await update("pause")).status,200);
  assert.equal((await state()).next_run,null);
  await update("schedule");await due();
  sheets[0][4][1]=8;
  const stale=await syncDue(client(),async(...args)=>{await update("disconnect");return read(...args)});
  assert.equal(stale.ok,false);
  assert.equal((await state()).next_run,null);
  assert.equal((await db.query("select count(*)::int as n from organisation_business_measurements")).rows[0].n,3);
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select root_connect_due()"),/permission denied/);
 }finally{await db.close()}
});
