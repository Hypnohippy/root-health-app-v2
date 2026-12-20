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
alter table if exists public.professional_introducer_demo_assessments add column optional_scores jsonb,
add constraint checkin_optional_scores_valid check (
  optional_scores is null or (
    jsonb_typeof(optional_scores)='object' and
    optional_scores - array['work_output_difficulty','managing_difficulty','workload_difficulty',
      'mistreatment_difficulty','conflict_difficulty','caring_difficulty','change_difficulty',
      'support_difficulty','belonging_difficulty','money_difficulty','access_difficulty']='{}'::jsonb and
    jsonb_path_query_array(optional_scores,'strict $.*') <@ '[0,1,2,3,4,5,6,7,8,9,10,"na"]'::jsonb
  )
);
commit;
