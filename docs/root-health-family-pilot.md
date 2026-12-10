# Root Health Family limited pilot

The limited pilot adds a second, server-side membership check to the existing Hub master switch. It reuses the current Introducer authentication and demo grant; it creates no account, invitation, database, or entitlement.

## Server-side configuration

- `ROOT_HEALTH_FAMILY_HUB_ENABLED=true` is the master switch.
- `ROOT_HEALTH_FAMILY_HUB_PILOT_USER_IDS` is a comma-separated allowlist of Supabase Auth UUIDs. Only valid UUIDs are accepted. Keep this variable server-side; never use a `NEXT_PUBLIC_` name.
- An empty or invalid allowlist denies everyone. The API checks the existing verified Introducer session and active, unexpired demo grant before pilot membership. Thus pilot membership cannot restore expired or revoked demo access.

No environment variables are changed by this PR. For a later pilot, scope both variables to Preview branch `codex/professional-introducer-demo`; do not configure Production. The Hub link appears only after the authenticated session API succeeds.

## Membership and revocation

Add only the selected account's existing Auth UUID to the pilot allowlist. Remove it to revoke only Hub access; the account's normal Introducer demo grant and other demo features are untouched. Vercel environment changes apply to new deployments, so revocation is effective after the replacement branch deployment is Ready. Do not issue a new invitation or create another login for this pilot.

The Hub session API remains `no-store`; it returns no pilot UUID, administrator data, agreements, referrals, commission data, or other consultant records. Hub content remains fictional and static.
