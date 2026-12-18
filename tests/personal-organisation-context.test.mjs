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
    profiles: [{ name: "Alex Example", orientation_completed:true, user_id: user.id, profile_key: "private" }],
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
  const api = runInNewContext(source + "\n({getRootIdentity, getStoredRootIdentity, setActiveOrganisation, setActiveExperience})", { supabase, localStorage });
  return { ...api, storage, supabase, tables };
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

test("Personal-first and Workplace-first keep both controls and recheck the selected organisation", async t => {
  const React = (await import("react")).default;
  const { create, act } = await import("react-test-renderer");
  const swc = (await import("next/dist/build/swc/index.js")).default;
  await swc.loadBindings();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  t.after(() => { delete globalThis.IS_REACT_ACT_ENVIRONMENT; });
  const f = fixture(true, false, true);
  const listeners = new Map();
  const window = { location: { assign(url) { this.href = url; }, replace(url) { this.href = url; } },
    addEventListener(key, fn) { listeners.set(key,fn); },
    removeEventListener(key) { listeners.delete(key); },
    setInterval() {}, clearInterval() {},
  };
  async function compile(path, imports) {
    const { code } = await swc.transform(read(path), { jsc: {
      parser:{syntax:"ecmascript", jsx:true}, transform:{react:{runtime:"classic"}}
    },module:{type:"commonjs"} });
    const out = {};
    new Function("require","exports","React","window","document",code)(key => {
      if (key === "react") return React;
      assert.ok(imports[key], key);
      return imports[key];
    },out,React,window,window);
    return out;
  }
  const context = await compile("context/RootContext.js",{"../lib/rootIdentity":f,"next/navigation":{usePathname:()=>window.location.href}});
  const Switcher = (await compile("components/ExperienceSwitcher.js",{"../context/RootContext":context})).default;
  const LoginChoice = (await compile("app/choose-experience/page.js",{"../../lib/rootIdentity":f})).default;
  const Label = await compile("components/WorkplaceLabel.js",{"../context/RootContext":context});
  const Nav = (await compile("components/Nav.js",{
    "../context/RootContext":context, "next/navigation":{usePathname:()=>window.location.href},
    "../lib/rootNavigator":await import("../lib/rootNavigator.js"), "../lib/rootIdentity":f,
    "../lib/supabase":{supabase:f.supabase}, "./WorkplaceLabel":Label,
    "./ExperienceSwitcher":{__esModule:true,default:Switcher},
  })).default;
  async function mount() {
    let root;
    await act(async () => { root = create(React.createElement(context.RootProvider,null,React.createElement(Nav))); });
    return root;
  }
  const select = root => root.root.findByType("select");
  const change = (root,value) => act(async () => { await select(root).props.onChange({target:{value}}); });
  await f.getRootIdentity();
  f.setActiveOrganisation("final");
  for (const start of ["personal","workplace"]) {
    let login;
    await act(async () => { login = create(React.createElement(LoginChoice)); });
    const button = login.root.findAllByType("button").find(b => b.children.join("").toLowerCase().includes(start));
    await act(async () => button.props.onClick());
    assert.equal(window.location.href,start === "personal" ? "/" : "/org-insights");
    await act(async () => login.unmount());
    const root = await mount();
    assert.equal(select(root).props.value,start);
    assert.deepEqual(root.root.findAllByType("option").map(o=>o.props.value),["personal","workplace"]);
    assert.equal(root.root.findAllByType("button").some(b => b.children.join("").trim() === "Switch organisation"),false);
    const menu = root.root.findByProps({"aria-label":"Open navigation"});
    await act(async()=>menu.props.onClick());
    assert.equal(root.root.findAllByType("select").length,2);
    await act(async()=>menu.props.onClick());
    const next = start === "personal" ? "workplace" : "personal";
    await change(root,next);
    assert.equal(window.location.href,next === "workplace" ? "/org-insights" : "/");
    assert.equal(f.getStoredRootIdentity().activeExperience,next);
    assert.equal(f.getStoredRootIdentity().personal.profileKey,"private");
    assert.equal(f.storage.get("root_active_organisation_v1"),"final");
    await act(async () => root.unmount());
  }
  for (const org of ["carry","foreign"]) {
    f.setActiveOrganisation(org);
    const root = await mount();
    window.location.href = "/";
    await change(root,"workplace");
    assert.equal(window.location.href,"/choose-organisation");
    assert.equal(f.getStoredRootIdentity().workplace.activeOrganisation,null);
    assert.equal(f.getStoredRootIdentity().activeExperience,"personal");
    await act(async () => root.unmount());
  }
  f.setActiveOrganisation("final");
  f.tables.organisation_members.slice(0,2).forEach(m => { m.role = "organisation_admin"; });
  let live = 2;
  f.supabase.rpc = async () => ({ data:{personal:true,members:["a","b"].map((id,i)=>({
    id, name:id, covered:i<live, billing:true,
  }))} });
  f.setActiveExperience("personal");
  const root = await mount();
  const switchCount = () => root.root.findAllByType("button").filter(b => b.children.join("").trim()==="Switch organisation").length;
  const billingCount = () => root.root.findAllByType("a").filter(a => a.props.href?.startsWith("/organisations/billing?")).length;
  assert.equal(switchCount(),1);
  assert.equal(billingCount(),0);
  live = 1;
  await act(async()=>listeners.get("focus")());
  assert.equal(switchCount(),0);
  assert.equal(billingCount(),1);
  assert.ok(select(root));
  live = 0;
  await act(async()=>listeners.get("pageshow")());
  assert.equal(billingCount(),2);
  assert.equal(root.root.findAllByType("select").length,0);
  live = 2;
  await act(async()=>listeners.get("visibilitychange")());
  assert.equal(switchCount(),1);
  f.supabase.rpc = async () => ({data:{personal:true,members:[]}});
  window.location.href = "/";
  await change(root,"workplace");
  assert.equal(window.location.href,"/");
  assert.equal(root.root.findAllByType("select").length,0);
  assert.equal(f.getStoredRootIdentity().personal.profileKey,"private");
  await act(async () => root.unmount());
});
