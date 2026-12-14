"use client";

import { useMemo, useState } from "react";
import LivePartnerSuccess from "./LivePartnerSuccess";
import {
  addSyntheticLearningRequest,
  addSyntheticPaidWebinarInterest,
  addSyntheticRelationshipAction,
  addSyntheticSupportRequest,
  addSyntheticTopicExploration,
  buildPartnerSuccessOverview,
  completeSyntheticRelationshipAction,
  createSyntheticPartnerRecords,
  describeHubRecency,
  PARTNER_SUCCESS_ACTION_STATUSES,
  PARTNER_SUCCESS_FIXTURE_NOTICE,
  resolveSyntheticSupportRequest,
} from "../lib/partnerSuccessIntelligence";
import "./partner-success-intelligence.css";

function dateLabel(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Date needs review";
}

function Metric({ label, value, detail }) {
  return <article className="psi-metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function LearningSignal({ label, count, suppressed, description }) {
  return (
    <div className="psi-learning-signal">
      <div><strong>{label}</strong><p>{description}</p></div>
      <span className={suppressed ? "psi-suppressed" : "psi-learning-count"}>{suppressed ? "Suppressed (<5)" : count ?? "Not expressed"}</span>
    </div>
  );
}

export default function PartnerSuccessIntelligence({ introducers = [] }) {
  const [view, setView] = useState("synthetic");
  const [partners, setPartners] = useState(() => createSyntheticPartnerRecords());
  const [selectedId, setSelectedId] = useState("partner-01");
  const [actionStatus, setActionStatus] = useState("follow_up");
  const [actionOwner, setActionOwner] = useState("David");
  const [actionDueDate, setActionDueDate] = useState(() => {
    const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
  });
  const [actionSummary, setActionSummary] = useState("");

  const overview = useMemo(() => buildPartnerSuccessOverview(partners), [partners]);
  const selected = overview.partners.find((partner) => partner.id === selectedId) || overview.partners[0];
  const recency = selected ? describeHubRecency(selected) : null;

  function updateWith(fn) {
    setPartners((current) => fn(current));
  }

  function addAction(event) {
    event.preventDefault();
    if (!selected || !actionSummary.trim()) return;
    const dueAt = actionDueDate ? new Date(actionDueDate + "T12:00:00").toISOString() : null;
    updateWith((current) => addSyntheticRelationshipAction(current, selected.id, {
      status: actionStatus, summary: actionSummary, owner: actionOwner, dueAt,
    }));
    setActionSummary("");
  }

  return (
    <section className="psi-shell" aria-labelledby="psi-title">
      <div className="psi-view-switch" role="group" aria-label="Partner Success view">
        <button type="button" aria-pressed={view === "synthetic"} className={view === "synthetic" ? "is-selected" : ""} onClick={() => setView("synthetic")}>Synthetic scenario lab</button>
        <button type="button" aria-pressed={view === "live"} className={view === "live" ? "is-selected" : ""} onClick={() => setView("live")}>Live Partner Success</button>
      </div>
      {view === "live" ? <LivePartnerSuccess introducers={introducers} /> : <>
      <header className="psi-header">
        <div>
          <p className="psi-kicker">ROOT HEALTH · PARTNER SUCCESS</p>
          <h2 id="psi-title">Partner Success Intelligence</h2>
          <p>Relationship prompts for human review. Recommendations explain their evidence and limits.</p>
        </div>
        <span className="psi-badge">Synthetic scenario lab</span>
      </header>

      <div className="psi-notice" role="note">
        <strong>Fictional records only</strong>
        <span>{PARTNER_SUCCESS_FIXTURE_NOTICE} All edits below stay in this browser session and reset on refresh. No email, message, or external request is sent.</span>
      </div>

      <div className="psi-metrics">
        <Metric label="Current introducers" value={overview.totalCurrentIntroducers} detail="synthetic active records" />
        <Metric label="Recent Hub activity" value={overview.recentlyEngaged} detail="last 14 days in fixtures" />
        <Metric label="Explicit support requests" value={overview.openSupportRequests} detail="open synthetic requests" />
        <Metric label="Outstanding follow-ups" value={overview.outstandingFollowUps} detail="synthetic relationship actions" />
        <Metric label="Referrals awaiting progression" value={overview.referralsAwaitingProgression} detail="existing pipeline example" />
      </div>

      <section className="psi-learning" aria-labelledby="psi-learning-title">
        <div className="psi-section-heading">
          <div><p className="psi-kicker">VOLUNTARY PROFESSIONAL LEARNING</p><h3 id="psi-learning-title">Exploration is not purchase intent</h3></div>
          <span className="psi-minimum">Network groups under 5 are suppressed</span>
        </div>
        <div className="psi-learning-grid">
          {overview.learning.topics.map((item) => (
            <LearningSignal key={item.topicId} label={item.label}
              count={item.exploredBy === null ? null : item.exploredBy + " explored"}
              suppressed={item.exploredSuppressed}
              description={item.requestedSuppressed ? "Exploration is shown separately; explicit guidance requests are suppressed for a small group." : (item.requestedBy ?? 0) + " explicitly requested guidance. Topic opens never count as paid interest."} />
          ))}
          {overview.learning.formats.map((item) => (
            <LearningSignal key={item.format} label={item.label + " format"}
              count={item.explicitlyInterested === null ? null : item.explicitlyInterested + " explicit interests"}
              suppressed={item.suppressed}
              description="Counted only after a consultant deliberately expressed interest in this format; not inferred from visits." />
          ))}
          {!overview.learning.formats.length && <p className="psi-muted">No explicit format interest is present in this synthetic fixture.</p>}
        </div>
        <p className="psi-learning-footnote">
          {overview.learning.paidWebinarCount === null
            ? "Paid-webinar interest is suppressed until at least five distinct synthetic consultants explicitly express it."
            : overview.learning.paidWebinarCount + " distinct synthetic consultant(s) explicitly expressed paid-webinar interest. This is illustrative fixture data, not real demand."}
        </p>
      </section>

      <div className="psi-workspace">
        <section className="psi-recommendations" aria-labelledby="psi-recommendations-title">
          <div className="psi-section-heading"><div><p className="psi-kicker">HUMAN REVIEW</p><h3 id="psi-recommendations-title">Recommended relationship actions</h3></div><span className="psi-count">{overview.recommendations.length} synthetic prompts</span></div>
          {overview.recommendations.length ? (
            <div className="psi-recommendation-list">
              {overview.recommendations.map((item) => (
                <button className="psi-recommendation" key={item.id} type="button" onClick={() => setSelectedId(item.partnerId)}>
                  <span className="psi-rec-type">{item.kind.replaceAll("_", " ")}</span>
                  <strong>{item.title}</strong>
                  <span className="psi-rec-partner">{item.partnerName}</span>
                  <span>{item.suggestedAction}</span>
                  <small><b>Triggered by:</b> {item.trigger} <b>What remains unknown:</b> {item.whatRemainsUnknown}</small>
                </button>
              ))}
            </div>
          ) : <p className="psi-empty">No current synthetic prompts. A lack of activity alone does not create a support recommendation.</p>}
          <p className="psi-muted">Prompts do not contact partners. David decides whether and how to follow up.</p>
        </section>

        <section className="psi-partners" aria-labelledby="psi-partners-title">
          <div className="psi-section-heading"><div><p className="psi-kicker">PRIVATE RELATIONSHIP VIEW</p><h3 id="psi-partners-title">Fictional partner records</h3></div></div>
          <div className="psi-partner-list">
            {overview.partners.map((partner) => (
              <button key={partner.id} type="button" className={"psi-partner-choice" + (partner.id === selected?.id ? " is-selected" : "")} onClick={() => setSelectedId(partner.id)}>
                <span><strong>{partner.name}</strong><small>{partner.firm}</small></span>
                <span className="psi-status">Active · fictional</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {selected && (
        <section className="psi-profile" aria-labelledby="psi-profile-title">
          <header className="psi-profile-heading">
            <div><p className="psi-kicker">FICTIONAL RELATIONSHIP RECORD</p><h3 id="psi-profile-title">{selected.name}</h3><p>{selected.firm} · Active in fixture · verified synthetic onboarding mapping and active fictional grant</p></div>
            <span className="psi-badge">Not a live partner record</span>
          </header>

          <div className="psi-profile-grid">
            <article className="psi-card">
              <h4>Referral and campaign summary</h4>
              <p><strong>Referral identifier:</strong> {selected.referralCode}</p>
              <p><strong>Campaigns:</strong> {selected.campaigns.map((campaign) => campaign.name + " (" + campaign.status + ")").join("; ") || "None in fixture"}</p>
              <ul>{selected.referrals.length ? selected.referrals.map((referral) => <li key={referral.id}>{referral.status.replaceAll("_", " ")} · {referral.campaignName} · last updated {dateLabel(referral.lastUpdatedAt)}</li>) : <li>No referral activity in this synthetic record.</li>}</ul>
            </article>

            <article className="psi-card">
              <h4>Hub activity summary</h4>
              <p>{recency.message}</p>
              <p className="psi-muted">Activity is a disclosed synthetic session summary. No page-by-page tracking is shown.</p>
            </article>

            <article className="psi-card">
              <h4>Topics explored</h4>
              {selected.learning.topicsExplored.length
                ? <ul>{selected.learning.topicsExplored.map((topic, index) => <li key={topic.topicId + "-" + index}>{topic.label} · {dateLabel(topic.exploredAt)} · explored only</li>)}</ul>
                : <p>No topic explorations recorded.</p>}
              <h4>Explicit learning requests</h4>
              {selected.learning.guidanceRequests.length
                ? <ul>{selected.learning.guidanceRequests.map((request) => <li key={request.id}>{request.topic} · {request.status} · requested {dateLabel(request.requestedAt)}</li>)}</ul>
                : <p>No guidance request in this fixture.</p>}
              <p><strong>Paid webinar:</strong> {selected.learning.formatInterests.some((item) => item.format === "paid_webinar" && item.explicit) ? "explicit interest expressed" : "no explicit interest recorded"}.</p>
            </article>

            <article className="psi-card">
              <h4>Support requests</h4>
              {selected.supportRequests.length
                ? <ul>{selected.supportRequests.map((request) => (
                    <li key={request.id}>
                      <span>{request.category} · {request.status} · {dateLabel(request.requestedAt)}</span>
                      {request.status === "open" && <button type="button" className="psi-small-button" onClick={() => updateWith((current) => resolveSyntheticSupportRequest(current, selected.id, request.id))}>Mark resolved (synthetic)</button>}
                    </li>
                  ))}</ul>
                : <p>No support request in this fixture.</p>}
              <button type="button" className="psi-small-button" onClick={() => updateWith((current) => addSyntheticSupportRequest(current, selected.id, "Guidance interpreting an aggregate signal"))}>Add synthetic support request</button>
            </article>
          </div>

          <div className="psi-profile-grid psi-profile-lower">
            <article className="psi-card">
              <h4>Previous support activity and follow-ups</h4>
              {selected.actions.length ? (
                <ul>{selected.actions.map((action) => (
                  <li className="psi-action-row" key={action.id}>
                    <span><strong>{PARTNER_SUCCESS_ACTION_STATUSES.find((item) => item.value === action.status)?.label || action.status}</strong> · {action.summary} · owner {action.owner} · due {dateLabel(action.dueAt)}</span>
                    {!["support_completed", "no_action_required"].includes(action.status) && <button type="button" className="psi-small-button" onClick={() => updateWith((current) => completeSyntheticRelationshipAction(current, selected.id, action.id))}>Mark completed</button>}
                  </li>
                ))}</ul>
              ) : <p>No support action has been recorded in this fixture.</p>}
              {selected.relationshipHistory.length > 0 && <details className="psi-history"><summary>Recent synthetic relationship history</summary><ul>{selected.relationshipHistory.map((entry) => <li key={entry.id}>{dateLabel(entry.occurredAt)} · {entry.summary} · {entry.owner}</li>)}</ul></details>}
            </article>

            <article className="psi-card">
              <h4>Record a synthetic relationship action</h4>
              <form className="psi-action-form" onSubmit={addAction}>
                <label>Action
                  <select value={actionStatus} onChange={(event) => setActionStatus(event.target.value)}>
                    {PARTNER_SUCCESS_ACTION_STATUSES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label>Owner
                  <input value={actionOwner} onChange={(event) => setActionOwner(event.target.value)} maxLength={60} />
                </label>
                <label>Follow-up date
                  <input type="date" value={actionDueDate} onChange={(event) => setActionDueDate(event.target.value)} />
                </label>
                <label>Short note
                  <input value={actionSummary} onChange={(event) => setActionSummary(event.target.value)} maxLength={160} placeholder="Fictional action summary" />
                </label>
                <button className="psi-primary-button" type="submit">Save synthetic action</button>
              </form>
              <div className="psi-demo-actions">
                <button type="button" className="psi-small-button" onClick={() => updateWith((current) => addSyntheticTopicExploration(current, selected.id, "Conflict-informed conversations"))}>Record topic explored</button>
                <button type="button" className="psi-small-button" onClick={() => updateWith((current) => addSyntheticLearningRequest(current, selected.id, "Conflict-informed conversations"))}>Record explicit guidance request</button>
                <button type="button" className="psi-small-button" onClick={() => updateWith((current) => addSyntheticPaidWebinarInterest(current, selected.id, "Conflict-informed conversations"))}>Record explicit paid-webinar interest</button>
              </div>
            </article>
          </div>
        </section>
      )}
      </>}
    </section>
  );
}
