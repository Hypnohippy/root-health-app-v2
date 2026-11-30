# Root Health — Intervention evidence journey audit

**Scope:** Real employer/employee app on `main`; no Root Health Ops integration, no fictional demo writes.

## Evidence chain

| Stage | Current source of truth | Gate / limitation |
|---|---|---|
| 1. Recommendation | `/presentation-support` recomputes from authorised organisation evidence | Recommendation is not proof of intervention delivery |
| 2. Proposal | Form POST to Root Health Ops proposal-request API | **No automatic Ops → employer intervention record sync.** HR independently creates a reviewed plan in Root |
| 3. Outcome registration | `organisation_actions`, intervention type, prespecified `success_measure` | HR confirms before intervention starts. Cannot retroactively claim prospectively defined success |
| 4. Delivery | `record_intervention_delivery` RPC and `organisation_intervention_deliveries` | HR membership; actual date, presenter, online/in-person, delivered status, attendance, coverage; no employee attendance list |
| 5. Workshop feedback | `record_intervention_feedback_tally` RPC and `organisation_intervention_feedback_tallies` | HR-reported four **mutually exclusive** aggregate categories; total cannot exceed confirmed attendance; nonresponses derived. This is not independent employee evidence |
| 6. Optional employee reflection | Normal employee `/assessment` check-in → `intervention_reflection_candidate` → `submit_intervention_reflection` | Available after eligible dated delivery; skip permitted, one saved response per user/intervention; HR has no access to individual rows. Aggregate RPC suppresses small categories |
| 7. Measured outcome | `evaluateInterventionOutcome` via authorised review API | Confirmed delivery, predetermined targeted metric, dated check-ins, >=5 matched observations. Observational only and not necessarily attendees |
| 8. Business trends | Organisation Learning | Separate longitudinal employer-reported context; **not** presently intervention-specific attribution |
| 9. Learning / later recommendation | Existing recommender continues to use organisation snapshot | **No evidence-weighted intervention learning/ranking engine yet.** Outcome review must not masquerade as adaptive proven efficacy |

## QA and safety boundaries

- Source of truth is Root Health, **not Root Health Ops**. Online/in-person is distinct from company-led/external-presenter.
- `intervention-hr-tally-e2e-audit.test.mjs` checks user-visible categories, database membership and delivery guards, the tally/read projection, private reflections, and noncausal outcome wording.
- Existing `organisation-intervention-review.test.mjs` and `intervention-delivery-feedback.test.mjs` remain required.
- The new HR tally table has RLS; anonymous SELECT and authenticated direct INSERT/UPDATE are revoked. Writes only through an HR membership checking RPC.
- Workshop tallies are **HR-reported**; private employee reflections are **individually submitted**, and measured wellbeing trends are **independent**. No arithmetic mixes the three into an efficacy percentage.
- If intervention was not delivered, no measured benefit is awarded.
- If feedback totals exceed attendance, the server/database reject them rather than allowing impossible response rates.
- No intervention, attendance or private employee record was seeded to production as part of this release.

## Remaining authenticated acceptance

1. HR creates a prospective intervention action, completes it, records real delivery, then saves an aggregate tally and verifies corrected counts survive refresh.
2. Employee makes a normal eligible workplace follow-up check-in and voluntarily answers or skips one reflection. Confirm the check-in saves without reflection and a user cannot submit twice.
3. Verify HR receives only privacy-qualified aggregated private reflections, with suppression of small categories.
4. Verify an after-review observational outcome appears only with sufficient eligible matched check-ins.
5. Check organisation scoping across accounts, invalid totals and non-delivery. These require real authorised sessions and **have not been performed** by source/CI/unauthenticated route testing alone.

## Next phase

Integrate multiple intervention records into defensible outcome histories and future recommendation prioritisation only after authenticated acceptance and adequate comparable evidence. Avoid causal-effect claims without a suitable evaluation design.
