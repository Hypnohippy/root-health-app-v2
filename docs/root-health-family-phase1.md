# Root Health Family Partner Hub — Phase 1

Phase 1 adds a separate authenticated `/family` route area to the existing Professional Introducer application. It reuses the existing signed-in account and the server-verified, current professional-demo access grant. It does not create accounts or alter agreement, acceptance, activation, password, demo, referral, commission, or employer learning workflows.

## Routes

- `/family/home`
- `/family/explore-root`
- `/family/learning-resources`
- `/family/opportunities`
- `/family/referrals`
- `/family/agreement-account`
- `/family/professional-learning`

The current `/choose-experience` page offers the Hub link only after the account is marked as an Introducer and a no-store request to `/api/family/session` confirms the Hub flag and the same authorized session. A disabled flag, missing session, or failed authorization leaves the link hidden. Existing demonstration routes remain unchanged.

## Server authorization and feature gate

`GET /api/family/session` calls the existing server-side `authorizeProfessionalIntroducer` guard. It returns a small profile summary for the current confirmed account and current active grant only. Responses are `no-store` and vary on Authorization. It does not return client, agreement, commission, administrator, or other-consultant records.

The route requires both `ROOT_HEALTH_FAMILY_HUB_ENABLED=true` and the existing verified Introducer deployment identity. No Vercel environment setting is added or changed in this PR. The feature therefore remains unavailable unless a separately approved deployment explicitly enables it.

The browser renders the Hub only after its request to the authenticated server route succeeds. All displayed opportunity examples and guidance are fictional/static content; they contain no employer or employee records. Static resources are not secret, so no sensitive data relies on client-side hiding.

## Phase 1 boundaries

- No live employer portfolio or client assignment.
- No live referral codes, employer names, commission details, or attribution records.
- No agreement administration or contract documents.
- No Root Global Admin route or capability.
- No professional-learning response capture, analytics, webinar booking, payment, or demand claim.
- No V2 learning-recommendation duplicate; opportunity examples teach consultants how to reason about hypothetical signals and actions.

## Verification

`npm run test:family-hub` tests session authorization behavior, closed feature gating, status payload minimisation, seven section links, fictional opportunity completeness, non-capture, admin separation, and responsive navigation markers. Existing Introducer tests should be run alongside it. No database write or live account is needed for these checks.
