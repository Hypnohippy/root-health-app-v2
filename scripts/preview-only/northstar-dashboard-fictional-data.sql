-- PREVIEW DATABASE ONLY: root-health-introducer-demo-preview
-- Fictional Northstar Studio data used to demonstrate the *existing live*
-- Workplace dashboard. Never run against Root live / customer projects.
-- Safe to re-run: deterministic marker checks prevent duplicate sample rows.
-- No real person's journal, voice content, private identity, email or payment.
BEGIN;
DO $$
BEGIN
 IF (SELECT count(*) FROM public.organisations) <> 1
 OR (SELECT count(*) FROM public.organisations WHERE name = 'Northstar Studio (fictional)') <> 1
 THEN RAISE EXCEPTION 'This seed may only run against the isolated Northstar Studio demo database'; END IF;
END $$;

WITH fictional AS (
 SELECT id FROM public.organisations WHERE name='Northstar Studio (fictional)'
)
INSERT INTO public.organisation_learning_reviews
 (id,organisation_id,created_by,review_date,sickness_days,turnover,agency_spend,overtime_hours,vacancies,
 business_events,business_event_notes,initiatives,initiative_notes,watch_items,root_reflection,confidence_label)
SELECT gen_random_uuid(),f.id,NULL,v.review_date,v.sickness_days,v.turnover,v.agency_spend,v.overtime_hours,v.vacancies,
 ARRAY['Fictional quarterly workforce review']::text[],
 'FICTIONAL ONLY: illustrative business measures, not measured customer outcomes.',
 ARRAY['Fictional wellbeing awareness programme']::text[],
 'FICTIONAL ONLY: used to demonstrate how management context can accompany anonymous wellbeing evidence.',
 ARRAY['Participation', 'Intervention attribution']::text[],
 'FICTIONAL SHARED DASHBOARD SEED: These invented management measures describe a mock employer; do not infer a causal link to wellbeing improvements.',
 'Fictional demonstration'
FROM fictional f
CROSS JOIN (VALUES
 ('2026-09-30'::date,134::numeric,8.0::numeric,18200::numeric,560::numeric,7::numeric),
 ('2026-10-31'::date,122::numeric,7.5::numeric,16900::numeric,505::numeric,6::numeric)
) v(review_date,sickness_days,turnover,agency_spend,overtime_hours,vacancies)
WHERE NOT EXISTS (
 SELECT 1 FROM public.organisation_learning_reviews r
 WHERE r.organisation_id=f.id AND r.review_date=v.review_date
   AND r.created_by IS NULL AND r.root_reflection LIKE 'FICTIONAL SHARED DASHBOARD SEED:%'
);

WITH fictional_members AS (
 SELECT m.organisation_id,m.profile_key, row_number() OVER (ORDER BY m.profile_key) AS rn
 FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id
 WHERE o.name='Northstar Studio (fictional)' AND m.role='employee' AND m.user_id IS NULL
), selected AS (
 SELECT * FROM fictional_members WHERE rn <= 18
)
INSERT INTO public.mind_entries
 (id,organisation_id,profile_key,user_id,thought_theme,tool,situation,created_at)
SELECT gen_random_uuid(),s.organisation_id,s.profile_key,NULL,
 CASE WHEN s.rn <= 6 THEN 'Workplace Pressure'
      WHEN s.rn <= 12 THEN 'Performance Pressure' ELSE 'Relationship Stress' END,
 CASE WHEN s.rn <= 6 THEN 'Breathing'
      WHEN s.rn <= 12 THEN 'Grounding' ELSE 'Reflection' END,
 'FICTIONAL DASHBOARD DEMONSTRATION ONLY — no private thought or reflection',
 now() - (19-s.rn)*interval '1 day'
FROM selected s
WHERE NOT EXISTS (
 SELECT 1 FROM public.mind_entries x
 WHERE x.organisation_id=s.organisation_id AND x.profile_key=s.profile_key
   AND x.situation='FICTIONAL DASHBOARD DEMONSTRATION ONLY — no private thought or reflection'
);

WITH fictional_members AS (
 SELECT m.organisation_id,m.profile_key,row_number() OVER (ORDER BY m.profile_key) AS rn
 FROM public.organisation_members m JOIN public.organisations o ON o.id=m.organisation_id
 WHERE o.name='Northstar Studio (fictional)' AND m.role='employee' AND m.user_id IS NULL
)
INSERT INTO public.voice_sessions
 (id,organisation_id,profile_key,user_id,category,topic,summary,created_at)
SELECT gen_random_uuid(),m.organisation_id,m.profile_key,NULL,'coach','Fictional wellbeing demonstration',
 'FICTIONAL DASHBOARD DEMONSTRATION ONLY — illustrative session count, no actual recorded conversation',
 now() - (9-m.rn)*interval '1 day'
FROM fictional_members m WHERE m.rn<=8
AND NOT EXISTS (
 SELECT 1 FROM public.voice_sessions s
 WHERE s.organisation_id=m.organisation_id AND s.profile_key=m.profile_key
   AND s.summary='FICTIONAL DASHBOARD DEMONSTRATION ONLY — illustrative session count, no actual recorded conversation'
);
COMMIT;
