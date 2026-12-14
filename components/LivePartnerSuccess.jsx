"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { buildPartnerSuccessRecommendations, describeHubRecency } from "../lib/partnerSuccessIntelligence";

const terminal = new Set(["support_completed", "no_action_required", "partner_request_resolved"]);
const topicLabels = {
  "professional-topic-01": "Demonstrating organisational wellbeing value",
  "professional-topic-02": "Supporting adoption across different work patterns",
  "professional-topic-03": "Facilitating workplace learning",
  "professional-topic-04": "Interpreting aggregate workforce information",
};
const actionChoices = [
  ["follow_up", "Follow up"], ["guidance_provided", "Guidance provided"],
  ["supportive_conversation", "Supportive conversation recorded"],
  ["training_discussion", "Training discussion"], ["conversation_arranged", "Conversation arranged"],
  ["support_completed", "Support completed"], ["no_action_required", "No action required"],
];

function dateLabel(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Date unavailable";
}

async function adminFetch(path, method = "GET", payload = null) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("Sign in again with your Root administrator account.");
  const response = await fetch(path, {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + token, ...(payload ? { "Content-Type": "application/json" } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || "Live Partner Success is unavailable.");
  return result;
}

function deriveLivePartner(summary, events) {
  const activity = summary.activity || {};
  const resolved = new Set(events.filter((item) => item.event_type === "partner_request_resolved").map((item) => item.source_demo_activity_id));
  const supportRequests = (activity.supportRequests || []).map((item) => ({
    id: item.id, category: item.category, requestedAt: item.occurredAt, explicit: true,
    status: resolved.has(item.id) ? "resolved" : "open",
  }));
  const latestActions = new Map();
  for (const item of events) if (item.action_id && !latestActions.has(item.action_id)) latestActions.set(item.action_id, item);
  const actions = [...latestActions.values()].filter((item) => item.event_type !== "partner_request_resolved").map((item) => ({
    id: item.action_id, status: item.event_type, summary: item.summary, owner: item.owner, dueAt: item.due_at,
  }));
  const referrals = (summary.referrals?.applications || []).map((item, index) => ({
    id: "application-" + (index + 1),
    status: item.status === "pending" ? "awaiting_progression" : item.status,
    lastUpdatedAt: item.createdAt,
  }));
  return {
    id: summary.partner.id, name: summary.partner.name, status: summary.partner.status,
    lastHubSessionAt: activity.lastHubSessionAt, supportRequests, actions, referrals,
    learning: {
      topicsExplored: (activity.topicsExplored || []).map((item) => ({ topicId: item.topicId, label: topicLabels[item.topicId] || "Professional subject", exploredAt: item.occurredAt })),
      guidanceRequests: (activity.guidanceRequests || []).map((item) => ({ id: item.id, topicId: item.topicId, topic: topicLabels[item.topicId] || "Professional subject", requestedAt: item.occurredAt, explicit: true, status: resolved.has(item.id) ? "resolved" : "open" })),
      formatInterests: [
        ...(activity.learningInterests || []).map((item) => ({ format: item.formatId, topicId: item.topicId, expressedAt: item.occurredAt, explicit: true })),
        ...(activity.paidWebinarInterests || []).map((item) => ({ format: "paid_webinar", topicId: item.topicId, expressedAt: item.occurredAt, explicit: true })),
      ],
    },
  };
}

function Metric({ label, value, detail }) {
  return <article className="psi-metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

export default function LivePartnerSuccess({ introducers = [] }) {
  const available = introducers.filter((item) => item?.id && item?.name).map(({ id, name, status }) => ({ id, name, status }));
  const [selectedId, setSelectedId] = useState(available[0]?.id || "");
  const [summary, setSummary] = useState(null);
  const [events, setEvents] = useState([]);
  const [learning, setLearning] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [eventType, setEventType] = useState("follow_up");
  const [owner, setOwner] = useState("David");
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    setBusy(true); setError(""); setMessage(""); setSummary(null); setEvents([]);
    Promise.all([
      adminFetch("/api/admin/introducers/partner-success?introducerId=" + encodeURIComponent(selectedId)),
      adminFetch("/api/admin/introducers/partner-success/actions?introducerId=" + encodeURIComponent(selectedId)),
    ]).then(([live, actions]) => {
      if (!active) return;
      if (live.synthetic !== false || live.source !== "live_authorised_partner" || actions.synthetic !== false) throw new Error("The live source could not be distinguished from synthetic data.");
      setSummary(live); setEvents(actions.events || []);
    }).catch((reason) => { if (active) setError(reason.message || "Live Partner Success is unavailable."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [selectedId, reload]);

  const partner = useMemo(() => summary ? deriveLivePartner(summary, events) : null, [summary, events]);
  const recency = partner ? describeHubRecency(partner) : null;
  const recommendations = partner ? buildPartnerSuccessRecommendations(partner) : [];
  const dueFollowUps = partner?.actions.filter((item) => item.status === "follow_up" && item.dueAt && Date.parse(item.dueAt) < Date.now()).length || 0;
  const openRequests = partner?.supportRequests.filter((item) => item.status === "open").length || 0;
  const latestById = new Map();
  for (const item of events) if (item.action_id && !latestById.has(item.action_id)) latestById.set(item.action_id, item);

  async function submit(event) {
    event.preventDefault();
    if (!partner || !note.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await adminFetch("/api/admin/introducers/partner-success/actions", "POST", {
        introducerId: partner.id, eventType, summary: note.trim(), owner,
        dueAt: eventType === "follow_up" ? new Date(dueAt + "T12:00:00.000Z").toISOString() : null,
      });
      setNote(""); setMessage("Action recorded in the private relationship history."); setReload((value) => value + 1);
    } catch (reason) { setError(reason.message || "The action could not be saved."); }
    finally { setBusy(false); }
  }

  async function resolveRequest(activityId) {
    setBusy(true); setError(""); setMessage("");
    try {
      await adminFetch("/api/admin/introducers/partner-success/actions", "POST", {
        introducerId: partner.id, eventType: "partner_request_resolved", sourceActivityId: activityId,
        summary: "Support request reviewed and resolved by an authorised Root administrator.", owner, dueAt: null,
      });
      setMessage("Support request resolution recorded."); setReload((value) => value + 1);
    } catch (reason) { setError(reason.message || "The request could not be resolved."); }
    finally { setBusy(false); }
  }

  async function completeAction(action) {
    setBusy(true); setError(""); setMessage("");
    try {
      await adminFetch("/api/admin/introducers/partner-success/actions", "POST", {
        introducerId: partner.id, actionId: action.action_id, eventType: "support_completed",
        summary: action.summary + " (completed)", owner: action.owner, dueAt: null,
      });
      setMessage("Action completion recorded."); setReload((value) => value + 1);
    } catch (reason) { setError(reason.message || "The action could not be completed."); }
    finally { setBusy(false); }
  }

  async function loadLearning() {
    setBusy(true); setError("");
    try {
      const result = await adminFetch("/api/admin/introducers/partner-success?view=learning");
      if (result.synthetic !== false || result.source !== "live_explicit_interest") throw new Error("The live learning source could not be verified.");
      setLearning(result);
    } catch (reason) { setError(reason.message || "Learning interests are unavailable."); }
    finally { setBusy(false); }
  }

  return (
    <div className="psi-live" aria-labelledby="psi-live-title">
      <div className="psi-notice" role="note"><strong>Live authorised partner information</strong><span>Visible only to Root administrators. This reads the selected introducer's verified Demo activity and existing V2 referral summaries. No employer names, employee information, exercise answers, or messages are included.</span></div>
      <div className="psi-live-toolbar">
        <label htmlFor="psi-live-introducer">Partner record</label>
        <select id="psi-live-introducer" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          {available.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.status || "status not recorded"}</option>)}
        </select>
        <button type="button" className="psi-small-button" disabled={busy || !selectedId} onClick={() => setReload((value) => value + 1)}>Refresh</button>
        <button type="button" className="psi-small-button" disabled={busy} onClick={loadLearning}>Load network learning summary</button>
      </div>
      <h3 id="psi-live-title">Live Partner Success</h3>
      {busy && <p role="status">Loading verified partner information…</p>}
      {error && <p className="psi-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {learning && <section className="psi-card" aria-label="Aggregated professional learning interests">
        <h4>Voluntary learning interests · last {learning.windowDays} days</h4>
        <p>Only explicit requests are counted as interest. Topic exploration is separate. Groups smaller than {learning.minimumDistinctConsultants} distinct consultants are suppressed.</p>
        {learning.signals?.length ? <ul>{learning.signals.map((item) => <li key={item.signal + "-" + item.topicId + "-" + item.formatId}>{item.topicId || "Topic not specified"} · {item.signal.replaceAll("_", " ")} · {item.formatId || "no format"} · {item.distinctConsultants} distinct consultants</li>)}</ul> : <p>No aggregate group currently meets the privacy threshold; smaller groups are not displayed.</p>}
      </section>}
      {partner && <>
        <div className="psi-metrics">
          <Metric label="Current status" value={partner.status || "Not recorded"} detail="V2 introducer record" />
          <Metric label="Last Hub session" value={dateLabel(partner.lastHubSessionAt)} detail={recency.message} />
          <Metric label="Open support requests" value={openRequests} detail="explicit requests only" />
          <Metric label="Overdue follow-ups" value={dueFollowUps} detail="based on recorded due dates" />
          <Metric label="Attributed referrals" value={summary.referrals?.personalReferralAttributions ?? "Unavailable"} detail="existing V2 attribution ledger" />
        </div>
        <div className="psi-live-grid">
          <section className="psi-card"><h4>Recommended relationship actions</h4>
            {recommendations.length ? <ul className="psi-live-recommendations">{recommendations.map((item) => <li key={item.id}><strong>{item.title}</strong><p>{item.suggestedAction}</p><small>Evidence: {item.trigger} · recorded {dateLabel(item.triggeredAt)} · Unknown: {item.whatRemainsUnknown}</small></li>)}</ul> : <p>No action is recommended from the available records. No recent Hub activity is reported neutrally and is not treated as a problem.</p>}
          </section>
          <section className="psi-card"><h4>Hub activity and requests</h4>
            <p><strong>Topics explored:</strong> {partner.learning.topicsExplored.length ? partner.learning.topicsExplored.map((item) => item.topicId + " (" + dateLabel(item.exploredAt) + ")").join(", ") : "None recorded"}</p>
            <p><strong>Guidance requested:</strong> {partner.learning.guidanceRequests.length ? partner.learning.guidanceRequests.map((item) => item.topic + " · " + item.status + " (" + dateLabel(item.requestedAt) + ")").join(", ") : "None recorded"}</p>
            <ul>{partner.learning.guidanceRequests.filter((item) => item.status === "open").map((item) => <li key={item.id}>Guidance request: {item.topic} · {dateLabel(item.requestedAt)} <button type="button" className="psi-small-button" disabled={busy} onClick={() => resolveRequest(item.id)}>Record guidance provided or resolved</button></li>)}</ul>
            <ul>{partner.supportRequests.length ? partner.supportRequests.map((item) => <li key={item.id}><strong>{item.category}</strong> · {item.status} · {dateLabel(item.requestedAt)}{item.status === "open" && <><p>{item.requestText}</p><button type="button" className="psi-small-button" disabled={busy} onClick={() => resolveRequest(item.id)}>Record request resolved</button></>}</li>) : <li>No explicit support requests recorded.</li>}</ul>
            <p><strong>Paid webinar:</strong> {partner.learning.formatInterests.some((item) => item.format === "paid_webinar") ? "explicit interest recorded" : "no explicit paid-webinar interest recorded"}. Exploration is not purchase intent.</p>
          </section>
          <section className="psi-card"><h4>Existing referral and campaign progress</h4>
            <p>Application status counts: {Object.entries(summary.referrals?.applicationsByStatus || {}).map(([key, value]) => key + ": " + value).join(" · ") || "none recorded"}</p>
            <p>Payment status counts: {Object.entries(summary.referrals?.applicationsByPaymentStatus || {}).map(([key, value]) => key + ": " + value).join(" · ") || "none recorded"}</p>
            <p>Commission status counts: {Object.entries(summary.referrals?.commissionsByStatus || {}).map(([key, value]) => key + ": " + value).join(" · ") || "none recorded"}</p>
            <p>Personal referral attribution records: {summary.referrals?.personalReferralAttributions ?? 0}</p>
            <p>Campaign status counts: {Object.entries(summary.campaignsByStatus || {}).map(([key, value]) => key + ": " + value).join(" · ") || "none recorded"}</p>
            <ul>{summary.campaigns?.length ? summary.campaigns.map((item, index) => <li key={index}>{item.status} · created {dateLabel(item.createdAt)}</li>) : <li>No campaigns recorded.</li>}</ul>
            <small>{summary.limitations?.join(" ")}</small>
          </section>
          <section className="psi-card"><h4>Private relationship history</h4>
            {events.length ? <ul>{events.map((item) => <li key={item.id}><strong>{item.event_type.replaceAll("_", " ")}</strong> · {item.summary} · owner {item.owner} · due {dateLabel(item.due_at)} · recorded {dateLabel(item.created_at)}{latestById.get(item.action_id) === item && !terminal.has(item.event_type) && <button type="button" className="psi-small-button" disabled={busy} onClick={() => completeAction(item)}>Mark completed</button>}</li>)}</ul> : <p>No relationship actions have been recorded.</p>}
          </section>
        </div>
        <section className="psi-card psi-live-action-card"><h4>Record a private support action</h4>
          <p>Notes are visible to Root administrators. Do not include employer or employee names, health information, or other sensitive personal details. No message is sent.</p>
          <form className="psi-action-form" onSubmit={submit}>
            <label>Action<select value={eventType} onChange={(event) => setEventType(event.target.value)}>{actionChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Owner<input value={owner} onChange={(event) => setOwner(event.target.value)} maxLength={80} required /></label>
            {eventType === "follow_up" && <label>Follow-up date<input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} required /></label>}
            <label>Brief note<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} required placeholder="Do not enter employer or employee details" /></label>
            <button className="psi-primary-button" type="submit" disabled={busy || !note.trim()}>Save action</button>
          </form>
        </section>
      </>}
      {!busy && !error && !available.length && <p>No introducer records are available to this authorised admin session.</p>}
      <p className="psi-muted">Activity window: {summary?.activity?.windowDays || "—"} days. Actions append history; they do not modify agreements, onboarding, referrals, commissions, or send messages.</p>
    </div>
  );
}
