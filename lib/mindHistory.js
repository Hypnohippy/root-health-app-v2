// Only the authenticated Personal profile can supply a history key. Stage C
// independently checks the owner of every selected row.
export const historySize = 20;

function scoped(client, context, sessions, detail = false) {
  if (context?.scope !== "personal" || !context.userId || !context.profileKey) {
    throw new Error("Missing Personal context");
  }
  const fields = sessions
    ? "id,started_at,intervention_name,before_score,after_score,completed" +
      (detail ? ",emotional_state,user_observation,intervention_slug,intervention_version" : "")
    : "id,created_at,tool,intensity,outcome_label,outcome_score" +
      (detail ? ",emotion,situation,automatic_thought,reframe,next_step,thought_notice,thought_question,thought_next_step" : "");
  const query = client.from(sessions ? "intervention_outcomes" : "mind_entries")
    .select(fields).eq("profile_key", context.profileKey);
  return sessions ? query.eq("source", "mind") : query;
}

export async function loadMindHistory(client, context, page = 0, sessions = false) {
  const start = page * historySize;
  const { data, error } = await scoped(client, context, sessions)
    .order(sessions ? "started_at" : "created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + historySize);
  if (error) throw error;
  return { rows: data.slice(0, historySize), hasOlder: data.length > historySize };
}

export async function loadMindDetail(client, context, id, sessions = false) {
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !id || !auth?.user || auth.user.id !== context?.userId) {
    throw new Error("Personal session unavailable");
  }
  const { data, error } = await scoped(client, context, sessions, true).eq("id", id).maybeSingle();
  if (error || !data) throw new Error("Entry unavailable");
  return data;
}

function score(value) {
  if (value == null || !String(value).trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 10 ? n : null;
}

export function mindMoment(row) {
  const rawTitle = (row.tool || row.intervention_name || "").trim();
  const title = /_|^[\da-f-]{32,}$/i.test(rawTitle) ? "" : rawTitle;
  if ("before_score" in row) {
    return { kind: "Measured session", title: title || "Guided practice",
      before: score(row.before_score), after: row.completed === true ? score(row.after_score) : null };
  }
  const phase = /^Root Measurement\s*[-–—:]\s*(Before|After)$/i.exec(title)?.[1].toLowerCase()
    || (row.outcome_label === "before_intervention" ? "before" : row.outcome_label === "after_intervention" ? "after" : null);
  if (phase) {
    const reading = score(row.outcome_score) ?? score(row.intensity);
    // An older Panic Reset saved a full pair on the After row itself.
    // Never infer a pair from adjacent dates, shared emotions or titles.
    const pair = phase === "after" && /^Before: (\d+)\/10\. After: (\d+)\/10\. Improvement: (-?\d+) points\.$/.exec(row.next_step || "");
    const linked = pair && reading != null && Number(pair[2]) === reading &&
      Number(pair[1]) - reading === Number(pair[3]);
    return { kind: "Intensity", title: phase === "before" ? "Before intervention" : "After intervention",
      before: phase === "before" ? reading : linked ? score(pair[1]) : null,
      after: phase === "after" ? reading : null, panic: Boolean(linked) };
  }
  if (title === "Panic Reset Journey") {
    const change = String(row.intensity ?? "").trim();
    return { kind: "Recovery", title, panic: true,
      change: change && Number.isFinite(Number(change)) ? Number(change) : null,
      feedback: new Map([["2", "Calmer"], ["1", "Slightly calmer"], ["0", "Unchanged"], ["-1", "Still overwhelmed"]]).get(change) };
  }
  const reflection = /cbt|refram|journal|values|reflection/i.test(title);
  const feedback = ["Much better", "A little better", "No change", "Worse"].includes(row.outcome_label)
    ? row.outcome_label : null;
  return {
    kind: reflection ? "Reflection" : /check.in/i.test(title) ? "Check-in" : "Guided practice",
    title: title || "Mind activity",
    intensity: score(row.intensity), feedback,
  };
}

export function describeMindEntry(entry) {
  const moment = mindMoment(entry);
  if (moment.kind === "Intensity") {
    const value = moment.after ?? moment.before;
    return moment.title + (value == null ? "" : " · " + value + "/10");
  }
  if (moment.kind === "Recovery" && moment.change != null) {
    const change = moment.change;
    return moment.title + " · change " + (change > 0 ? "+" : "") + change;
  }
  return moment.title;
}

export function findPractice(row, tools, panic) {
  const title = (row.tool || row.intervention_name || "").trim();
  if (mindMoment(row).panic || (title === panic.title && !row.intervention_slug && row.intervention_version == null)) return panic;
  if (!title && !row.intervention_slug) return null;
  const matches = tools.filter(tool => {
    if (row.intervention_version != null && String(tool.version) !== String(row.intervention_version)) return false;
    if (row.intervention_slug) return tool.slug === row.intervention_slug;
    return tool.title === title;
  });
  return matches.length === 1 ? matches[0] : null;
}
