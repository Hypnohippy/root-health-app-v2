// Match Stage A submission eligibility. Only server-loaded memberships establish
// identity. Use one existing profile key per account internally, never a user ID.
export function employeeEvidenceFilter(organisationId, members = []) {
  const owners = new Map();
  const canonical = new Map();
  for (const member of members) {
    if (!organisationId || member.organisation_id !== organisationId) continue;
    const key = member.profile_key?.trim();
    if (!key) continue;
    const user = member.role === "employee" && member.activated_at && !member.revoked_at
      ? member.user_id?.trim() || null : null;
    // Conflicting or unlinked ownership cannot be resolved by row order.
    owners.set(key, owners.has(key) && owners.get(key) !== user ? null : user);
  }
  for (const [key, user] of owners) {
    if (user && !canonical.has(user)) canonical.set(user, key);
  }
  return (rows = []) => rows.flatMap(row => {
    const user = owners.get(row.profile_key?.trim());
    if (!user || row.organisation_id !== organisationId ||
        (row.user_id != null && row.user_id !== user)) return [];
    return [{ ...row, profile_key: canonical.get(user) }];
  });
}

export const reportingScores = ["stress_score", "burnout_score", "sleep_score",
  "recovery_score", "mood_score", "focus_score"];
export const validScore = value => Number.isFinite(value) && value >= 0 && value <= 10;

// One explicit baseline per person. Only later check-ins with at least one
// comparable measure can contribute to that person's longitudinal evidence.
export function verifiedJourneys(organisationId, members, assessments) {
  const rows = employeeEvidenceFilter(organisationId, members)(assessments)
    .filter(row => Number.isFinite(Date.parse(row.created_at)) &&
      reportingScores.some(key => validScore(row[key])))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const journeys = new Map();
  for (const row of rows) {
    const history = journeys.get(row.profile_key);
    if (!history) {
      if (row.assessment_type === "baseline") journeys.set(row.profile_key, [row]);
      continue;
    }
    const baseline = history[0];
    if (row.assessment_type === "checkin" && Date.parse(row.created_at) > Date.parse(baseline.created_at) &&
        reportingScores.some(key => validScore(baseline[key]) && validScore(row[key]))) {
      // A later score without a baseline for that same measure is not a pair.
      const checkin = { ...row };
      for (const key of reportingScores) {
        if (!validScore(baseline[key])) delete checkin[key];
      }
      history.push(checkin);
    }
  }
  return journeys;
}

// A reporting cohort is people, not the number of entries they created.
export function distinctReportingParticipants(rows = []) {
  return new Set(rows.map((row) => String(row?.profile_key || "").trim()).filter(Boolean)).size;
}

export function reportingCategoryCounts(rows, field, minimum) {
  const groups = new Map();
  for (const row of rows || []) {
    const value = String(row?.[field] || "").trim();
    const participant = String(row?.profile_key || "").trim();
    if (!value || !participant) continue;
    if (!groups.has(value)) groups.set(value, new Set());
    groups.get(value).add(participant);
  }
  return Array.from(groups, ([value, people]) => ({ [field]: value, count: people.size }))
    .filter((row) => row.count >= minimum)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
}

export function protectReportingActivity(evidence, minimum) {
  const mind = evidence.mindEntries || [];
  const journal = evidence.journalEntries || [];
  const voice = evidence.voiceSessions || [];
  if (distinctReportingParticipants([...mind, ...journal, ...voice]) < minimum) {
    return { ...evidence, mindEntries: [], journalEntries: [], voiceSessions: [] };
  }
  const themes = new Set(reportingCategoryCounts(mind, "thought_theme", minimum).map((row) => row.thought_theme));
  return {
    ...evidence,
    mindEntries: mind.map((row) => ({ ...row, thought_theme: themes.has(row.thought_theme) ? row.thought_theme : null })),
  };
}
