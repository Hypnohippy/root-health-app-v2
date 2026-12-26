# Root Connect · Google Sheets pilot

Local only. The reader calls the Sheets values API with the spreadsheets.readonly scope. Use a dedicated test service account with Viewer access only on approved aggregate files. Do not share employee-level worksheets or unrelated tabs. The provider reads the employer ID at A1, mapped headings on row 2 and approved columns below. The entire file must be suitable for Viewer sharing.

## Local acceptance and operation

- Administrators confirm employer permission, commercial approval and the mapping before activating a spreadsheet. The £495 fee is an approval record, not a payment instruction. Standard synchronisation does not create further charges.
- In the connection’s Manage panel, confirm continuing employer authorisation, select the employer time zone and explicitly approve daily imports and historical amendments. The first run is scheduled for 06:00 local time tomorrow. A connection is manual until scheduled. Pause stops daily work. Disconnect also stops manual reads. Remove the Viewer grant in Google to revoke the upstream share.
- The private worker polls every minute, claiming up to 20 due connections per cycle. The SQL claim requires current employer coverage and a connected source, serialises concurrent claims, advances the revision and leases the connection for 30 minutes. On failure it preserves the last successful time, leaves history untouched and allows retry when the lease expires. On success it schedules the next local morning, with no synthetic entries for missed runs. A superseding pause, disconnect, manual import or claim invalidates in-flight work.
- A full approved-range read checks historical periods, includes zero, skips blanks and uses the existing Business Measures ledger. Missing previously imported periods, changed headings, overlapping ownership or a different A1 employer marker require review. A correction supersedes the earlier version for that connection only. A successful manual refresh schedules tomorrow’s run if daily updates are enabled.
- The local worker entry point is `node --experimental-default-type=module scripts/root-connect-worker.mjs`. It accepts a loopback Supabase URL and isolated service role only. Supply ROOT_CONNECT_LOCAL_SHEETS_TOKEN and ROOT_CONNECT_LOCAL_EXPIRES (ISO UTC) in the process environment via a secure launcher. The worker exits before expiry. The administration server also needs an independent high-entropy ROOT_CONNECT_KEY for preview authentication. Never put secrets in client configuration, command arguments, screenshots or source control. The in-memory acceptance fixture runs the same worker loop with an injected database client and an accelerated deadline.
- Isolated scheduler checks: `node --experimental-default-type=module --test tests/connect-daily.test.mjs`.

## Amendment acceptance

Birch Works revision 2 was exported read-only from Drive and replayed into the isolated ledger because the previous session was ephemeral. Sheets API reads of the saved update confirmed January sickness 17 → 12. One linked replacement, nine identical records and ten unique active records. Replay left all rows identical. Ash Grove's nine records matched before and after and on an independent refresh. No provider writes. These are isolated acceptance results, not persistent customer records.

## Hosted authentication and scheduling · 23 December 2026

The dedicated Google project root-connect-prod-1092451795 (225742660426) is separate from the test reader. The root-connect pool has one disabled provider root-v2. Keep it disabled until an approved deployment exists. The team issuer is https://oidc.vercel.com/david-princes-projects-d7530e40 and the default Google provider audience is required. The mapping is google.subject=assertion.sub,attribute.project_id=assertion.project_id. The verified Google condition is

```
assertion.owner_id == 'team_EnIE8t0nHfgiky6VEkUmJh7a' &&
assertion.project_id == 'prj_XRyykP2byrJeHZ5hkI3QpGOjF2oO' &&
assertion.environment == 'production' &&
assertion.sub == 'owner:david-princes-projects-d7530e40:project:root-health-app-v2:environment:production' &&
assertion.deployment_id == 'PENDING_APPROVED_DEPLOYMENT'
```

Only principalSet://iam.googleapis.com/projects/225742660426/locations/global/workloadIdentityPools/root-connect/attribute.project_id/prj_XRyykP2byrJeHZ5hkI3QpGOjF2oO has roles/iam.workloadIdentityUser on the dedicated reader. Keep this pool exclusive to this provider. The deployment lock must rotate on each approved V2 release, including rollback. Employer activation never changes the policy.

### Pending approval

- Verify remaining Vercel spend allowance and actual billing treatment first. The Pro plan supports minute frequency. The inactive example in root-connect-cron.example.json polls every 15 minutes UTC (96 invocations/day), matching quarter-hour offsets. Each opted-in connection is due at 06:00 local time, subject to queue delays. Scheduled requests are bounded to 20 claims, stop starting new claims at 60 seconds and have a 150-second timeout. Failed leases retry after 30 minutes. Use no additional paid services.
- Only after approval, configure server-only Production variables ROOT_CONNECT_WIF_PROVIDER=//iam.googleapis.com/projects/225742660426/locations/global/workloadIdentityPools/root-connect/providers/root-v2 and ROOT_CONNECT_WIF_READER=root-connect-sheets-reader@root-connect-prod-1092451795.iam.gserviceaccount.com. Retain the private ROOT_CONNECT_KEY for preview signing. Require a high-entropy CRON_SECRET of at least 32 characters with no client exposure. Check existing cron dependencies before any secret changes. ROOT_CONNECT_SCHEDULE_ENABLED must equal 1 to accept calls. No local Google token, user login, private key or downloaded credentials. The example is not an active vercel.json.
- Before enabling, verify the approved commit, database compatibility, V2 target URL and that only fictional opt-ins will be due. No hosted migrations or data writes are authorised at preparation. Set the exact reviewed deployment ID in the condition while disabled. Read back the full condition before enabling. Never remove the deployment check for Preview or local testing.
- For genuine acceptance, share only dedicated fictional aggregate sheets as Viewer. Use Root administration and commercial sign-off (no charge during acceptance). Confirm scheduled reads in the ledger against the fictional records only. Verify another automatic execution after the 600-second credential lifetime, ideally next day, with new IAM issuance and updated last-success time. Record only non-sensitive status, timestamp and counts. Demonstrate Preview rejection. Simulated exchanges are not hosted acceptance.
- Stop by pausing the schedule, disabling the Google provider and removing file shares when needed. Previously issued access tokens can remain valid until expiry. Preserve all history.
