# Root Workplace ↔ Introducer Preview parity contract
Checked: 2026-11-29. Source of truth: `main` live Workplace application. Target: isolated `codex/professional-introducer-demo`.

## Rule
Same customer-facing headings, options and *working* journeys as live Root Workplace, applied to fictional organisation data. No additional product tabs or substituted products; previews of externally consequential steps must be clearly labelled and must not send real email, subscriptions, payment, invitations or customer records. Features that do not meet parity remain documented as gaps; a rendered button alone is not acceptance.

## Navigation — exact live order
Source: `components/Nav.js` on `main`; same file on demo branch.
1. Dashboard — `/org-insights`
2. Organisation Learning — `/organisation-learning` (demo uses authorised `/introducer/workplace-overview?section=organisation-learning`)
3. Structure & People — `/organisation-structure` (only for authorised organisation administrators)
4. Ask Root — `/hr-coach` (demo uses authorised `/introducer/workplace-overview?section=ask-root`)
5. Executive Review — `/executive-review`
6. Interventions — `/presentation-support` (demo uses authorised `/introducer/workplace-overview?section=interventions`)
7. Pricing — `/organisations/pricing` (demo uses authorised `/introducer/workplace-overview?section=pricing`)

`/launch-kit` exists as a distinct route on live `main`, but is NOT a Workplace top-level navigation item. The demo introduced it as an extra menu entry. Removed from top-level demo menu and from Interventions' secondary CTA; this is a navigation fix, NOT deletion of the page or its data.

## Verified implementation and remaining acceptance gaps

| Live heading | Live page / working behaviour | Current demo implementation | Parity verdict |
|---|---|---|---|
| Dashboard | `app/org-insights/page.js`, detailed aggregate outcomes, employer controls and embedded analysis | Same route over fictional employer with guarded/limited employer actions | **Partial** — compare every dashboard card, action, report, and access boundary in-browser |
| Organisation Learning | `app/organisation-learning/page.js`, organisation onboarding, numeric business measures, spreadsheet import/preview, events, initiative notes, comparison and saving | Authenticated manual fictional review creation/history at `app/introducer/workplace-overview/page.js` | **Partial** — missing spreadsheet import/mapping and multiple real-page workflows; must not trigger real onboarding |
| Structure & People | `app/organisation-structure/page.js`, structure tree, departments/units, staff roster, workforce import, invitations, access roles | Same route with fictional unit/role support; real emails/invite execution and uploads blocked | **Partial, intentional safety difference** — test role changes, structure tree, preview invitations, no emails |
| Ask Root | `app/hr-coach/page.js`, context-aware Q&A, source-context cards, reviewed action creation, protected evidence PDF, document creation, action status views | Authorised evidence-backed text Q&A, fictional per-user/grant action save/read, evidence PDF, user-labelled draft export | **Partial** — style, evidence presentation, follow-up state transitions, output verification differ; no production action writes |
| Executive Review | `app/executive-review/page.js`, evidence strength, trend charts, strategic themes, board recommendations and next steps | Same route over fictional employer, subject to privacy thresholds | **Needs comparative browser acceptance** — verify all sections, charts and export actions |
| Interventions | `app/presentation-support/page.js`, *Recovery & Resilience Workshop*, audience, preferred duration, support option, delivery format, location, contact, discussion and notes; real proposal submission | Fictional proposal preview and copy (now aligned field names and option values); no actual sending | **Partial, intentional safety difference** — no real proposal delivery; ensure preview confirmation communicates this |
| Pricing | `app/organisations/pricing/page.js`, full presentation of value, memberships, qualifications, pilot, programme details and contact/application CTAs | Simplified workforce band selector with published headline prices; no checkout or applications | **Partial** — entire live pricing narrative, sections, FAQ and qualification journey still need parity |

## Acceptance and release gates
1. Compare displayed headings/menu order for both desktop and mobile, role-gated structure access. New demo tabs must not exist unless the live Nav adds them.
2. Walk every live-page section and control. For safe on-screen actions, match behaviour; for consequential real-world actions, permit only a working fictional simulation with explicit confirmation and no external effect.
3. For each data mutation, confirm response, readback by ID, refresh persistence, correct grant/user/organisation isolation, no production data.
4. Ask Root: demonstrate follow-up question, saved action, status progression where supported, evidence PDF, document draft, clear provenance and user-review boundaries.
5. Protect shared £10/month AI allowance; do not silently enable extra AI or browser voice features.
6. Verify exact-head CI, isolated Preview deploy, and **human browser acceptance** before declaring full parity.
7. Do not copy production secrets, unrestricted invites/real proposals, commercial checkout or private employee-level records to demo.

## This change set
- Remove demo-only Launch Kit from the menu and stop treating it as an Interventions destination.
- Align fictional intervention proposal options/labels with the actual live workshop form; preserve no-send safety.
- Add a regression contract for exact menu set/order and proposal option parity.

**Status:** Navigation correction coded, not a claim that every Workplace function is already equivalent. Remaining functional gaps above are explicit follow-up work.
