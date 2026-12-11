# Root Health Family intelligence boundaries

These are future data contracts, not enabled data integrations. Phase 2's fictional scenario lab does not connect employer relationships to the Hub. No Global Admin code, permission grants, reporting API, migration, or real employer feed is introduced by this document.

## Employer-approved intelligence

**Purpose:** provide one named, explicitly authorised consultant with a limited aggregate view for one employer that approved the relationship and reporting permission.

**Proposed read contract:**

```json
{
  "contractVersion": 1,
  "employerId": "server-verified-id",
  "relationshipId": "server-verified-consultant-employer-link",
  "reportingPeriod": { "from": "ISO-8601", "to": "ISO-8601", "label": "28 days" },
  "sourceStatus": "current | stale | incomplete | suppressed",
  "privacyMinimum": 5,
  "measures": [{ "key": "employer-approved-measure", "value": 0.0, "numerator": 0, "denominator": 0 }],
  "comparisons": [{ "priorPeriod": "ISO-8601 range", "currentPeriod": "ISO-8601 range", "comparable": true }],
  "limitations": ["plain-language evidence limit"]
}
```

The server must derive employer, consultant, tenant and reporting permission from authenticated Root records on every read. It must return aggregate values only, respect suppression before and after comparisons, and reject stale, incomparable, incomplete, or unauthorised records. Never include employee names, email addresses, user IDs, individual responses, small-group breakdowns, or infer suppressed values. Opportunity rules must be versioned and explainable; they guide a discussion and do not diagnose or establish causality.

## Partner Success Intelligence

**Owner:** David's private Root Health Global Admin only. This is not a Partner Hub feed.

**Proposed private contract:** partner account ID; Hub sign-in and module activity aggregated by reporting period; support requests and their status; referral count and follow-up state under current attribution rules; relationship follow-up suggestions with evidence and uncertainty. Exclude client wellbeing measures, employee information, agreement contents, credentials, private consultant exercise text and inferred commission. Access, retention, audit and purpose must be approved within Global Admin's existing server-side permission model before implementation.

No Hub endpoint may read or return this contract.

## Collective Professional Learning Intelligence

**Owner:** David's private Root Health Global Admin only. This is separate from client intelligence and Partner Success Intelligence.

**Proposed aggregate contract:** reporting period; optional learning question topic; requested guidance topic; training interest; explicitly selected paid-event interest; confirmed booking count where a booking system already records it; minimum eligible respondent threshold; suppression state; source and limitations. Participation must be voluntary and purpose-specific. Paid-event interest is not a purchase, booking or demand forecast. Apply small-cell suppression and avoid cross-topic reconstruction. Keep free-text questions private to the authorised workflow or aggregate them only after an approved privacy review.

No WhatsApp scraping or collection from group messages. No Hub learning responses are stored in this phase.

## Phase 2 boundary

The current `familyHubIntelligence.js` engine consumes explicitly fictional scenario fixtures only. The read-only demo aggregate source is a separate, threshold-protected snapshot of the existing fictional Introducer Demo store. It is not joined to fixtures or treated as platform activation, repeat platform use, learning follow-through or employer-authorised change. Each future contract requires a separate approval, security review and tests before its source is connected.
