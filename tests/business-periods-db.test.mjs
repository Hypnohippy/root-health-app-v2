import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readFile } from 'node:fs/promises';
test('isolated business ledger, covered roles, rollback and correction history',async()=>{
 const db=new PGlite({extensions:{btree_gist}});
 const org='10000000-0000-4000-a000-000000000001',other=org.slice(0,-1)+'2';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql as $$select '20000000-0000-4000-a000-000000000001'::uuid$$;
 create function root_workplace_access(uuid) returns boolean language sql as $$select $1='${org}' and current_setting('app.access')='allowed'$$;
 create table organisations(id uuid primary key);insert into organisations values ('${org}'),('${other}');
 create table organisation_actions(id uuid,organisation_id uuid,title text,status text,start_date date,completed_date date,review_date date);
 create table organisation_intervention_deliveries(organisation_id uuid,action_id uuid,delivery_status text);
 create table organisation_learning_reviews(id uuid,organisation_id uuid,review_date date,created_at timestamptz,sickness_days numeric,turnover numeric,agency_spend numeric,overtime_hours numeric,vacancies numeric);
 insert into organisation_learning_reviews values(gen_random_uuid(),'${org}',current_date,now(),0,null,null,null,5);`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261222190000_business_periods.sql',import.meta.url),'utf8'));
 const read=async(o=org)=>(await db.query('select business_periods($1) as data',[o])).rows[0].data;
 const save=(rows,o=org,settings=null)=>db.query('select record_business_periods($1,$2::jsonb,$3::jsonb)',[o,JSON.stringify(rows),settings&&JSON.stringify(settings)]);
 const row={measure:'departures',amount:0,period_start:'2024-01-01',period_end:'2024-01-31',measured_on:'2024-02-01'};
 await db.exec("set role anon;set app.access='allowed'");
 await assert.rejects(read());await db.exec("set role authenticated");
 await assert.rejects(read(other));await assert.rejects(save([row],other));
 await assert.rejects(db.query("select * from organisation_business_measurements"));
 await save([row],org,{adoption:'2024-01-01',financial_month:1,effective_on:'2023-12-01',departure:4000});
 const first=await read();assert.equal(first.rows.length,1);assert.equal(first.legacy.sickness_days.value,0);
 assert.equal(first.costs[0].departure,4000);assert.equal(first.adoption,'2024-01-01');
 await assert.rejects(save([{...row,measure:'headcount'},row]));
 assert.equal((await read()).rows.length,1);
 const correction={...row,amount:2,supersedes:first.rows[0].id,reason:'Final count'};
 await save([correction]);await assert.rejects(save([correction]));
 const changed=await read();assert.equal(changed.rows.length,2);assert.equal(changed.rows.find(r=>!r.replaced_at).amount,2);
 await db.exec("set app.access='revoked'");await assert.rejects(read());await assert.rejects(save([]));
 }finally{await db.close()}
});
