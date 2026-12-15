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
