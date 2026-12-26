import test from "node:test";
import assert from "node:assert/strict";
import {reader,readGoogle} from "../lib/connect/google.server.js";
import {exchange} from "../lib/connect/workload.server.js";
import {getVercelOidcToken} from "@vercel/oidc";
const env={VERCEL:"1",VERCEL_ENV:"production",NODE_ENV:"production",
 ROOT_CONNECT_WIF_PROVIDER:"//iam.googleapis.com/projects/225742660426/locations/global/workloadIdentityPools/root-connect/providers/root-v2",
 ROOT_CONNECT_WIF_READER:"root-connect-sheets-reader@root-connect-prod-1092451795.iam.gserviceaccount.com"};
test("Vercel only selects a configured Production workload",()=>{
 assert.equal(typeof getVercelOidcToken,"function");
 assert.equal(reader(env).client_email,env.ROOT_CONNECT_WIF_READER);
 for(const change of [{VERCEL_ENV:"preview"},{VERCEL:""},{ROOT_CONNECT_WIF_PROVIDER:"https://example.invalid"},{ROOT_CONNECT_WIF_READER:"sheets-reader@root-connect-test.iam.gserviceaccount.com"},{ROOT_CONNECT_WIF_READER:""}])
   assert.throws(()=>reader({...env,...change}));
});
test("targeted identity, token separation and Sheets-only scope",async()=>{
 const account=reader(env);let i=0;
 const read=await readGoogle({file:"example",tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C",sickness_days:"D"}},"fictional",account,async(url,o)=>{
   assert.equal(o.redirect,"error");assert.equal(o.cache,"no-store");
   if(++i===1){
     assert.equal(url,"https://sts.googleapis.com/v1/token");
     assert.equal(JSON.parse(o.body).subjectToken,"fictional-id");
     assert.equal(JSON.parse(o.body).audience,account.audience);
     return Response.json({access_token:"grant"});
   }
   if(i===2){
     assert.equal(url,"https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/"+account.client_email+":generateAccessToken");
     assert.equal(o.headers.Authorization,"Bearer grant");
     assert.deepEqual(JSON.parse(o.body),{scope:["https://www.googleapis.com/auth/spreadsheets.readonly"],lifetime:"600s"});
     return Response.json({accessToken:"sheets",expireTime:new Date(Date.now()+600000).toISOString()});
   }
   assert.equal(url.hostname,"sheets.googleapis.com");assert.equal(o.headers.Authorization,"Bearer sheets");
   return Response.json({valueRanges:[["fictional"],["start","2025-01-01"],["end","2025-01-31"],["date","2025-02-01"],["days",0]].map(col=>({values:[col]}))});
 },async({audience})=>{assert.equal(audience,"https:"+account.audience);return "fictional-id"});
 assert.equal(i,3);assert.equal(read.rows[0].amount,0);
});
test("exchange errors are redacted and never fall back",async()=>{
 for(const bad of [()=>{throw Error("private detail")},()=>({}),()=>({access_token:"grant",accessToken:"stale",expireTime:"2001-01-01"})])
 await assert.rejects(exchange(reader(env),async()=>"fictional",bad),{message:"Google workload authentication unavailable. Check the authorised deployment."});
});