import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getRootDestination, guidedStep, personalSteps } from "../lib/rootNavigator.js";
import { advancePersonalJourney } from "../lib/personalJourney.js";

const source = file => readFileSync(file, "utf8");
function fixture(row = { user_id:"owner", profile_key:"personal", orientation_completed:false, orientation_step:null }) {
  const rows = row ? [row] : [];
  const client = {
    auth: { getUser: async () => ({ data:{ user:{ id:"owner", email:"owner@example.test" } } }) },
    from(table) {
      assert.equal(table,"profiles");
      let selected = rows, patch;
      return {
        select() { return this; },
        update(value) { patch = value; return this; },
        insert(value) { rows.push(value); selected = [value]; return this; },
        eq(key,value) { selected = selected.filter(r => r[key] === value); return this; },
        is(key,value) { return this.eq(key,value); },
        not(key,op,value) { assert.equal(op,"is"); selected = selected.filter(r => r[key] !== value); return this; },
        maybeSingle() { return {data:selected[0] || null}; },
        single() {
          if (selected.length !== 1) return { error:true };
          return { data:Object.assign(selected[0],patch) };
        },
      };
    },
  };
  const identity = () => ({
    user:{id:"owner"}, capabilities:{canUsePersonal:true}, activeExperience:"personal",
    organisationContext:{activeMembership:{profile_key:"unrelated"}},
    personal:{hasProfile:!!rows[0], subscription:{}, profileKey:rows[0]?.profile_key,
      orientationStep:rows[0]?.orientation_step, orientationCompleted:rows[0]?.orientation_completed},
  });
  return {rows,client,identity};
}

test("reload resumes only the correct step, completion unlocks Personal without resetting it", async () => {
  const f = fixture();
  assert.deepEqual(personalSteps,["orientation","assessment","body","coach","journal","insights"]);
  for (const step of personalSteps) {
    const before = f.identity();
    assert.equal(guidedStep(before),step);
    for (const path of ["/","/mind","/playbook","/profile","/coach","/body","/journal","/insights","/orientation","/assessment","/onboarding-complete"]) {
      assert.equal(getRootDestination(before,path),path === "/"+step ? null : "/"+step);
    }
    for (const path of ["/safety","/forgot-password","/reset-password","/login"]) {
      assert.equal(getRootDestination(before,path),null);
    }
    assert.equal(await advancePersonalJourney(f.client,before,step),true);
    assert.equal(await advancePersonalJourney(f.client,before,step),false);
    assert.equal(f.rows[0].orientation_completed,step === "insights");
  }
  assert.equal(guidedStep(f.identity()),null);
  assert.equal(getRootDestination(f.identity(),"/mind"),null);
  assert.equal(await advancePersonalJourney(f.client,f.identity(),"orientation"),false);
});

test("wrong account, key, failed lookup and skipped stages cannot advance",async () => {
  const f = fixture();
  const identity = f.identity();
  assert.equal(await advancePersonalJourney(f.client,identity,"insights"),false);
  assert.equal(await advancePersonalJourney(f.client,{...identity,user:{id:"other"}},"orientation"),false);
  identity.personal.profileKey = "unrelated";
  assert.equal(await advancePersonalJourney(f.client,identity,"orientation"),false);
  assert.equal(f.rows[0].orientation_step,null);
  const empty = fixture(null);
  const missing = empty.identity();
  missing.personal.profileLookupFailed = true;
  assert.equal(await advancePersonalJourney(empty.client,missing,"orientation"),false);
  assert.equal(empty.rows.length,0);
});

test("fresh subscriber starts at Orientation and cannot use the membership key or duplicate the profile",async () => {
  const f = fixture(null);
  const fresh = f.identity();
  assert.equal(getRootDestination(fresh,"/"),"/orientation");
  assert.equal(await advancePersonalJourney(f.client,fresh,"orientation"),true);
  assert.equal(await advancePersonalJourney(f.client,fresh,"orientation"),false);
  assert.equal(f.rows.length,1);
  assert.notEqual(f.rows[0].profile_key,"unrelated");
  assert.equal(f.rows[0].user_id,"owner");
  assert.equal(guidedStep(f.identity()),"assessment");
});

test("no Personal alerts, raw feedback, early completion or browser-supplied profile creation", () => {
  for (const page of ["assessment","journal","mind","profile","playbook"]) {
    const code = source("app/"+page+"/page.js");
    assert.doesNotMatch(code,/\balert\s*\(|feedback\.error\([^"]|orientation_completed:\s*true/);
    assert.match(code,/feedback\.notice/);
  }
  assert.doesNotMatch(source("app/organisation/join/page.js"),/root_profile_key_v1|root_profile_v1/);
  assert.doesNotMatch(source("app/organisation/profile/page.js"),/\.upsert\(|getItem\(\s*"root_profile_key_v1"/);
  assert.doesNotMatch(source("app/orientation/page.js"),/orientation_completed:\s*true/);
  assert.doesNotMatch(source("app/assessment/page.js"),/fromOrientation|root_profile_key_v1|root_active_experience_v1/);
  assert.match(source("app/coach/page.js"),/if \(!res.ok \|\| !json.reply/);
});

// Exercise the actual page handler without rendering or contacting Supabase.
test("a rejected Personal Check-In retains the draft and cannot advance or expose the database error", async () => {
  const code = source("app/assessment/page.js").replaceAll("\r", "");
  const handler = code.slice(code.indexOf("const saveAssessment ="), code.indexOf("  return (\n    <RootAtmosphere")).replaceAll("\r", "");
  const f = fixture();
  let rejected = true;
  let submitted, message = "", notes = "fictional draft", saved = false, advanced = 0, saving = false;
  const db = {
    from(table) {
      assert.equal(table,"wellbeing_assessments");
      return {
        select() { return this; }, eq() { return this; }, is() { return this; },
        limit() { return {data:[]}; },
        insert(rows) { submitted = rows[0]; return { error:rejected ? {message:"private database detail"} : null }; },
      };
    },
  };
  const { runInNewContext } = await import("node:vm");
  const save = runInNewContext(handler + "\nsaveAssessment", {
    resolvePersonalRootContext: async () => ({context:{userId:"owner",profileKey:"personal"}}),
    guide:{active:true,identity:f.identity(),advance:async () => { advanced++; }},
    feedback:{clear:()=>{message="";},error:text=>{message=text;}},
    supabase:db, notes, scores:{}, saving,
    setSaving:v=>{saving=v;}, setSaved:v=>{saved=v;}, setNotes:v=>{notes=v;},
    setInterventionReflection:()=>{},setReflectionAcknowledged:()=>{},
  });
  await save();
  assert.equal(submitted.profile_key,"personal");
  assert.equal(submitted.organisation_id,null);
  assert.equal(saved,false);
  assert.equal(saving,false);
  assert.equal(advanced,0);
  assert.equal(notes,"fictional draft");
  assert.match(message,/try again/i);
  assert.doesNotMatch(message,/database detail/);
  rejected = false;
  await save();
  assert.equal(advanced,1);
  assert.equal(saved,true);
  assert.equal(notes,"");
});
