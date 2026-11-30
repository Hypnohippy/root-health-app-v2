import { buildExecutiveBusinessMovement } from "./rootExecutiveBusinessMovement.js";

const plain = (value) => typeof value === "string" ? value.trim().slice(0, 180) : "";
const unique = (values) => [...new Set((Array.isArray(values) ? values : []).map(plain).filter(Boolean))].slice(0, 10);

export function buildLaunchOrganisationContext(snapshot = {}) {
  const learning = snapshot?.organisationLearning || {};
  const priorities = unique(learning.watchItems || (snapshot?.priorityFocus || []).map((p) => p?.label));
  const evidence = Array.isArray(snapshot?.priorityFocus) ? snapshot.priorityFocus : (learning.priorityFocus || []);
  const focusLines = priorities.map((name) => {
    const item = evidence.find((p) => p?.label === name);
    const status = item?.availability === "measured" ? "anonymous workforce evidence available"
      : item?.availability === "recorded_context" ? "employer-reported figure available"
      : item?.availability === "needs_business_measure" ? "business measure still needed"
      : "more evidence needed";
    return `${name} — ${status}`;
  });
  const business = buildExecutiveBusinessMovement(learning.measures || []);
  const movements = business.filter((row) => row.current !== "—").map((row) => {
    if (row.previous === "—") return `${row.label}: ${row.current} recorded; no prior comparable figure.`;
    if (row.direction === "stable") return `${row.label}: ${row.current}, unchanged from the prior recorded figure.`;
    return `${row.label}: ${row.previous} → ${row.current} (${row.status.toLowerCase()} by ${row.movement.replace(/^[+−]/, "")}).`;
  });
  const events = unique(learning.businessEvents);
  const initiatives = unique(learning.initiatives);
  return { priorities, focusLines, movements, events, initiatives };
}

export function buildLaunchManagerContext(snapshot = {}) {
  const context = buildLaunchOrganisationContext(snapshot);
  const priorityText = context.focusLines.length ? context.focusLines.map((line) => `• ${line}`).join("\n") : "No additional employer observation priorities have been recorded.";
  const businessText = context.movements.length ? context.movements.map((line) => `• ${line}`).join("\n") : "No comparable employer-reported business figures are available yet.";
  const eventsText = context.events.length ? context.events.join(", ") : "No new business events selected in the latest review.";
  const initiativeText = context.initiatives.length ? context.initiatives.join(", ") : "No additional employer initiatives selected in the latest review.";
  return {
    priorityText, businessText, eventsText, initiativeText,
    caution: "These figures and events were reported by the employer. They provide business context only; Root has not established that an initiative or wellbeing change caused a business outcome. Managers should not infer anything about individual employees.",
  };
}
