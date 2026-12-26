import test from "node:test";
import assert from "node:assert/strict";
import {scheduledHandler} from "../lib/connect/hosted.server.js";
import {readGoogle,reader} from "../lib/connect/google.server.js";
const env={VERCEL:"1",VERCEL_ENV:"production",NODE_ENV:"production",CRON_SECRET:"a".repeat(36),
 ROOT_CONNECT_SCHEDULE_ENABLED:"1",NEXT_PUBLIC_SUPABASE_URL:"https://witkwlgldxjwwxmpcyva.supabase.co",
 ROOT_CONNECT_WIF_PROVIDER:"//iam.googleapis.com/projects/225742660426/locations/global/workloadIdentityPools/root-connect/providers/root-v2",ROOT_CONNECT_WIF_READER:"root-connect-sheets-reader@root-connect-prod-1092451795.iam.gserviceaccount.com"};
const req=(token=env.CRON_SECRET,method="GET")=>new Request("http://localhost/api/cron/root-connect",{method,headers:{authorization:"Bearer "+token}});
test("scheduler denies unrelated requests before opening the database",async()=>{
 let calls=0;
 for(const [changes,request,code] of [
  [{ROOT_CONNECT_SCHEDULE_ENABLED:"0"},req(),404],[{CRON_SECRET:""},req(),404],[{},req("x".repeat(36)),401],
  [{},req("","HEAD"),405],[{VERCEL_ENV:"preview"},req(),503],[{ROOT_CONNECT_WIF_READER:"bad"},req(),503],
  [{NEXT_PUBLIC_SUPABASE_URL:"https://demo.invalid"},req(),503]]){
  const res=await scheduledHandler({env:{...env,...changes},client(){calls++}})(request);
  assert.equal(res.status,code);assert.equal(await res.text(),"");
 }
 assert.equal(calls,0);
});
test("bounded dispatch and redacted errors",async()=>{
 let n=0;
 const run=async()=>({ok:++n!==1});
 const exec=scheduledHandler({env,client:()=>({}),run});
 const response=await exec(req());
 assert.equal(n,20);assert.equal(response.status,503);assert.equal(await response.text(),"");
 let t=0;
 await scheduledHandler({env,client:()=>({}),run,clock:()=>t+=25000})(req());assert.equal(n,22);
});
test("two simulated Vercel invocations 15 minutes apart use freshly exchanged credentials",async t=>{
 t.mock.timers.enable({apis:["Date"],now:Date.UTC(2026,1,1)});
 let pending=true,round=0;const observed=[];
 const read=()=>readGoogle({file:"fictional",tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C",sickness_days:"D"}},"fictional",reader(env),async(url,o)=>{
  if(String(url).includes("sts.googleapis.com")){
   assert.equal(JSON.parse(o.body).subjectToken,"id"+round);return Response.json({access_token:"grant"+round});
  }
  if(String(url).includes("iamcredentials.googleapis.com")){
   assert.equal(o.headers.Authorization,"Bearer grant"+round);
   return Response.json({accessToken:"sheet"+round,expireTime:new Date(Date.now()+600000).toISOString()});
  }
  observed.push(o.headers.Authorization);
  return Response.json({valueRanges:[["fictional"],["start","2025-01-01"],["end","2025-01-31"],["date","2025-02-01"],["days",1]].map(col=>({values:[col]}))});
 },async()=>"id"+(++round));
 const exec=scheduledHandler({env,client:()=>({}),run:async()=>{
  if(!pending)return null;
  pending=false;await read();return {ok:true};
 }});
 assert.equal((await exec(req())).status,204);
 t.mock.timers.tick(900000);pending=true;assert.equal((await exec(req())).status,204);
 assert.deepEqual(observed,["Bearer sheet1","Bearer sheet2"]);
});
