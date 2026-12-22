begin;
-- Existing check-ins stay NULL. Only 0..10 and explicit not-applicable codes.
alter table public.wellbeing_assessments add column optional_scores jsonb,
add constraint checkin_optional_scores_valid check (
  optional_scores is null or (
    jsonb_typeof(optional_scores)='object' and
    optional_scores - array['work_output_difficulty','managing_difficulty','workload_difficulty',
      'mistreatment_difficulty','conflict_difficulty','caring_difficulty','change_difficulty',
      'support_difficulty','belonging_difficulty','money_difficulty','access_difficulty']='{}'::jsonb and
    jsonb_path_query_array(optional_scores,'strict $.*') <@ '[0,1,2,3,4,5,6,7,8,9,10,"na"]'::jsonb
  )
);

-- Preserve the installed authority checks and all seven required scores.
do $extend$
declare
 original text; body text; revised text; definition text; opts text; old_filter text;
begin
 select pg_get_functiondef(oid),prosrc into strict original,body from pg_proc
 where oid='public.submit_workplace_assessment(text,uuid,jsonb,text)'::regprocedure and prosecdef;
 if position('root_member_access' in body)=0 or position('member.user_id is distinct from actor' in body)=0
 or position('jsonb_object_keys(p_scores)' in body)=0 or position('jsonb_each(p_scores)' in body)=0
 or position('burnout_score,notes)' in body)=0 or position('nullif(btrim(p_notes)' in body)=0
 or position(body in original)=0 then raise exception 'Unexpected Check-In contract'; end if;
 revised:=replace(body,'jsonb_object_keys(p_scores)','jsonb_object_keys(p_scores - ''optional_scores'')');
 revised:=replace(revised,'jsonb_each(p_scores)','jsonb_each(p_scores - ''optional_scores'')');
 revised:=replace(revised,'burnout_score,notes)','burnout_score,optional_scores,notes)');
 revised:=replace(revised,'nullif(btrim(p_notes)','p_scores->''optional_scores'',nullif(btrim(p_notes)');
 execute replace(original,body,revised);

 -- Append to the existing projection. Preserve every restriction and view option.
 select pg_get_viewdef(oid,false),array_to_string(reloptions,',') into strict definition,opts
 from pg_class where oid='public.reporting_wellbeing_assessments'::regclass and relkind='v';
 if opts is distinct from 'security_barrier=true'
 or position('e.focus_score' in definition)=0
 or position('root_identity_private.claims' in definition)=0
 or position('m.revoked_at IS NULL' in definition)=0
 or has_table_privilege('authenticated','public.reporting_wellbeing_assessments','select')
 or has_table_privilege('anon','public.reporting_wellbeing_assessments','select')
 or not has_table_privilege('service_role','public.reporting_wellbeing_assessments','select')
 then raise exception 'Unexpected reporting boundary'; end if;
 old_filter:=substr(definition,strpos(definition,'FROM'));
 revised:=regexp_replace(definition,'e[.]focus_score([[:space:]]+FROM )','e.focus_score, e.optional_scores\1');
 if revised=definition then raise exception 'Reporting field not appended'; end if;
 execute 'create or replace view public.reporting_wellbeing_assessments with (security_barrier=true) as '||revised;
 definition:=pg_get_viewdef('public.reporting_wellbeing_assessments'::regclass,false);
 if substr(definition,strpos(definition,'FROM')) is distinct from old_filter then
   raise exception 'Reporting predicate changed';
 end if;
end $extend$;
commit;
