-- Local proposal only. Existing completion is authoritative, including on upgrade.
alter table public.profiles add column orientation_step text
  check (orientation_step in ('assessment','body','coach','journal','insights'));
