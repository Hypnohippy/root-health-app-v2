import { getRootDestination } from "../lib/rootNavigator.js";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { verifiedPeriodEnd, invoiceSubscriptionId } from "../lib/subscriptionCoverage.js";
import { buildRootTrialStatus } from "../lib/rootTrialStatus.js";

test("only a confirmed period extends coverage, including item-level periods", () => {
  const paid = { status:"active", latest_invoice:{status:"paid"}, items:{data:[{current_period_end:1900000000}]} };
  assert.equal(verifiedPeriodEnd(paid), new Date(1900000000000).toISOString());
  assert.equal(verifiedPeriodEnd({...paid, latest_invoice:{status:"open"}}), null);
  assert.equal(verifiedPeriodEnd({...paid, status:"canceled"}), null);
  assert.equal(verifiedPeriodEnd({...paid, items:{data:[]}}), null);
  assert.equal(invoiceSubscriptionId({parent:{subscription_details:{subscription:"fictional"}}}), "fictional");
});

test("billing reflects cancellation until exclusive period end, then reactivation", () => {
  const status = values => buildRootTrialStatus({ today:"2026-12-18", organisation:values });
  const canceled = { subscription_active:false, subscription_status:"canceled",paid_through:"2026-12-19" };
  assert.equal(status(canceled).isPaid,true);
  assert.equal(status({...canceled,paid_through:"2026-12-18"}).isExpired,true);
  assert.equal(status({...canceled,subscription_status:"active",paid_through:"2027-01-18"}).isPaid,true);
  assert.equal(status({subscription_status:"active",subscription_active:true}).isPaid,false);
  assert.equal(status({subscription_status:"trial",trial_start:"2026-12-01",trial_end:"2027-01-30"}).isTrial,true);
  assert.equal(status({subscription_status:"trial",trial_start:"2026-09-01",trial_end:"2027-01-30"}).isExpired,true);
});

test("owner billing survives expiry, employee gets voluntary continuation, no Personal to HR escalation", () => {
  const user = { capabilities:{canUsePersonal:false}, organisations:[{}], organisationContext:{activeMembership:{billing:true}} };
  assert.equal(getRootDestination(user,"/mind"),"/organisations/billing");
  assert.equal(getRootDestination(user,"/org-insights"),"/");
  user.organisationContext.activeMembership.billing=false;
  assert.equal(getRootDestination(user,"/journal"),"/personal/join?coverage=ended");
  user.capabilities.canUsePersonal=true;
  user.personal={hasProfile:true,orientationCompleted:true};
  assert.equal(getRootDestination(user,"/journal"),null);
  assert.equal(getRootDestination(user,"/org-insights"),"/");
});

test("only the explicit demo grant overrides billing, with no renewal or paid label", () => {
  const organisation = { subscription_plan:"demo",subscription_active:true,subscription_status:"active",paid_through:null };
  assert.equal(buildRootTrialStatus({organisation}).isExpired,true);
  for (const subscription_status of ["trial","active","canceled","past_due"]) {
    const state = buildRootTrialStatus({organisation:{...organisation,subscription_status,demonstration_access:true},today:"2099-12-31"});
    assert.ok(state.isDemo && !state.isPaid && !state.isExpired && !state.canSubscribe && !state.shouldShowBillingPrompt);
  }
});

test("only confirmed platform administrators can toggle one grant without touching billing",async () => {
  const source=readFileSync("app/api/admin/demonstration-access/route.js","utf8").replace(/^import .*;/,"").replace("export async","async");
  const id="12345678-1234-4321-8321-123456789012";
  const writes=[];
  const client={
    from(t){assert.equal(t,"organisations");return this;},
    update(row){writes.push(row);return this;},
    eq(k,v){assert.equal(k,"id");assert.equal(v,id);return this;},
    select(){return this;},single(){return {data:writes.at(-1)};}
  };
  const post=new Function("requireRootAdmin","createRootAdminClient",source+";return POST")(
    async req=>({authorised:req.role==="platform",user:{email_confirmed_at:req.confirmed}}),()=>client);
  const call=(role,enabled,confirmed=true)=>post({role,confirmed,json:async()=>({organisationId:id,enabled,paid_through:"2099-01-01"})});
  for(const role of ["organisation_admin","hr_admin","employee"]) for(const on of [true,false])
    assert.equal((await call(role,on)).status,403);
  assert.equal((await call("platform",true,false)).status,403);
  assert.equal((await call("platform","true")).status,400);
  for(const on of [true,false]) assert.equal((await call("platform",on)).status,200);
  assert.deepEqual(writes,[{demonstration_access:true},{demonstration_access:false}]);
});

test("Stripe billing updates cannot grant or revoke demonstration access", async () => {
  const source = readFileSync("app/api/stripe/workplace-webhook/route.js","utf8");
  const row = { demonstration_access:true };
  const db = { from(){return this;},update(values){Object.assign(row,values);return this;},eq(){return this;} };
  const update = new Function("buildAdminClient",source.slice(source.indexOf("async function updateOrganisation("),
    source.indexOf("async function sendPaidSetupAccess("))+";return updateOrganisation")(()=>db);
  const write = values => update({organisationId:"fictional",matchingSubscription:"fictional",values});
  await write({subscription_status:"canceled",subscription_active:false});
  assert.equal(row.subscription_status,"canceled");
  assert.equal(row.demonstration_access,true);
  for(const enabled of [false,true]) await assert.rejects(write({demonstration_access:enabled}),/Unexpected billing field/);
});
