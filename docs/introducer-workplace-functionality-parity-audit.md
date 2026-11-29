# Root Workplace: live platform vs Introducer Preview — functionality audit
Date: 2026-11-29
Scope: `Hypnohippy/root-health-app-v2` live `main` vs isolated `codex/professional-introducer-demo`, with screenshot acceptance evidence supplied by owner.

## Buyer acceptance goal
An introducer must demonstrate the **same decision journey** an employer buys: organisational context → anonymous workforce evidence → questions to Ask Root → proposed intervention → executive review/measurement → commercial options. Merely having links and explanatory pages is **not parity**.

## Findings (code-inspected, NOT full browser acceptance)
| Capability | Live implementation | Introducer Preview evidence | Gap and disposition | Priority |
|---|---|---|---|---|
| Workplace dashboard | `/org-insights`; privacy-protected `/api/organisation/insights` | Same page; Preview routes to verified synthetic org via `organisationInsightsServer.js` | Existing functional snapshot; validate every control on fake org, suppression thresholds and drill-down | P0 acceptance |
| Organisation Learning | `/organisation-learning` multi-method review (manual, spreadsheet, connected), history, business measures and organisational events; save `organisation_learning_reviews` | Nav redirects to explanatory overview. Original page contains customer onboarding, direct writes and real setup flows | Build dedicated *fictional* review editing/history pathway, with demo-only service APIs and no customer onboarding or external integrations | P0 |
| Structure & People | `/organisation-structure`, workforce directory and administration | Dedicated introducer service `/api/introducer/organisation-structure` for synthetic structure/invitation previews | Present but test create/update units, search, proposed invite, identities, no outward email, restoration | P0 acceptance |
| Ask Root | `/hr-coach` + `/api/organisation-coach`, rich employer evidence and optional voice | `/api/organisation-coach` blocked as unmetered; overview is explanatory only | Build **real metered text Q&A** against privacy-protected fictional `/api/organisation/insights` snapshot; separately review voice expense and restrictions | P0 |
| Executive Review | `/executive-review` consumes organisation aggregates | Shared page and synthetic org snapshot access | Verify metrics, executive commentary, export, disclosure and navigation through completed buyer story | P0 acceptance |
| Interventions | `/presentation-support` includes real proposal POST to roothealthops.com and Formspree; in-dashboard initiative/communications | Only overview and Launch Kit; no safe request submission | Build synthetic initiative selection/planning and mock request confirmation, never send real proposals | P0 |
| Pricing | `/organisations/pricing` shows workforce tiers and checkout/lead journeys | Explanatory summary only | Display truthful current read-only pricing catalogue/terms with no checkout; verify source of commercial amounts at release | P1 |
| Launch Kit | Demo-specific `/launch-kit` builds materials from synthetic org aggregate | Existing customer-derived content path | Test type selection, content consistency, copy, download, print, no real distribution | P1 acceptance |
| Personal Voice + Playbook | `/coach`, `/playbook` | Proven: conversation, save plan, spoken review; metered and terminated | Regression tests against fictional account and shared £10 controls | P0 keep working |

## Security and commercial constraints
1. The source of all organisation evidence in Preview is the **current authenticated introducer's verified, unexpired, unrevoked grant** bound to the single `status='demo'` organisation; no organisation ID from the browser is trusted.
2. Model input must be assembled server-side from `protectOrganisationSnapshot()` output only; do not send member rows, raw assessment observations, private journal or voice narratives, employee IDs or suppressed small-cohort evidence.
3. No real employee invitations, Stripe checkout, external proposal form/email submission, contact import, new employer signup, production Supabase access, or customer data.
4. Any AI use reserves *before* provider dispatch in the existing global `pg_advisory_xact_lock(707052,1)` budget ledger. Budget is an estimated £10/month shared allowance, not a guarantee of billed cost.
5. The public access/AI endpoints fail closed on missing identity, invalid demo grant, budget exhaustion and API errors. Provider error details remain server-side.
6. All new operations are Intro Preview-only: no real customer's Root application changes. Keep safe simulated actions explicitly labelled as fictional.

## Functional release plan
**Slice A — Ask Root text (start here):** authenticated real questions; approved protected aggregates only; 1000-character question and six-turn history bounds; up to 700 model output tokens; £0.30 conservative per request; 12 AI operations per user/24h existing policy; budget and audit include these operations. Demonstrate questions about stress, evidence strength and next action, explain missing/insufficient evidence. *Must pass test with real provider response and budget entries before calling it operational.* Live Ask Root voice remains outside this slice.

**Slice B — Organisation Learning:** dedicated `/introducer/...` review service and scoped fictional records; data-entry form, historical view and update impact on aggregate dashboard. No customer setup, spreadsheet imports or external connections unless separately sandboxed.

**Slice C — Interventions:** plan initiative from protected findings; preview narrative, owner and review cadence; create a *demo-only* request preview with no notifications. Validate link to Executive Review and Launch Kit.

**Slice D — Pricing and polish:** read-only commercial catalogue with explicitly sourced rates, no payment or conversion, then complete navigation and mobile/contrast accessibility.

## Acceptance matrix (not yet executed)
- Each top-level link opens a working buyer-relevant demonstration, not descriptive placeholder.
- User asks Ask Root 3 grounded questions; replies reference Northstar's protected snapshot and never name employees. Budget ledger shows 3 bounded reservations and shared ceiling remains effective.
- New synthetic Organisation Learning review is editable, versioned and reflected in later synthetic employer reporting; no external organisation is modified.
- Intervention recommendation can be reviewed and copied but triggers no outbound email, webhook or real billing.
- Structure & People and Executive Review complete read-only and demo-safe actions with no privacy leak.
- An expired or revoked introducer grant is denied by every route and UI; unrelated organisation ID is denied.
- Full desktop and mobile flow passes without missing tabs, blank responses, budget bypass or dead controls.

## Evidence and outstanding limitations
- Screenshot shows live navigation has Organisation Learning, Ask Root, Interventions and Pricing; Preview originally hid them. PR #104 restored labels as explanatory views, not functional parity.
- Verified code: `components/Nav.js`, `app/org-insights/page.js`, `lib/organisationInsightsServer.js`, `app/organisation-learning/page.js`, `app/hr-coach/page.js`, `app/api/organisation-coach/route.js`, `app/presentation-support/page.js`, `app/organisations/pricing/page.js`, `app/organisation-structure/page.js`, `app/launch-kit/page.js`, `lib/introducerRestrictedActions.server.js`.
- **Not yet proven:** live buyer journey parity, every client-side button, pricing accuracy, data update semantics, provider outputs and end-to-end UI test across roles. Do not mark the audit 'passed' based only on equal source files or green build checks.
