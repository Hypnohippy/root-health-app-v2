import assert from "node:assert/strict";
import test from "node:test";
import { getRootDestination } from "../lib/rootNavigator.js";

const organisationId = "7e700070-0070-4070-8070-000000000070";
function demo(overrides = {}) {
  const identity = {
    introducerDemo: {
      enabled: true,
      employerAdminAvailable: true,
      organisationId,
    },
    workplace: { activeOrganisation: { organisation_id: organisationId, role: "hr_admin", isIntroducerDemo: true } },
    capabilities: { canUseWorkplace: true, canUsePersonal: true },
    activeExperience: "workplace",
  };
  return {
    ...identity,
    ...overrides,
    introducerDemo: { ...identity.introducerDemo, ...overrides.introducerDemo },
    workplace: { ...identity.workplace, ...overrides.workplace },
    capabilities: { ...identity.capabilities, ...overrides.capabilities },
  };
}

test("authorised fictional employer uses genuine Organisation Learning page rather than Dashboard", () => {
  assert.equal(getRootDestination(demo(), "/organisation-learning"), null);
  assert.equal(getRootDestination(demo(), "/organisation-learning/"), null);
});

test("restricted introducer routes remain restricted", () => {
  for (const pathname of ["/hr-coach", "/presentation-support", "/organisations/pricing"]) {
    assert.equal(getRootDestination(demo(), pathname), "/org-insights");
  }
});

test("grant, employer ID and Workplace capability must all match", () => {
  assert.equal(getRootDestination(demo({ introducerDemo: { employerAdminAvailable: false } }), "/organisation-learning"), "/org-insights");
  assert.equal(getRootDestination(demo({ introducerDemo: { organisationId: "different" } }), "/organisation-learning"), "/org-insights");
  assert.equal(getRootDestination(demo({ capabilities: { canUseWorkplace: false } }), "/organisation-learning"), "/org-insights");
  assert.equal(getRootDestination(demo({ workplace: { activeOrganisation: null } }), "/organisation-learning"), "/org-insights");
});

test("ordinary customer Organisation Learning routing stays unchanged", () => {
  assert.equal(getRootDestination({
    capabilities: { canUseWorkplace: true, canUsePersonal: true },
    workplace: { activeOrganisation: { role: "organisation_admin" } },
    activeExperience: "workplace",
  }, "/organisation-learning"), null);
});
