// Personal context comes from resolvePersonalRootContext, never workplace storage.
export const historySize = 20;

export async function loadMindHistory(client, context, page = 0) {
  if (context?.scope !== "personal" || !context.userId || !context.profileKey) {
    throw new Error("Missing Personal context");
  }
  const start = page * historySize;
  const { data, error } = await client.from("mind_entries")
    .select("id,created_at,tool,emotion,intensity,outcome_label,outcome_score")
    .eq("profile_key", context.profileKey)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + historySize);
  if (error) throw error;
  return { rows: data.slice(0, historySize), hasOlder: data.length > historySize };
}

export function describeMindEntry(entry) {
  const tool = entry.tool?.trim() || "Mind activity";
  const measurement = /^Root Measurement\s*[-–—:]\s*(Before|After)$/i.exec(tool);
  const phase = measurement?.[1].toLowerCase() ||
    ({ before_intervention: "before", after_intervention: "after" })[entry.outcome_label];
  const number = value => value != null && String(value).trim() && Number.isFinite(Number(value))
    ? Number(value) : null;
  if (phase === "before" || phase === "after") {
    const score = number(entry.outcome_score) ?? number(entry.intensity);
    const label = phase === "before" ? "Before intervention" : "After intervention";
    return score !== null && score >= 0 && score <= 10 ? label + " · " + score + "/10" : label;
  }
  if (tool === "Panic Reset Journey") {
    const change = number(entry.intensity);
    return change === null ? tool : tool + " · change " + (change > 0 ? "+" : "") + change;
  }
  return tool;
}
