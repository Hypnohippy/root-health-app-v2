/** UI visibility only. The API's existing server-side authorization remains authoritative. */
export function isFamilyHubEntryAuthorized(identity, responseOk, payload) {
  if (identity?.introducerDemo?.enabled !== true || responseOk !== true) return false;
  if (!payload?.member?.verifiedEmail || payload?.permissions?.fictionalDemo !== true) return false;
  return payload.permissions.liveEmployerPortfolio === false
    && payload.permissions.rootAdministration === false
    && payload.permissions.otherConsultantRecords === false
    && payload.permissions.learningFeedbackCapture === false;
}
