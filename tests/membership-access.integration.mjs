// Opt in only against the disposable local clone with Auth and PostgREST on loopback.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { getRootDestination } from "../lib/rootNavigator.js";

test("membership lifecycle with real authenticated sessions", {skip:process.env.ROOT_TEST_DEPARTURES !== "local"}, async t => {
  const sql = input => execFileSync("docker", ["exec","-i","supabase_db_root-v2-rls-auth-check-20261215",
    "psql","-X","-qAt","-U","postgres","-d","departures_189","-v","ON_ERROR_STOP=1"], {input,encoding:"utf8"}).trim();
  const auth = "http://127.0.0.1:55732";
  const rest = "http://127.0.0.1:55731";
  const proxy = createServer(async (req,res) => {
    const base = req.url.startsWith("/auth/v1/") ? auth : rest;
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const response = await fetch(base + req.url.replace(/^\/(auth|rest)\/v1/, ""), {
      method:req.method, headers:{authorization:req.headers.authorization,"content-type":"application/json"},
      body:chunks.length ? Buffer.concat(chunks) : undefined
    });
    res.writeHead(response.status,{"content-type":"application/json"});
    res.end(await response.text());
  });
  await new Promise(resolve => proxy.listen(0,"127.0.0.1",resolve));
  t.after(() => proxy.close());
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:" + proxy.address().port;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "fictional";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fictional";
  const {GET} = await import("../app/api/organisation/reporting/route.js");
  const {requireHRCoachOrganisationAccess} = await import("../lib/hrCoachServerAuth.js");
  async function signup() {
    const email = uuid()+"@example.test";
    const result = await fetch(auth+"/signup",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({email,password:uuid()})});
    assert.equal(result.status,200,"local signup");
    const {access_token,user} = await result.json();
    assert.ok(access_token && user.id);
    return {email,id:user.id,headers:{authorization:"Bearer "+access_token,"content-type":"application/json"}};
  }
  async function request(user,path,body,status=200) {
    const response = await fetch(rest+"/"+path,{headers:user.headers,...(body?{method:"POST",body:JSON.stringify(body)}:{})});
    const data = await response.json().catch(()=>null);
    assert.equal(response.status,status,path.split("?")[0]+" "+(data?.code||""));
    return data;
  }
  const [owner,hr,staff,other,departingHR] = await Promise.all(Array.from({length:5},signup));
  const [a,b,c,mid,hid,sid,invite] = Array.from({length:7},()=>uuid());
  const adminId = uuid();
  const member = (org,u,role,id=uuid()) => "('"+id+"','"+org+"','"+u.id+"','"+uuid()+"','"+u.email+"','"+role+"',now())";
  sql(`
    insert into organisations(id,name,subscription_status,paid_through) values
      ('${a}','Alpha','cancelled',now()+interval '1 day'),('${b}','Bravo','active',now()+interval '1 day'),
      ('${c}','Charlie','active',now()+interval '1 day');
    insert into organisation_members(id,organisation_id,user_id,profile_key,email,role,activated_at) values
      ${member(a,owner,'organisation_admin',mid)},${member(b,owner,'organisation_admin')},
      ${member(a,departingHR,'hr_admin',adminId)},${member(a,hr,'hr_admin',hid)},${member(b,hr,'hr_admin')},${member(a,staff,'employee',sid)},${member(c,other,'organisation_admin')};
    insert into profiles(user_id,profile_key,orientation_completed) values ('${staff.id}','${sid}',true);
    insert into journal_entries(profile_key) values ('${sid}');
    insert into organisation_people(organisation_id,organisation_member_id,workforce_status) values ('${a}','${sid}','active');
    insert into organisation_actions(organisation_id) values ('${a}'),('${b}');
    insert into organisation_hr_invites(id,organisation_id,email,role,token,invited_by,status,expires_at,created_at)
      values ('${uuid()}','${a}','${hr.email}','hr_admin','${invite}','${owner.id}','pending',now()+interval '1 day',now());
  `);
  const history = u => request(u,"journal_entries?select=id");
  const rpc = (user,name,args={},status) => request(user,"rpc/"+name,args,status);
  const change = (user,id,action,status=204,stamp=null) => rpc(user,"manage_organisation_membership",
    {p_org:a,p_member:id,p_action:action,p_revoked_at:stamp},status);
  const rows = (u,org) => request(u,"organisation_actions?select=organisation_id&organisation_id=eq."+org);
  const report = (user,org) => new Request("http://localhost/api/organisation/reporting?organisation_id="+org,{headers:user.headers});
  const workplace = (u,org) => rpc(u,"root_workplace_access",{org});
  const personal = u => rpc(u,"root_personal_access");
  async function verify(u,org,allowed) {
    assert.equal(await workplace(u,org),allowed);
    if (!allowed) await rpc(u,"organisation_workforce_context",{p_organisation_id:org},403);
    assert.equal((await rows(u,org)).length,Number(allowed));
    const identity = {capabilities:{canUsePersonal:true,canUseWorkplace:allowed},workplace:{activeOrganisation:allowed?{covered:true}:null}};
    assert.equal(getRootDestination(identity,"/org-insights"),allowed?null:"/");
    if (allowed) await requireHRCoachOrganisationAccess({request:report(u,org),organisationId:org});
    else assert.equal((await GET(report(u,org))).status,403);
  }
  await verify(hr,a,true);
  await verify(owner,b,true);
  await verify(staff,a,false);
  const original = await history(staff);
  assert.equal(original.length,1);
  assert.deepEqual(await history(owner),[]);
  await change(other,hid,"end_membership",403);
  await change(hr,sid,"end_membership",403);
  await change(owner,mid,"end_membership",403);
  await change(owner,sid,"promote",403);
  await verify(departingHR,a,true);
  await change(owner,adminId,"end_membership");
  await verify(departingHR,a,false);
  assert.equal(await personal(departingHR),false);
  await rpc(owner,"transfer_organisation_admin",{target_membership_id:adminId},400);
  await change(owner,hid,"remove_hr");
  await verify(hr,a,false);
  await verify(hr,b,true);
  await rpc(hr,"accept_hr_invitation",{p_token:invite},403);
  await change(owner,hid,"end_membership");
  await change(owner,sid,"end_membership");
  assert.equal(await personal(staff),false);
  assert.deepEqual(await history(staff),[]);
  // Reproduce a roster import setting the linked person back to active.
  sql("update organisation_people set workforce_status='active' where organisation_member_id='"+sid+"'");
  assert.equal(await personal(staff),false);
  assert.deepEqual(await request(staff,"organisation_members?select=id"),[]);
  await rpc(staff,"join_workforce_organisation",{p_organisation_id:a,p_code:"ABC"},403);
  await rpc(staff,"accept_workforce_invitation",{p_org:a,p_code:"ABC"},403);
  for (const u of [staff,hr,departingHR]) {
    sql(`insert into personal_subscriptions(user_id,subscription_status,subscription_active,current_period_start,current_period_end)
      values ('${u.id}','active',true,now()-interval '1 day',now()+interval '1 day');`);
    assert.equal(await personal(u),true);
    await verify(u,a,false);
  }
  assert.deepEqual(await history(staff),original);
  assert.deepEqual(await request(staff,"profiles?select=orientation_completed"),[{orientation_completed:true}]);
  assert.equal(await rpc(staff,"root_member_access",{org:a}),false);
  const staffStamp = sql("select revoked_at from organisation_members where id='"+sid+"'");
  await change(owner,sid,"reactivate",204,staffStamp);
  assert.equal(await rpc(staff,"root_member_access",{org:a}),true);
  await verify(staff,a,false);
  await change(owner,sid,"end_membership");
  await change(owner,sid,"reactivate",403,staffStamp);
  const stamp = sql("select revoked_at from organisation_members where id='"+hid+"'");
  await change(owner,hid,"reactivate",403);
  await change(owner,hid,"reactivate",204,stamp);
  await rpc(hr,"accept_hr_invitation",{p_token:invite},403);
  await verify(hr,a,false);
  assert.equal(sql("select count(*) from organisation_membership_events where organisation_id='"+a+"' and actor_id='"+owner.id+"'"),"7");
  for (const org of [a,b]) {
    await verify(owner,org,true);
    if (org===b) await verify(hr,b,true);
    sql("update organisations set paid_through=now()-interval '1 minute' where id='"+org+"'");
    await verify(owner,org,false);
    await verify(hr,org,false);
    assert.equal(await rpc(owner,"root_billing_access",{org}),true);
    assert.equal(await rpc(hr,"root_billing_access",{org}),false);
    assert.equal((await rpc(owner,"root_access_context")).members.filter(m=>m.covered).length,org===a?1:0);
    assert.equal(await personal(hr),true);
    assert.deepEqual(await history(staff),original);
  }
});
