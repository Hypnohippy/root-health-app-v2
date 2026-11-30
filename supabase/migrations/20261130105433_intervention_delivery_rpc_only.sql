-- Force HR delivery changes through atomic, validated record_intervention_delivery().
-- Prevent a browser from bypassing the action/date checks with direct writes.
revoke insert,update,delete on public.organisation_intervention_deliveries from public,anon,authenticated;
grant select on public.organisation_intervention_deliveries to authenticated;
