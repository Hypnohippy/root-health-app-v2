# Partner Success Intelligence — Stage 1

## Scope and data boundary

Stage 1 is an administrator-only synthetic scenario panel inside the existing V2 Global Admin Introducers page. The panel mounts only after the existing authenticated `/api/admin/introducers` request succeeds. It adds no route, database table, migration, external service, Hub event collection, or live cross-project read. All displayed people, identifiers, campaigns, referrals, activity, requests, and support actions are labelled fictional. Editing the scenario changes browser memory only and resets on refresh. The UI sends no messages.

The existing Root administrator API remains the authorization boundary. A consultant session does not authorize this page or its API. Existing identity/status, referral attribution, agreement, onboarding, commission, and Partner Hub records are not changed.

## Synthetic recommendation rules

- An explicit open support request recommends a human response. Resolving the request removes that prompt.
- An open promised action with a due date before the evaluation time creates an overdue reminder. The prompt states that the date does not prove whether off-platform contact happened.
- An attributed referral awaiting progression for at least 14 days may suggest a supportive check-in, not a commercial conclusion.
- An explicit open guidance request may suggest an existing resource. It is not consent for sales contact.
- Hub recency is reported as a factual date/age. Inactivity alone never creates an unsuccessful-partner label or support recommendation.
- Topic exploration, explicit guidance requests, format interest, and explicit paid-webinar interest are separate signals. A paid webinar count requires an explicit format expression and distinct partner. Network groups below five are suppressed. Fixture counts are explicitly illustrative, not demand evidence.

## Future narrow activity contract (not implemented in Stage 1)

The next approved stage should collect only disclosed, proportionate events: `hub_session_started` (coarse recency, not page-level tracking), `topic_explored` (topic taxonomy only), `guidance_requested` (topic/format, explicit opt-in), `format_interest_expressed` (explicit choice; paid webinar must be explicit), and `support_requested` (explicit request and category). Never collect learning exercise answers, generated/copied briefs, clipboard content, employee-level information, or passive purchase-intent signals. Support actions/follow-up dates belong in the existing V2 administrator relationship record.

Any later read contract must resolve the chain exactly: canonical V2 introducer ID → verified onboarding mapping → Introducer Demo Auth UUID → active, unrevoked, unexpired grant. Do not authorize or join identities by email. A server-to-server read-only summary should return coarse Hub recency and opt-in aggregates for only the mapped partner, with provenance, event window, known limitations, and minimum-group suppression for network summaries. Employer opportunities require a separately verified consultant-to-employer relationship and employer reporting permission; referral attribution alone is insufficient. No such tables, endpoint, mapping, permission, or cross-project bridge are added here.

## Human workflow

The synthetic panel demonstrates six statuses: Follow up, Offer guidance, Training discussion, Conversation arranged, Support completed, and No action required. Every action has an owner and due date and can be marked complete in the scenario. These are not persisted support records and cause no automatic contact.
