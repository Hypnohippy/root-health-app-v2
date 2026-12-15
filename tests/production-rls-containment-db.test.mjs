import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const ids = {
  orgA: "10000000-0000-4000-8000-000000000001",
  orgB: "10000000-0000-4000-8000-000000000002",
  userA: "20000000-0000-4000-8000-000000000001",
  userB: "20000000-0000-4000-8000-000000000002",
  userC: "20000000-0000-4000-8000-000000000003",
  memberA: "30000000-0000-4000-8000-000000000001",
  memberB: "30000000-0000-4000-8000-000000000002",
  memberAnon: "30000000-0000-4000-8000-000000000003",
  hrInvite: "40000000-0000-4000-8000-000000000001",
  hrToken: "50000000-0000-4000-8000-000000000001",
};

const compatibilityMigration = await readFile(new URL("../supabase/migrations/20261214213240_production_rls_additive_compatibility_functions.sql", import.meta.url), "utf8");
const containmentMigration = await readFile(new URL("../supabase/migrations/20261214213250_production_rls_restrictive_policies.sql", import.meta.url), "utf8");

async function isolatedDatabase({ applyContainment = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb
    $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    grant execute on function auth.jwt() to anon, authenticated, service_role;

    create table public.profiles(id uuid primary key default gen_random_uuid(), user_id uuid, profile_key text, organisation_id uuid);
    create table public.organisations(
      id uuid primary key, name text not null, organisation_code text, trial_start date, trial_end date,
      status text, subscription_status text, subscription_plan text, subscription_active boolean,
      renewal_date date, workforce_size integer
    );
    create table public.organisation_members(
      id uuid primary key default gen_random_uuid(), organisation_id uuid, profile_key text not null,
      user_id uuid, email text, name text, department text, role text, organisation_unit_id uuid,
      invited_at timestamptz, activated_at timestamptz, baseline_completed_at timestamptz, created_at timestamptz
    );
    create table public.organisation_units(id uuid primary key, organisation_id uuid not null, name text not null, active boolean not null default true);
    create table public.organisation_hr_invites(
      id uuid primary key, organisation_id uuid not null, organisation_unit_id uuid, email text not null,
      role text not null, token uuid not null unique, invited_by uuid not null, status text not null,
      expires_at timestamptz not null, accepted_at timestamptz, created_at timestamptz not null default now()
    );
    create table public.journal_entries(id uuid primary key default gen_random_uuid(), profile_key text, organisation_id uuid, content text, created_at timestamptz default now());
    create table public.mind_entries(id uuid primary key default gen_random_uuid(), profile_key text, organisation_id uuid, situation text, thought_theme text, tool text, created_at timestamptz default now());
    create table public.body_signals(id uuid primary key default gen_random_uuid(), profile_key text, notes text, record_state text not null default 'active', created_at timestamptz default now());
    create table public.voice_sessions(id uuid primary key default gen_random_uuid(), profile_key text, organisation_id uuid, summary text, category text not null, created_at timestamptz default now());
    create table public.wellbeing_assessments(
      id uuid primary key default gen_random_uuid(), profile_key text, organisation_id uuid, assessment_type text,
      stress_score integer, sleep_score integer, recovery_score integer, energy_score integer,
      mood_score integer, focus_score integer, burnout_score integer, notes text, created_at timestamptz default now()
    );
    create table public.proposal_requests(
      id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), initiative text,
      workshop_title text, audience text, duration text, delivery_preference text, notes text, status text,
      source text, delivery_format text, location text, estimated_investment text, notify_email text
    );
    create function public.is_explicit_organisation_admin(requested_organisation_id uuid)
    returns boolean language sql stable security definer set search_path=public as $$
      select exists(select 1 from public.organisation_members where organisation_id=requested_organisation_id
        and user_id=auth.uid() and role='organisation_admin')
    $$;
    grant execute on function public.is_explicit_organisation_admin(uuid) to authenticated, service_role;
    grant all on all tables in schema public to anon, authenticated, service_role;
    alter table public.body_signals enable row level security;
    create policy body_legacy_public on public.body_signals for all to anon using (true) with check (true);
    create policy members_legacy_public on public.organisation_members for all to public using (true) with check (true);
    create policy orgs_legacy_public on public.organisations for all to public using (true) with check (true);
    create policy assessments_legacy_public on public.wellbeing_assessments for all to public using (true) with check (true);
    create policy proposals_legacy_public on public.proposal_requests for all to public using (true) with check (true);
    create policy voice_legacy_public on public.voice_sessions for all to public using (true) with check (true);
    insert into public.organisations(id,name,organisation_code,workforce_size) values
      ('${ids.orgA}','Fictional Northstar','NORTH-123',40),('${ids.orgB}','Fictional Southstar','SOUTH-123',20);
    insert into auth.users(id,email,email_confirmed_at) values
      ('${ids.userA}','admin-a@example.test',now()),('${ids.userB}','employee-b@example.test',now()),
      ('${ids.userC}','hr-c@example.test',now());
    insert into public.organisation_members(id,organisation_id,profile_key,user_id,email,name,role,activated_at,created_at) values
      ('${ids.memberA}','${ids.orgA}','fictional-owner-profile-a-123456','${ids.userA}','admin-a@example.test','Synthetic Admin','organisation_admin',now(),now()),
      ('${ids.memberB}','${ids.orgB}','fictional-owner-profile-b-123456','${ids.userB}','employee-b@example.test','Synthetic Employee','employee',now(),now()),
      ('${ids.memberAnon}','${ids.orgA}','fictional-anonymous-profile-123456',null,'anon@example.test','Synthetic Participant','employee',now(),now());
    insert into public.profiles(user_id,profile_key) values
      ('${ids.userA}','fictional-personal-profile-a-123456'),('${ids.userB}','fictional-personal-profile-b-123456');
    insert into public.journal_entries(profile_key,organisation_id,content) values
      ('fictional-personal-profile-a-123456',null,'synthetic private A'),('fictional-personal-profile-b-123456',null,'synthetic private B');
    insert into public.mind_entries(profile_key,organisation_id,situation) values
      ('fictional-owner-profile-a-123456','${ids.orgA}','synthetic A'),('fictional-owner-profile-b-123456','${ids.orgB}','synthetic B');
    insert into public.body_signals(profile_key,notes) values
      ('fictional-personal-profile-a-123456','synthetic A'),('fictional-personal-profile-b-123456','synthetic B');
    insert into public.voice_sessions(profile_key,organisation_id,summary,category) values
      ('fictional-personal-profile-a-123456',null,'synthetic A','coach'),('fictional-personal-profile-b-123456',null,'synthetic B','coach');
    insert into public.wellbeing_assessments(profile_key,organisation_id,assessment_type,stress_score,sleep_score,recovery_score,energy_score,mood_score,focus_score,burnout_score,notes) values
      ('fictional-personal-profile-a-123456',null,'baseline',1,2,3,4,5,6,7,'synthetic A'),
      ('fictional-personal-profile-b-123456',null,'baseline',2,3,4,5,6,7,8,'synthetic B');
    insert into public.organisation_hr_invites(id,organisation_id,email,role,token,invited_by,status,expires_at,created_at)
      values('${ids.hrInvite}','${ids.orgA}','hr-c@example.test','hr_admin','${ids.hrToken}','${ids.userA}','pending',now()+interval '1 day',now());
  `);
  await db.exec(compatibilityMigration);
  if (applyContainment) await db.exec(containmentMigration);
  return db;
}

async function as(db, role, userId = null, callback) {
  await db.query(`set role ${role}`);
  if (userId) await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  else await db.query("select set_config('request.jwt.claim.sub','',false)");
  try { return await callback(); }
  finally {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claim.sub','',false)");
  }
}

const scores = JSON.stringify({ stress_score: 2, sleep_score: 3, recovery_score: 4, energy_score: 5, mood_score: 6, focus_score: 7, burnout_score: 1 });

test("staged rollout installs guarded RPCs first and delays restrictive table permissions until Stage C", async () => {
  const db = await isolatedDatabase({ applyContainment: false });
  try {
    const legacyAccess = await as(db, "anon", null, () => db.query("select content from public.journal_entries"));
    assert.equal(legacyAccess.rows.length, 2, "Stage A must not change existing table grants or RLS policies");
    await assert.rejects(as(db, "anon", null, () => db.query(
      "select public.submit_workplace_assessment($1,$2,$3::jsonb,$4)",
      ["fictional-anonymous-profile-123456", ids.orgA, scores, "anonymous caller must be rejected by the guarded function"],
    )));
    await db.exec(containmentMigration);
    await assert.rejects(as(db, "anon", null, () => db.query("select * from public.journal_entries")));
    const ownRows = await as(db, "authenticated", ids.userA, () => db.query("select content from public.journal_entries"));
    assert.deepEqual(ownRows.rows.map((row) => row.content), ["synthetic private A"]);
  } finally { await db.close(); }
});

test("real Postgres RLS denies anonymous and cross-user private access, while owners retain access", async () => {
  const db = await isolatedDatabase();
  try {
    for (const table of ["journal_entries", "mind_entries", "body_signals", "voice_sessions", "wellbeing_assessments"]) {
      await assert.rejects(as(db, "anon", null, () => db.query(`select * from public.${table}`)));
    }
    const ownerRows = await as(db, "authenticated", ids.userA, () => db.query("select content from public.journal_entries"));
    assert.deepEqual(ownerRows.rows.map((row) => row.content), ["synthetic private A"]);
    const crossUser = await as(db, "authenticated", ids.userA, () => db.query("select content from public.journal_entries where content='synthetic private B'"));
    assert.equal(crossUser.rows.length, 0);
    const privateVoice = await as(db, "authenticated", ids.userA, () => db.query("select summary from public.voice_sessions"));
    assert.deepEqual(privateVoice.rows.map((row) => row.summary), ["synthetic A"]);
    await assert.rejects(as(db, "authenticated", ids.userA, () => db.query("update public.organisation_members set role='organisation_admin' where id=$1", [ids.memberB])));
    await assert.rejects(as(db, "anon", null, () => db.query("update public.organisation_members set role='organisation_admin' where id=$1", [ids.memberB])));
  } finally { await db.close(); }
});

test("workplace assessments require a verified employee identity while employer reporting stays anonymous", async () => {
  const db = await isolatedDatabase();
  try {
    await assert.rejects(as(db, "anon", null, () => db.query(
      "select public.submit_workplace_assessment($1,$2,$3::jsonb,$4)",
      ["fictional-anonymous-profile-123456", ids.orgA, scores, "anonymous caller must be denied"],
    )));

    const joined = await as(db, "authenticated", ids.userC, () => db.query(
      "select public.join_workforce_organisation($1,$2) as result", [ids.orgA, "NORTH-123"],
    ));
    const profileKey = joined.rows[0].result.membership.profile_key;
    const result = await as(db, "authenticated", ids.userC, () => db.query(
      "select public.submit_workplace_assessment($1,$2,$3::jsonb,$4) as result",
      [profileKey, ids.orgA, scores, "synthetic note only"],
    ));
    assert.equal(result.rows[0].result.assessment_type, "baseline");
    const ownAssessment = await as(db, "authenticated", ids.userC, () => db.query(
      "select assessment_type, notes from public.wellbeing_assessments where profile_key=$1", [profileKey],
    ));
    assert.deepEqual(ownAssessment.rows, [{ assessment_type: "baseline", notes: "synthetic note only" }]);
    await assert.rejects(as(db, "authenticated", ids.userB, () => db.query(
      "select public.submit_workplace_assessment($1,$2,$3::jsonb,$4)",
      [profileKey, ids.orgA, scores, "cross-user submission must be denied"],
    )));
    await assert.rejects(as(db, "authenticated", ids.userC, () => db.query(
      "select public.submit_workplace_assessment($1,$2,$3::jsonb,$4)",
      [profileKey, ids.orgA, JSON.stringify({ ...JSON.parse(scores), stress_score: 99 }), "invalid score must be denied"],
    )));
    const rows = await db.query("select count(*)::int as count from public.wellbeing_assessments where profile_key=$1", [profileKey]);
    assert.equal(rows.rows[0].count, 1);
  } finally { await db.close(); }
});

test("employers can read their own organisation/member administration but not employee-level wellbeing rows", async () => {
  const db = await isolatedDatabase();
  try {
    const memberships = await as(db, "authenticated", ids.userA, () => db.query("select organisation_id,role from public.organisation_members"));
    assert.equal(memberships.rows.length, 2);
    assert.ok(memberships.rows.every((row) => row.organisation_id === ids.orgA));
    const organisations = await as(db, "authenticated", ids.userA, () => db.query("select id from public.organisations"));
    assert.deepEqual(organisations.rows.map((row) => row.id), [ids.orgA]);
    const health = await as(db, "authenticated", ids.userA, () => db.query("select id from public.wellbeing_assessments where organisation_id=$1", [ids.orgA]));
    assert.equal(health.rows.length, 0);
    const otherOrg = await as(db, "authenticated", ids.userA, () => db.query("select id from public.organisations where id=$1", [ids.orgB]));
    assert.equal(otherOrg.rows.length, 0);
    const adminDatabase = await as(db, "service_role", null, () => db.query("select count(*)::int as count from public.organisation_members"));
    assert.equal(adminDatabase.rows[0].count, 3);
  } finally { await db.close(); }
});

test("organisation code lookup is narrow and membership join is authenticated and code-checked", async () => {
  const db = await isolatedDatabase();
  try {
    const lookup = await as(db, "anon", null, () => db.query("select * from public.organisation_public_join_details($1)", ["NORTH-123"]));
    assert.deepEqual(Object.keys(lookup.rows[0]).sort(), ["id", "name", "organisation_code"]);
    await assert.rejects(as(db, "anon", null, () => db.query("select public.join_workforce_organisation($1,$2)", [ids.orgA, "NORTH-123"])));
    const joined = await as(db, "authenticated", ids.userC, () => db.query("select public.join_workforce_organisation($1,$2) as result", [ids.orgA, "NORTH-123"]));
    assert.equal(joined.rows[0].result.membership.role, "employee");
    await assert.rejects(as(db, "authenticated", ids.userB, () => db.query("select public.join_workforce_organisation($1,$2)", [ids.orgA, "WRONG"])))
  } finally { await db.close(); }
});

test("HR activation RPC validates the recipient, preserves invite authority, and records the accepted status atomically", async () => {
  const db = await isolatedDatabase();
  try {
    const accepted = await as(db, "authenticated", ids.userC, () => db.query("select public.accept_hr_invitation($1) as result", [ids.hrToken]));
    assert.equal(accepted.rows[0].result.membership.role, "hr_admin");
    const invite = await db.query("select status from public.organisation_hr_invites where id=$1", [ids.hrInvite]);
    assert.equal(invite.rows[0].status, "accepted");
    await assert.rejects(as(db, "authenticated", ids.userB, () => db.query("select public.accept_hr_invitation($1)", [ids.hrToken])));
  } finally { await db.close(); }
});

test("proposal requests remain public write-only, and the migration leaves no broad anon table policy", async () => {
  const db = await isolatedDatabase();
  try {
    await as(db, "anon", null, async () => {
      await db.query("insert into public.proposal_requests(initiative,notes,notify_email) values($1,$2,$3)", ["Fictional workshop", "Synthetic request", "test@example.test"]);
      await assert.rejects(db.query("select * from public.proposal_requests"));
    });
    const policies = await db.query("select tablename,policyname,roles,cmd,coalesce(qual,'') as qual from pg_policies where schemaname='public' and tablename in ('journal_entries','mind_entries','organisation_members','wellbeing_assessments','body_signals','organisations','proposal_requests','voice_sessions')");
    assert.equal(policies.rows.some((row) => row.roles.includes("public") || row.qual === "true"), false);
  } finally { await db.close(); }
});

test("ambiguous unscoped keys fail closed without blocking a verified organisation membership", async () => {
  const db = await isolatedDatabase();
  try {
    const key = "fictional-personal-profile-a-123456";
    await db.query("insert into public.organisation_members(organisation_id,profile_key,user_id,role) values($1,$2,$3,'employee')", [ids.orgB,key,ids.userC]);
    await db.query("insert into public.journal_entries(profile_key,organisation_id,content) values($1,$2,'fictional scoped')", [key,ids.orgB]);
    const personal = await as(db,"authenticated",ids.userA,()=>db.query("select * from public.body_signals where profile_key=$1",[key]));
    assert.equal(personal.rows.length,0);
    const scoped = await as(db,"authenticated",ids.userC,()=>db.query("select content from public.journal_entries where profile_key=$1 and organisation_id=$2",[key,ids.orgB]));
    assert.deepEqual(scoped.rows,[{content:"fictional scoped"}]);
    const cross = await as(db,"authenticated",ids.userA,()=>db.query("select * from public.journal_entries where profile_key=$1 and organisation_id=$2",[key,ids.orgB]));
    assert.equal(cross.rows.length,0);
    await db.query("insert into public.organisation_members(organisation_id,profile_key,user_id,role) values($1,$2,null,'employee')",[ids.orgB,key]);
    const ambiguous = await as(db,"authenticated",ids.userC,()=>db.query("select * from public.journal_entries where profile_key=$1 and organisation_id=$2",[key,ids.orgB]));
    assert.equal(ambiguous.rows.length,0);
  } finally { await db.close(); }
});
