import {PGlite} from "@electric-sql/pglite";
import {btree_gist} from "@electric-sql/pglite/contrib/btree_gist";
import {readFile} from "node:fs/promises";
import {generateKeyPairSync} from "node:crypto";
import {createConnectHandler} from "../lib/connect/controller.server.js";
import {readGoogle} from "../lib/connect/google.server.js";
export async function pilot(live){
const db=new PGlite({extensions:{btree_gist}});
 const org='10000000-0000-4000-a000-000000000001',other=org.slice(0,-1)+'2';

 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create function auth.uid() returns uuid language sql as $$select '20000000-0000-4000-a000-000000000001'::uuid$$;
 create function root_workplace_access(uuid) returns boolean language sql as $$select $1='${org}' and current_setting('app.access')='allowed'$$;
 create table organisations(id uuid primary key);insert into organisations values ('${org}'),('${other}');
 create table organisation_actions(id uuid,organisation_id uuid,title text,status text,start_date date,completed_date date,review_date date);
 create table organisation_intervention_deliveries(organisation_id uuid,action_id uuid,delivery_status text);
 create table organisation_learning_reviews(id uuid default gen_random_uuid(),organisation_id uuid,review_date date,created_at timestamptz default now(),sickness_days numeric,turnover numeric,agency_spend numeric,overtime_hours numeric,vacancies numeric,created_by uuid,business_events text[],initiatives text[],business_event_notes text,initiative_notes text,watch_items text[],root_reflection text,confidence_label text);
 insert into organisation_learning_reviews values(gen_random_uuid(),'${org}',current_date-1,now(),0,null,null,null,5);`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261222190000_business_periods.sql',import.meta.url),'utf8'));
 await db.exec("set app.access='allowed';create function root_organisation_covered(uuid) returns boolean language sql as $$select current_setting('app.access')='allowed'$$;");
 await db.exec(await readFile(new URL('../supabase/migrations/20261224100000_root_connect.sql',import.meta.url),'utf8'));
 const employers=[{id:org,name:"Ash Grove Practice"},{id:other,name:"Birch Works Practice"}];
 const files=["test_ash_grove_sheet_01","test_birch_works_sheet_02"];
 const account=live?.account??{client_email:"fixture@example.invalid",private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey};
 const sheets=employers.map(({id},i)=>[[id],["From","2025-01-01","2025-02-01"],["To","2025-01-31","2025-02-28"],
   ["As at","2025-02-01","2025-03-01"],["Absence",i?17:0,i?6:8]]);
 const client=()=>({
  from(name){
   return {select(){return this},eq(k,id){this.org=id;return this},async order(){
    if(name==="organisations")return {data:employers};
    return {data:(await db.query("select * from root_connections where organisation_id=$1",[this.org])).rows}
   }}
  },
  async rpc(name,args){
    try{
     if(name==="root_connect_due")return {data:(await db.query("select root_connect_due() as due")).rows[0].due};
     const values=["org","actor","op","cid","expected","cfg","header","entries","fee"].map(k=>
       args[k]&&typeof args[k]==="object"?JSON.stringify(args[k]):args[k]);
     return {data:(await db.query("select root_connect_run($1,$2,$3,$4,$5,$6,$7,$8,$9) as result",values)).rows[0].result};
    }catch(error){return {error}}
  }
 });
 const handle=createConnectHandler({client,secret:()=>"test-only",getReader:()=>account,
   authorise:async r=>({authorised:r.headers.get("authorization")==="Bearer fixture",user:{id:"20000000-0000-4000-a000-000000000001",email_confirmed_at:"verified"}}),
   read:live?.read??((cfg,id)=>readGoogle(cfg,id,account,async (url,options)=>{
     if(String(url)==="https://oauth2.googleapis.com/token")return Response.json({access_token:"test-only"});
     const index=files.indexOf(cfg.file);
     if(index<0||url.host!=="sheets.googleapis.com"||options.method||options.headers.Authorization!=="Bearer test-only")return new Response("",{status:403});
     return Response.json({valueRanges:sheets[index].map(col=>({values:[col]}))});
   }))
 });
 const call=async(body,token="fixture")=>handle(new Request("http://localhost",{method:"POST",headers:{authorization:"Bearer "+token},body:JSON.stringify(body)}));
 return {call,db,employers,files,sheets,client};
}
