import {test} from "node:test";
import assert from "node:assert/strict";
import {pilot} from "./connect-fixture.mjs";
import {createCipheriv,randomBytes} from "node:crypto";
import {reader} from "../lib/connect/google.server.js";
import {parseSheet,sheetConfig} from "../lib/connect/sheets.js";

test("the server can open a sealed test reader and rejects a different secret",()=>{
 const key=randomBytes(32),iv=randomBytes(12);
 const cipher=createCipheriv("aes-256-gcm",key,iv);
 const account={type:"service_account",client_email:"reader@test.iam.gserviceaccount.com",private_key:"fixture"};
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(account)),cipher.final()]);
 const env={ROOT_CONNECT_KEY:key.toString("base64"),ROOT_CONNECT_READER:[iv,cipher.getAuthTag(),ciphertext].map(x=>x.toString("base64")).join(".")};
 assert.deepEqual(reader(env),account);
 assert.throws(()=>reader({...env,ROOT_CONNECT_KEY:randomBytes(32).toString("base64")}),/not configured/);
});

test("maps Sheets date serials, skips blanks and rejects duplicate mappings",()=>{
 const columns={period_start:"A",period_end:"B",measured_on:"C",agency_spend:"D",overtime_hours:"E"};
 const cfg=sheetConfig({file:"https://docs.google.com/spreadsheets/d/test_ash_grove_sheet_01/edit#gid=0",tab:"Totals",columns});
 const ranges=["org",45658,45688,45689,"",0].map(v=>({values:[[v]]}));
 const rows=parseSheet(cfg,"org",ranges);
 assert.equal(rows.length,1);assert.equal(rows[0].measure,"overtime_hours");
 assert.equal(rows[0].period_start,"2025-01-01");assert.equal(rows[0].amount,0);
 assert.throws(()=>sheetConfig({...cfg,columns:{...columns,agency_spend:"B"}}),/distinct/);
});
test("two isolated employers using the real ledger and simulated Google HTTP",async()=>{
 const {db,call,employers,files,sheets}=await pilot();
 try{
 const send=async(body,status=200)=>{
   const response=await call(body);const data=await response.json();
   assert.equal(response.status,status,JSON.stringify(data));return data;
 };
 assert.equal((await call({op:"employers"},"employee")).status,403);
 const connection=i=>({org:employers[i].id,file:files[i],tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C",sickness_days:"D"},authorised:true,commercial:true});
 const preview=body=>send({...body,op:"preview"});
 const apply=(body,p,status)=>send({...body,op:"apply",expires:p.expires,proof:p.proof},status);
 const rows=async org=>(await db.query("select * from organisation_business_measurements where organisation_id=$1 and replaced_at is null order by period_start",[org])).rows;
 const one=connection(0),two=connection(1);
 await send({...one,op:"preview",commercial:false},409);
 await send({...one,op:"preview",file:two.file},409);
 const a=await preview(one);
 assert.equal(a.rows[0].amount,0);assert.equal((await rows(one.org)).length,0);
 await apply(two,a,409);
 await apply(one,a);
 const b=await preview(two);await apply(two,b);
 const list=async org=>(await send({op:"list",org})).connections;
 const cid=(await list(one.org))[0].id;
 const current={org:one.org,cid,authorised:true};
 sheets[0][4][0]="Changed heading";
 await send({...current,op:"preview"},409);
 sheets[0][4][0]="Absence";
 await send({...current,org:two.org,op:"preview"},409);
 const repeat=await apply(current,await preview(current));assert.equal(repeat.summary.unchanged,2);
 const stale=await preview(current);
 sheets[0][4][1]=3;
 await apply(current,stale,409);
 assert.equal((await apply(current,await preview(current))).summary.amended,1);
 assert.ok((await rows(one.org))[0].supersedes);
 assert.equal(Number((await rows(two.org))[0].amount),17);
 sheets[0][4].pop();await send({...current,op:"preview"},409);
 sheets[0][4].push(8);
 await db.exec("set app.access='expired'");
 await send({...current,op:"preview"},409);
 await db.exec("set app.access='allowed'");
 const pending=await preview(current);
 await send({...current,op:"disconnect"});
 await apply(current,pending,409);
 assert.equal((await rows(one.org)).length,2);
 assert.equal((await list(two.org))[0].disconnected_at,null);
 const report=(await db.query("select business_periods($1) as value",[one.org])).rows[0].value;
 assert.equal(report.rows.length,3);
 await db.exec("set role authenticated");
 await assert.rejects(db.query("select * from root_connections"),/permission denied/);
 await assert.rejects(db.query("select root_connect_run(null,null,null,null,null,null,null,null,null)"),/permission denied/);
 }finally{await db.close()}
});
