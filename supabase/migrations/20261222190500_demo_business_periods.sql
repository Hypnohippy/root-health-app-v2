-- Introducer Demo database only. Append to the same fictional review, scoped per presenter.
begin;
alter table public.organisation_learning_reviews add column demo_periods jsonb, add column demo_revision integer;
create unique index demo_review_revision on public.organisation_learning_reviews(organisation_id,created_by,demo_revision) where demo_revision is not null;
commit;
