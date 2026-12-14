# Partner Success Stage 2B — verified live summary

This change adds a read-only, Root-admin-only summary route in existing V2 Global Admin and a purpose-bound read-only request over the established Vercel OIDC plus shared signed assertion bridge. The new request has its own signature domain and a 120-second lifetime, and it is not valid as an onboarding or activation assertion. No credentials are returned to the browser.

The summary requires `ROOT_PARTNER_SUCCESS_LIVE_ENABLED=true`, Vercel Production, the V2 main branch, the pinned V2 Vercel project, and the exact V2 Supabase URL/project reference. It returns 404 before admin/database work unless all are true. The existing `rootAgreementAccess` authorization remains mandatory after the deployment gate.

Selected-partner identity is derived from the exact canonical introducer ID and the accepted/activated V2 onboarding mapping, then verified by the Demo receiver against the exact Auth UUID, grant UUID, matching activated Demo onboarding record, active unexpired unrevoked grant, and the existing fictional organisation. No email/referral-code join is used. Only selected partner activity, campaign status/date summaries, and existing ledger status/count summaries are returned; employer names, campaign labels, contacts, employees, commission amounts, and exercise answers are excluded.

Collective learning summaries include only explicit event categories, derive identities from active grants that match activated onboarding rows, and suppress each signal below five distinct consultants. Topic exploration, guidance requests, format interests, and explicit paid-webinar interest remain separate. Passive page visits are not treated as commercial intent.

No Production environment setting is changed. This endpoint is off by default, and the receiver also requires Hub master and activity-capture flags. It must not be enabled until the Demo activity migration is separately reviewed/applied to the isolated Demo DB and both deployments have been reviewed. The route itself is read-only.
