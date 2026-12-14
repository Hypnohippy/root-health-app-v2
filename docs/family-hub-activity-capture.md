# Partner Hub activity capture (Stage 2A)

This change adds an opt-in, server-side event record to the existing fictional Introducer Demo. Capture is off unless `ROOT_HEALTH_FAMILY_ACTIVITY_CAPTURE_ENABLED=true`; the existing Hub feature switch, David-only server allowlist, verified Supabase Auth session, and active grant remain independently required. The UI receives the capture capability from the existing authenticated session response and does not enable it itself.

## Recorded fields

`professional_introducer_hub_activity_events` stores the authenticated Auth UUID, the exact active demo grant UUID, event type, optional approved topic/format/category, a UTC creation time, and a one-per-day session deduplication key. A support request contains only text the consultant deliberately submits (maximum 500 characters); the form warns against employer, employee, health, and identifying details and requires an explicit confirmation. Learning and paid-webinar interest are distinct event types. Topic exploration records only its fixed topic identifier and timestamp. Session records are coarse and deduplicated per grant per UTC date.

The schema has RLS enabled and no client policies. Direct `anon`/`authenticated` access is revoked; only the existing server-side Demo service client can read or insert. Each route request re-verifies the Supabase user, pilot allowlist, demo grant, expiry, and fictional organisation before storing the server-derived user and grant IDs. Caller-supplied identity or tenant fields are rejected.

## Exclusions and retention

Exercise answers, copied briefs, clipboard contents, employer or employee data, page history, email addresses, and V2 referral identifiers are not captured. Activity is not sent to AI, email, or another service. The migration does not delete or purge records. Before enabling capture, David must approve a retention period and operational deletion procedure; summaries should omit expired events once that policy is implemented. The table starts empty because the migration has not been applied.

## Release

1. Review the migration and focused tests.
2. Apply the additive migration only to the existing Introducer Demo Supabase project, after explicit approval.
3. Deploy the code to the existing `codex/professional-introducer-demo` environment, with the new capture variable unset.
4. Verify the current Hub pilot continues to work with capture disabled.
5. Only after privacy and storage acceptance, set the capture variable for the approved environment and test with an authorised synthetic/demo account.

Rollback is to unset the capture variable first, then revert the application commit. The empty additive table can remain; do not drop it automatically. No access grant, onboarding, agreement, employer, referral, or commission record is changed.
## Stage 2 capture and retention

Capture is separately gated by `ROOT_HEALTH_FAMILY_ACTIVITY_CAPTURE_ENABLED=true`; the normal Hub master flag, server-only pilot allowlist, verified Supabase Auth session, active unrevoked grant, and pinned Demo deployment checks remain required. Event payloads are allowlisted and identity/grant identifiers come only from the server session. The support-request form asks consultants not to include employer, employee, health, or identifying information. No exercise answers, generated briefs, clipboard contents, referral identifiers, or page-navigation history are captured. Session starts are deduplicated to one event per grant per UTC date.

The additive migration is not applied. Activity is read through the protected V2-to-Demo OIDC and purpose-signed read-only bridge. The receiver verifies the activated Demo onboarding row, matching canonical V2 introducer ID, Auth UUID, grant UUID, active expiry, and fictional demo organisation. Network interest counts require at least five distinct currently mapped active consultants. No cleanup job is included; captured data remains until an administrator-approved retention rule is designed and implemented. Before enabling capture, approve a retention period and deletion procedure. The default feature flag is off.
