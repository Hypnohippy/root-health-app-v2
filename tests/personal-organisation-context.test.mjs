import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { resolvePersonalRootContext } from "../lib/personalRootContext.js";

const read = path => readFileSync(path, "utf8");
const home = read("app/page.js");
const selection = home.slice(home.indexOf("  const personalSubscriptionActive"), home.indexOf("  useEffect(", home.indexOf("  const personalSubscriptionActive")));
function programme(identity, identityLoading = false) {
  return runInNewContext(selection + "\n({personalSubscriptionActive, employeeMembership})", { identity, identityLoading });
}

function fixture(subscribed, carry = true, final = true) {
  const user = { id: "owner" };
  const tables = {
    profiles: [{ name: "Alex Example", user_id: user.id, profile_key: "private" }],
    organisation_members: [
      { id:"a", user_id: user.id, organisation_id: "carry", role: "employee", profile_key: "legacy-a" },
      { id:"b", user_id: user.id, organisation_id: "final", role: "hr_admin", profile_key: "legacy-b" },
      { user_id: "other", organisation_id: "foreign", role: "hr_admin" },
    ],
    personal_subscriptions: subscribed ? [{ user_id: user.id, subscription_status: "active", subscription_active: true }] : [],
  };
  const supabase = {
    rpc: async () => ({ data:{ personal:subscribed, members:[{id:"a",covered:carry,name:"A"},{id:"b",covered:final,name:"B"}] } }),
    auth: { getSession: () => ({ data: { session: { user } } }), getUser: () => ({ data: { user } }) },
    from(table) {
      return {
        data: tables[table],
        select() { return this; },
        eq(key, value) { this.data = this.data.filter(row => row[key] === value); return this; },
        order() { return this; },
        limit() { return this; },
        maybeSingle() { return { data: this.data[0] }; },
      };
    },
  };
  const storage = new Map([["root_profile_key_v1", "private"], ["root_active_organisation_v1", "foreign"]]);
  const localStorage = { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) };
  const source = read("lib/rootIdentity.js").replace(/^import .*;/, "").replaceAll("export ", "");
  const api = runInNewContext(source + "\n({getRootIdentity, setActiveOrganisation, setActiveExperience})", { supabase, localStorage });
  return { ...api, storage, supabase };
}

test("expiry removes only that workplace, independent Personal and other coverage survive", async () => {
  for (const [direct, other] of [[false,false],[true,false],[false,true]]) {
    const f = fixture(direct,false,other);
    await f.getRootIdentity();
    f.setActiveOrganisation("carry");
    const identity = await f.getRootIdentity();
    assert.equal(identity.capabilities.canUsePersonal,direct || other);
    assert.equal(identity.personal.firstName,"Alex");
    assert.equal(identity.workplace.activeOrganisation,null);
    f.setActiveOrganisation("final");
    assert.equal(Boolean((await f.getRootIdentity()).workplace.activeOrganisation),other);
  }
});

test("Personal subscription and owner stay constant through employee, HR and Personal switching", async () => {
  const f = fixture(true);
  assert.equal((await f.getRootIdentity()).organisationContext.activeMembership, null);
  for (const org of ["carry", "final", "carry"]) {
    f.setActiveOrganisation(org);
    const identity = await f.getRootIdentity();
    assert.equal(identity.organisationContext.activeMembership.organisation_id, org);
    assert.equal(identity.workplace.activeOrganisation?.organisation_id ?? null, org === "final" ? org : null);
    if (org === "final") f.setActiveExperience("workplace");
    f.setActiveExperience("personal");
    assert.equal((await f.getRootIdentity()).activeExperience, "personal");
    assert.equal(programme(identity).personalSubscriptionActive, true);
    assert.equal(programme(identity).employeeMembership, null);
    assert.equal(identity.personal.profileKey, "private");
    assert.equal(f.storage.get("root_profile_key_v1"), "private");
    assert.equal((await resolvePersonalRootContext({ client: f.supabase })).context.profileKey, "private");
  }
});

test("employer messaging waits for verified selection and never falls back to first employee", async () => {
  const f = fixture(false);
  assert.equal(programme(await f.getRootIdentity()).employeeMembership, null);
  f.setActiveOrganisation("carry");
  const employee = await f.getRootIdentity();
  assert.equal(programme(employee, true).employeeMembership, null);
  assert.equal(programme(employee).employeeMembership.organisation_id, "carry");
  f.setActiveOrganisation("final");
  assert.equal(programme(await f.getRootIdentity()).employeeMembership, null);
  assert.match(home, /employeeProgramme\.organisation\.id === employeeMembership\?\.organisation_id/);
});

test("chooser labels privileges and Workplace navigation never copies membership profile keys", () => {
  const chooser = read("app/choose-organisation/page.js");
  assert.match(chooser, /Employee · Personal access only/);
  assert.match(chooser, /HR Administrator · Workplace administration/);
  for (const page of ["login", "choose-organisation", "org-insights", "executive-review", "hr-coach", "organisation-learning"]) {
    assert.doesNotMatch(read("app/" + page + "/page.js"), /"root_profile(?:_key)?_v1",\s*(?:JSON.stringify\(\{\s*profile_key:\s*)?member(?:ship)?\.profile_key/);
  }
});
