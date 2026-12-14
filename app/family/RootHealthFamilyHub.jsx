"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import RootEnso from "../../components/RootEnso";
import { supabase } from "../../lib/supabase";
import {
  FAMILY_NAV_ITEMS,
  PRACTICE_GUIDES,
  PROFESSIONAL_LEARNING_TOPICS,
} from "./content";
import { buildFamilyHubFixtureSet, buildFamilyHubIntelligence, FAMILY_HUB_FIXTURE_SCENARIOS } from "../../lib/familyHubIntelligence";
import { buildProfessionalLearningBrief, FICTIONAL_ENGAGEMENT_CASE } from "../../lib/familyHubLearning";
import "./family.css";

function Panel({ children, className = "" }) {
  return <section className={`family-panel ${className}`.trim()}>{children}</section>;
}

function AccessNotice({ error }) {
  return (
    <main className="family-gate">
      <section className="family-gate-card" role="status">
        <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
        <p className="family-eyebrow">Root Health Family</p>
        <h1>{error ? "Access could not be verified" : "Checking your private access"}</h1>
        <p>{error || "Please wait while Root confirms your invited professional account."}</p>
        {error && <Link className="family-button" href="/introducer">Return to Root Health</Link>}
      </section>
    </main>
  );
}

function HomeContent({ member, report, scenarioId, onScenarioChange, demoAggregate, aggregateError }) {
  const firstName = String(member.displayName || "").trim().split(/\s+/)[0];
  const greetingName = firstName && !firstName.includes("@") ? firstName : "there";

  return (
    <>
      <section className="family-hero family-hero-home family-panel">
        <div className="family-hero-copy">
          <p className="family-eyebrow">Your professional space</p>
          <h1 className="family-home-greeting">Welcome back, {greetingName}.</h1>
          <p>Discover opportunities to support your clients and grow your consultancy.</p>
          <div className="family-actions">
            <Link className="family-button" href="/family/opportunities">Explore opportunities</Link>
            <Link className="family-button family-button-secondary" href="/family/professional-learning">Professional learning</Link>
          </div>
        </div>
        <div className="family-status-card">
          <span className="family-status-dot" aria-hidden="true" />
          <span className="family-status-caption">Your verified status</span>
          <strong>{member.statusLabel}</strong>
          <span>Fictional demonstration access is active.</span>
        </div>
      </section>

      <section className="family-client-intelligence family-panel" aria-labelledby="family-client-intelligence-title">
        <div className="family-intelligence-heading">
          <div>
            <p className="family-eyebrow">Client intelligence · fictional scenario lab</p>
            <h2 id="family-client-intelligence-title">A clearer view of where to help next</h2>
            <p>Explore how defined aggregate signals can lead to proportionate professional support.</p>
          </div>
          <span className="family-illustrative-badge">Fictional only</span>
        </div>
        <p className="family-illustrative-notice">These scenario fixtures are separate from employer accounts. No live client relationship or employer engagement feed is connected.</p>
        <label className="family-scenario-picker">
          <span className="family-field-label">Change the fictional evidence</span>
          <select value={scenarioId} onChange={(event) => onScenarioChange(event.target.value)}>
            {FAMILY_HUB_FIXTURE_SCENARIOS.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.label}</option>)}
          </select>
          <small>{FAMILY_HUB_FIXTURE_SCENARIOS.find((scenario) => scenario.id === scenarioId)?.description}</small>
        </label>
        <div className="family-intelligence-metrics">
          <div><span>Fictional clients in this scenario</span><strong>{report.summary.fictionalClientCount}</strong><small>fixture set</small></div>
          <div><span>Engaging well</span><strong>{report.summary.engagingWell}</strong><small>fixture set</small></div>
          <div><span>Potentially needs support</span><strong>{report.summary.potentiallyNeedsSupport}</strong><small>fixture set</small></div>
        </div>
        <div className="family-intelligence-next">
          <div>
            <span className="family-field-label">Most significant current opportunity</span>
            <h3>{report.summary.leadingOpportunity?.title || "No current evidence-backed opportunity"}</h3>
            <p>{report.summary.leadingOpportunity ? `${report.summary.leadingOpportunity.clientName}: ${report.summary.leadingOpportunity.observedSignal}` : `${report.summary.insufficientEvidence} fixture client(s) need fresher, comparable evidence before Root can suggest action.`}</p>
          </div>
          <div>
            <span className="family-field-label">Suggested next action</span>
            <p>{report.summary.suggestedNextAction}</p>
            <Link className="family-inline-link" href="/family/opportunities">Review the generated opportunities <span aria-hidden="true">→</span></Link>
          </div>
        </div>
        <p className="family-rule-summary">Rules: initial activation below 50% prompts an access review; repeat use must fall at least 15 percentage points across comparable 28-day windows; follow-through below 50% prompts implementation review. Actionable measures require at least 5 contributors and current evidence no older than 60 days. A verified organisational change may prompt a review for up to 90 days.</p>
        <p className="family-report-period">Scenario report calculated {new Date(report.reportingAsOf).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}. Rules use aggregate evidence only; they do not infer individual reasons or predict outcomes.</p>
      </section>
      <ExistingDemoAggregate aggregate={demoAggregate} error={aggregateError} />
    </>
  );
}

function ExistingDemoAggregate({ aggregate, error }) {
  return (
    <section className="family-panel family-demo-aggregate" aria-labelledby="family-existing-demo-data-title">
      <div className="family-intelligence-heading">
        <div>
          <p className="family-eyebrow">Existing Root demo · separate data source</p>
          <h2 id="family-existing-demo-data-title">What the current fictional workplace data actually contains</h2>
        </div>
        <span className="family-illustrative-badge">Read only</span>
      </div>
      {aggregate ? (
        <>
          <p><strong>{aggregate.organisationLabel}</strong> has a fictional roster of {aggregate.organisationSize ?? "an unavailable number of"} records. This stored source contains baseline and follow-up wellbeing assessments; it does not contain platform activation or repeat platform-use measures.</p>
          {aggregate.assessmentPeriods.length ? <ul className="family-period-list">{aggregate.assessmentPeriods.map((period) => <li key={period.label}><strong>{period.label}</strong><span>{period.participants} contributors · aggregate wellbeing measures{period.stress === null ? "" : ` · stress ${period.stress.toFixed(1)}/10`}{period.sleep === null ? "" : ` · sleep difficulty ${period.sleep.toFixed(1)}/10`}</span></li>)}</ul> : <p>{aggregate.baselineSuppressed ? "Baseline data is withheld until the five-contributor privacy floor is met." : "No qualifying aggregate periods are currently available."}</p>}
          <p className="family-evidence-limit">{aggregate.privacyNote} {aggregate.periodComparability} These stored wellbeing assessments are displayed as a source check and are not re-labelled as platform engagement.</p>
        </>
      ) : (
        <p role="status">{error || "Checking the existing fictional aggregate source…"} Scenario fixtures remain available separately; source records are not changed.</p>
      )}
    </section>
  );
}

function ExploreRootContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Explore Root</p>
        <h1>See how Root supports a workplace.</h1>
        <p>Use the existing fictional Root Health demonstration to explore workplace insights and intervention planning. The example organisation and workforce information are fictional.</p>
      </header>
      <div className="family-grid family-grid-two">
        <Panel className="family-feature-panel">
          <span className="family-card-icon" aria-hidden="true">✦</span>
          <p className="family-eyebrow">Fictional intervention showcase</p>
          <h2>Explore intervention examples</h2>
          <p>See how a fictional workplace concern can lead to a targeted learning proposal.</p>
          <Link className="family-button" href="/demo/interventions">Open the fictional showcase</Link>
        </Panel>
        <Panel className="family-feature-panel">
          <span className="family-card-icon" aria-hidden="true">◎</span>
          <p className="family-eyebrow">Existing Root demonstration</p>
          <h2>Continue into the fictional workplace</h2>
          <p>Open the current demonstration experience and its clearly labelled fictional employer information.</p>
          <Link className="family-button" href="/choose-experience">Open Root demonstration</Link>
        </Panel>
      </div>
      <p className="family-footnote">The Hub does not change the existing demonstration, submit a live referral, send an employer request, or connect to real employer data.</p>
    </>
  );
}

function LearningResourcesContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Learning & Resources</p>
        <h1>Practical guidance for thoughtful consultancy.</h1>
        <p>Use these reusable prompts to help employers plan engagement, access, implementation, and review. Adapt them to the client’s context and permission.</p>
      </header>
      <div className="family-guide-list">
        {PRACTICE_GUIDES.map((guide, index) => (
          <Panel className="family-guide" key={guide.title}>
            <div className="family-guide-index">0{index + 1}</div>
            <div>
              <h2>{guide.title}</h2>
              <p>{guide.purpose}</p>
              <ol>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            </div>
          </Panel>
        ))}
      </div>
      <div className="family-callout">
        <strong>Use evidence carefully</strong>
        <span>Keep delivery records separate from wellbeing outcomes. A change over time does not, on its own, show what caused the change.</span>
      </div>
    </>
  );
}

function OpportunitiesContent({ report }) {
  return (
    <>
      <header className="family-page-heading family-page-heading-opportunities">
        <p className="family-eyebrow">My Opportunities · fictional practice examples</p>
        <h1>Turn workplace signals into useful next steps.</h1>
        <p>These examples help you shape a client conversation and possible consultancy support. Each explains what is observed, what remains unknown, and how to review a proportionate action.</p>
      </header>
      <div className="family-callout family-callout-demo">
        <span className="family-demo-mark">FICTIONAL</span>
        <span>Cards below are calculated from the selected fictional fixture inputs; they are not employer records or evidence of demand for a paid service.</span>
      </div>
      {report.resolved.length > 0 && <div className="family-callout family-callout-resolved" aria-live="polite"><strong>Recommendation update</strong><span>{report.resolved.map((item) => item.summary).join(" ")}</span></div>}
      {report.clients.some((client) => client.limitations.length > 0) && <div className="family-callout family-callout-soft"><strong>Evidence limitations</strong><span>{report.clients.filter((client) => client.limitations.length > 0).map((client) => `${client.clientName}: ${client.limitations.join(" ")}`).join(" ")}</span></div>}
      <div className="family-opportunity-list">
        {report.opportunities.map((item, index) => (
          <article className="family-opportunity family-panel" key={item.id}>
            <div className="family-opportunity-top">
              <span className="family-opportunity-index">0{index + 1}</span>
              <span className="family-fiction-label">Priority {index + 1} · {item.evidenceLabel}</span>
            </div>
            <h2>{item.title}</h2>
            <p className="family-opportunity-client">{item.clientName}</p>
            <div className="family-consultancy family-opportunity-service">
              <div>
                <span className="family-field-label">Suggested professional service</span>
                <p>{item.service}</p>
              </div>
              <div className="family-opportunity-rationale">
                <span className="family-field-label">Why Root identified this opportunity</span>
                <p>{item.why} Reporting period: {item.reportingPeriod}{item.comparison ? ` (${item.comparison})` : ""}; at least {item.contributors} aggregate contributors.</p>
              </div>
            </div>
            <div className="family-opportunity-evidence">
              <div>
                <span className="family-field-label">Illustrative client signal</span>
                <p>{item.observedSignal}</p>
              </div>
              <div className="family-unknown">
                <span className="family-field-label">Evidence limits and what remains unknown</span>
                <p>{item.cannotConclude}</p>
              </div>
            </div>
            <details className="family-details">
              <summary>Explore suggested actions</summary>
              <div className="family-detail-grid">
                <div>
                  <h3>Questions to discuss with HR</h3>
                  <ul>{item.questions.map((question) => <li key={question}>{question}</li>)}</ul>
                </div>
                <div>
                  <h3>Practical steps</h3>
                  <ol>{item.actions.map((step) => <li key={step}>{step}</li>)}</ol>
                </div>
              </div>
              <div className="family-followup">
                <span className="family-field-label">Suggested follow-up</span>
                <p>{item.followUp}</p>
              </div>
              <div className="family-followup family-improvement-indicator">
                <span className="family-field-label">What might indicate improvement</span>
                <p>{item.improvement}</p>
              </div>
            </details>
          </article>
        ))}
      </div>
      {report.opportunities.length === 0 && report.resolved.length === 0 && <Panel><h2>No current opportunity from this evidence</h2><p>The selected fixture does not meet a configured rule for action. Root will not keep an old recommendation visible or invent one.</p></Panel>}
    </>
  );
}

function ReferralsContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">My Referrals</p>
        <h1>Keep your referral attribution clear.</h1>
        <p>Root’s existing referral links identify an introducer when an eligible employer applies. The Hub does not create, change, or expose a referral code unless an approved consultant-safe API is available.</p>
      </header>
      <Panel className="family-referral-status">
        <span className="family-card-icon" aria-hidden="true">↗</span>
        <div>
          <span className="family-field-label">Live referral records</span>
          <h2>Not connected in Phase 1</h2>
          <p>No referral counts, employer names, commission records, or attribution data are displayed here. Your existing Root-issued referral arrangements remain unchanged.</p>
        </div>
      </Panel>
      <div className="family-grid family-grid-two">
        <Panel>
          <h2>How attribution works</h2>
          <p>Use only the referral link or campaign information supplied through Root’s existing approved process. A referral identifier records attribution; it does not grant access to an employer’s information.</p>
        </Panel>
        <Panel>
          <h2>Need your current link?</h2>
          <p>Ask Root through your existing contact route. This Hub will not guess a code or generate an unverified referral record.</p>
        </Panel>
      </div>
    </>
  );
}

function AccountContent({ member }) {
  const expires = member.expiresAt ? new Date(member.expiresAt) : null;
  const expiresLabel = expires && Number.isFinite(expires.getTime())
    ? expires.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "Not available";
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">My Agreement & Account</p>
        <h1>Your verified account details.</h1>
        <p>This page displays only information confirmed for your signed-in account. Agreement administration and commercial records remain in Root’s existing restricted workflow.</p>
      </header>
      <Panel className="family-account-card">
        <div className="family-account-avatar" aria-hidden="true">{member.displayName?.slice(0, 1)?.toUpperCase() || "R"}</div>
        <div className="family-account-details">
          <span className="family-field-label">Root-confirmed display name</span>
          <h2>{member.displayName}</h2>
          <span className="family-field-label">Verified email</span>
          <p>{member.email}</p>
          <span className="family-field-label">Current Hub status</span>
          <p>{member.statusLabel}</p>
          <span className="family-field-label">Fictional demonstration grant expiry</span>
          <p>{expiresLabel}</p>
        </div>
      </Panel>
      <div className="family-grid family-grid-two">
        <Panel>
          <h2>Account security</h2>
          <p>Use the existing Root account controls to manage your password. The Hub does not create a second account.</p>
          <Link className="family-inline-link" href="/introducer/change-password">Open account password settings <span aria-hidden="true">→</span></Link>
        </Panel>
        <Panel>
          <h2>Agreement documents</h2>
          <p>Agreement creation, acceptance, and commercial administration stay with Root’s existing restricted workflow. This page does not edit or issue agreements.</p>
        </Panel>
      </div>
    </>
  );
}

async function recordFamilyHubActivity(activity) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) throw new Error("Your Hub session could not be verified.");
  const response = await fetch("/api/family/activity", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(activity),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Your activity could not be recorded.");
  return result;
}

function FamilyHubActivityCapture({ enabled }) {
  const [topicId, setTopicId] = useState("professional-topic-01");
  const [formatId, setFormatId] = useState("self_guided");
  const [category, setCategory] = useState("client_conversation");
  const [requestText, setRequestText] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus] = useState("");

  if (!enabled) return null;

  async function submit(eventType, fields = {}) {
    setStatus("Sending your choice to Root…");
    try {
      await recordFamilyHubActivity({ event_type: eventType, ...fields, confirmed: true });
      setStatus("Thank you. Your choice was recorded for Root partner support.");
      if (eventType === "support_requested") setRequestText("");
      setConfirmed(false);
    } catch (error) {
      setStatus(error?.message || "Your choice could not be recorded. Please try again.");
    }
  }

  return (
    <section className="family-panel family-partner-activity" aria-labelledby="family-partner-activity-title">
      <p className="family-eyebrow">Voluntary partner support</p>
      <h2 id="family-partner-activity-title">Tell Root what would help</h2>
      <p>Root records the professional topic you deliberately open, guidance or support you request, and learning formats you explicitly select. Root does not collect your five exercise answers, copied brief, clipboard contents, or employee information. Do not include employer, employee, health, or identifying details in a support request.</p>

      <div className="family-partner-activity-controls">
        <label>Professional subject
          <select value={topicId} onChange={(event) => setTopicId(event.target.value)}>
            {PROFESSIONAL_LEARNING_TOPICS.map((topic, index) => <option key={topic.title} value={`professional-topic-0${index + 1}`}>{topic.title}</option>)}
          </select>
        </label>
        <button className="family-button" type="button" onClick={() => submit("guidance_requested", { topic_id: topicId })}>Request guidance on this subject</button>
      </div>

      <div className="family-partner-activity-controls">
        <label>Learning format
          <select value={formatId} onChange={(event) => setFormatId(event.target.value)}>
            <option value="self_guided">Self-guided resource</option>
            <option value="group_session">Group guidance session</option>
            <option value="webinar">Webinar or live learning</option>
          </select>
        </label>
        <button className="family-button family-button-secondary" type="button" onClick={() => submit("learning_interest", { topic_id: topicId, format_id: formatId })}>Share this learning interest</button>
      </div>

      <form className="family-partner-activity-request" onSubmit={(event) => { event.preventDefault(); if (confirmed && requestText.trim()) submit("support_requested", { request_category: category, request_text: requestText.trim() }); }}>
        <label>Request Root support
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="client_conversation">Client conversation</option>
            <option value="workplace_wellbeing">Workplace wellbeing guidance</option>
            <option value="presenting">Presentation or facilitation</option>
            <option value="other">Other professional support</option>
          </select>
        </label>
        <label>Short request (up to 500 characters)
          <textarea value={requestText} onChange={(event) => setRequestText(event.target.value.slice(0, 500))} maxLength={500} rows={3} placeholder="Describe the professional help you would like from Root. Do not include employer or employee details." />
        </label>
        <label className="family-partner-activity-consent"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I want Root to receive this request so an authorised administrator can consider how to support me.</label>
        <button className="family-button" type="submit" disabled={!confirmed || !requestText.trim()}>Send support request to Root</button>
      </form>

      <div className="family-partner-activity-paid">
        <p><strong>Optional paid-webinar interest</strong><br />Selecting this is an explicit expression of interest; topic exploration and general learning interest are not counted as willingness to pay.</p>
        <button className="family-button family-button-secondary" type="button" onClick={() => submit("paid_webinar_interest", { topic_id: topicId, format_id: "paid_webinar" })}>I am interested in paid webinars</button>
      </div>
      {status && <p className="family-partner-activity-status" role="status">{status}</p>}
      <p className="family-evidence-limit">These choices are voluntary and used to consider appropriate partner support. No automated message is sent.</p>
    </section>
  );
}

function ProfessionalLearningContent({ activityCaptureEnabled = false }) {
  const [observation, setObservation] = useState(FICTIONAL_ENGAGEMENT_CASE.observation);
  const [possibleExplanations, setPossibleExplanations] = useState("Access, communication timing, competing work, or perceived usefulness could be explored with HR. None is established by the measure.");
  const [hrQuestions, setHrQuestions] = useState("Were the planned follow-ups delivered?\nDid work patterns or access change?\nWhat would make continued use useful?");
  const [service, setService] = useState("A structured engagement review with HR, followed by one agreed, proportionate access or communication action.");
  const [review, setReview] = useState("Confirm comparable 28-day definitions, agree an owner and review date, then compare aggregate activity after the action. Do not claim causation.");
  const [copyStatus, setCopyStatus] = useState("");
  const brief = buildProfessionalLearningBrief({ observation, possibleExplanations, hrQuestions, service, review });

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(brief);
      setCopyStatus("Brief copied. It has not been saved or sent to Root.");
    } catch {
      setCopyStatus("Copy is unavailable in this browser. Select and copy the editable brief below.");
    }
  }

  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Professional Learning</p>
        <h1>Develop the practice around your work.</h1>
        <p>Root plans to support professional questions, useful guidance, learning interests, and potential paid development for consultants.</p>
      </header>
      <div className="family-learning-grid">
        {PROFESSIONAL_LEARNING_TOPICS.map((topic, index) => (
          <Panel className="family-learning-card" key={topic.title}>
            <span className="family-topic-number">0{index + 1}</span>
            <h2>{topic.title}</h2>
            <p>{topic.copy}</p>
            {activityCaptureEnabled && <button className="family-button family-button-secondary" type="button" onClick={() => recordFamilyHubActivity({ event_type: "topic_explored", topic_id: `professional-topic-0${index + 1}`, confirmed: true }).catch(() => {})}>Explore this topic</button>}
          </Panel>
        ))}
      </div>
      <FamilyHubActivityCapture enabled={activityCaptureEnabled} />
      <section className="family-panel family-learning-exercise" aria-labelledby="family-learning-exercise-title">
        <p className="family-eyebrow">Interactive practice · no response collection</p>
        <h2 id="family-learning-exercise-title">Turning employee engagement evidence into a valuable HR conversation</h2>
        <p><strong>{FICTIONAL_ENGAGEMENT_CASE.employer}</strong>: {FICTIONAL_ENGAGEMENT_CASE.observation}</p>
        <p className="family-evidence-limit">{FICTIONAL_ENGAGEMENT_CASE.limitation}</p>
        <div className="family-learning-exercise-grid">
          <label><span className="family-field-label">1. What is observed?</span><textarea value={observation} onChange={(event) => setObservation(event.target.value)} rows={3} /></label>
          <label><span className="family-field-label">2. What are plausible explanations to ask about?</span><textarea value={possibleExplanations} onChange={(event) => setPossibleExplanations(event.target.value)} rows={3} /></label>
          <label><span className="family-field-label">3. Questions to ask HR</span><textarea value={hrQuestions} onChange={(event) => setHrQuestions(event.target.value)} rows={4} /></label>
          <label><span className="family-field-label">4. A proportionate service to discuss</span><textarea value={service} onChange={(event) => setService(event.target.value)} rows={3} /></label>
          <label className="family-learning-review"><span className="family-field-label">5. How will you review the action?</span><textarea value={review} onChange={(event) => setReview(event.target.value)} rows={3} /></label>
        </div>
        <div className="family-learning-brief-heading"><div><h3>Copy-ready conversation brief</h3><p>Edit the fields above before copying. This exercise stays in browser memory only; do not enter personal or real employee information.</p></div><button className="family-button" type="button" onClick={copyBrief}>Copy conversation brief</button></div>
        <textarea className="family-learning-brief-output" aria-label="Conversation brief preview" value={brief} rows={15} readOnly />
        {copyStatus && <p role="status" className="family-learning-copy-status">{copyStatus}</p>}
      </section>
      <section className="family-learning-promise">
        <span className="family-card-icon" aria-hidden="true">✧</span>
        <div>
          <h2>Help shape future professional development</h2>
          <p>Consultants may voluntarily ask professional questions, request guidance, and express training or paid-webinar interests. Root uses these choices for partner support and appropriately aggregated learning planning. The exercise answers and copied brief remain in browser memory and are never collected.</p>
        </div>
        <span className="family-coming-soon">Voluntary partner signals</span>
      </section>
    </>
  );
}

const SECTION_CONTENT = {
  home: HomeContent,
  "explore-root": ExploreRootContent,
  "learning-resources": LearningResourcesContent,
  opportunities: OpportunitiesContent,
  referrals: ReferralsContent,
  "agreement-account": AccountContent,
  "professional-learning": ProfessionalLearningContent,
};

export default function RootHealthFamilyHub({ section }) {
  const router = useRouter();
  const [access, setAccess] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [scenarioId, setScenarioId] = useState("healthy");
  const [demoAggregate, setDemoAggregate] = useState(null);
  const [aggregateError, setAggregateError] = useState("");
  const [activityCaptureError, setActivityCaptureError] = useState("");
  const fixtureClients = useMemo(() => buildFamilyHubFixtureSet(scenarioId), [scenarioId]);
  const report = useMemo(() => buildFamilyHubIntelligence(fixtureClients), [fixtureClients]);
  const ActiveContent = SECTION_CONTENT[section];
  const currentItem = FAMILY_NAV_ITEMS.find((item) => item.slug === section);

  useEffect(() => {
    let active = true;
    async function verify() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.access_token) {
          router.replace(`/login?next=${encodeURIComponent(`/family/${section}`)}`);
          return;
        }
        const response = await fetch("/api/family/session", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401) {
            router.replace(`/login?next=${encodeURIComponent(`/family/${section}`)}`);
            return;
          }
          throw new Error(result.error || "Your Root Health Family access could not be verified.");
        }
        if (active) setAccess(result);
        fetch("/api/family/intelligence", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        }).then(async (intelligenceResponse) => {
          const intelligenceBody = await intelligenceResponse.json().catch(() => ({}));
          if (!active) return;
          if (intelligenceResponse.ok) setDemoAggregate(intelligenceBody);
          else setAggregateError(intelligenceBody.error || "The read-only fictional aggregate is temporarily unavailable.");
        }).catch(() => {
          if (active) setAggregateError("The read-only fictional aggregate is temporarily unavailable.");
        });
      } catch (error) {
        if (active) setLoadError(error?.message || "The Hub is temporarily unavailable.");
      }
    }
    verify();
    return () => { active = false; };
  }, [router, section]);

  useEffect(() => {
    if (!access?.permissions?.hubActivityCapture) return;
    let active = true;
    recordFamilyHubActivity({ event_type: "session_started" }).catch(() => {
      if (active) setActivityCaptureError("Your Hub session could not be recorded. Your demonstration remains available; refresh to retry.");
    });
    return () => { active = false; };
  }, [access?.permissions?.hubActivityCapture, section]);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("root-family-fictional-scenario");
      if (FAMILY_HUB_FIXTURE_SCENARIOS.some((scenario) => scenario.id === saved)) setScenarioId(saved);
    } catch { /* Fixture selection is temporary and can be changed again. */ }
  }, []);

  function selectScenario(nextScenario) {
    if (!FAMILY_HUB_FIXTURE_SCENARIOS.some((scenario) => scenario.id === nextScenario)) return;
    setScenarioId(nextScenario);
    try { window.sessionStorage.setItem("root-family-fictional-scenario", nextScenario); } catch { /* Session storage is optional. */ }
  }

  if (loadError) return <AccessNotice error={loadError} />;
  if (!access) return <AccessNotice />;

  const member = { ...access.member, email: access.member?.verifiedEmail };
  return (
    <main className="family-app">
      <div className="family-shell">
        <aside className="family-sidebar" aria-label="Root Health Family navigation">
          <Link className="family-brand" href="/family/home" aria-label="Root Health Family home">
            <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
            <span><strong>Root Health</strong><small>Family</small></span>
          </Link>
          <p className="family-nav-caption">YOUR PROFESSIONAL SPACE</p>
          <nav className="family-nav">
            {FAMILY_NAV_ITEMS.map((item) => (
              <Link key={item.slug} className={item.slug === section ? "family-nav-link is-active" : "family-nav-link"} aria-current={item.slug === section ? "page" : undefined} href={item.href}>
                <span className="family-nav-dot" aria-hidden="true" />{item.label}
              </Link>
            ))}
          </nav>
          <div className="family-sidebar-footer">
            <span className="family-status-dot" aria-hidden="true" />
            <span>{member.statusLabel}<small>Verified for this session</small></span>
          </div>
        </aside>
        <section className="family-main">
          <header className="family-mobile-header">
            <Link className="family-brand" href="/family/home">
              <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
              <span><strong>Root Health</strong><small>Family</small></span>
            </Link>
            <details className="family-mobile-menu" open={menuOpen} onToggle={(event) => setMenuOpen(event.currentTarget.open)}>
              <summary aria-label="Open Root Health Family menu">Menu <span aria-hidden="true">☰</span></summary>
              <nav aria-label="Root Health Family mobile navigation">
                {FAMILY_NAV_ITEMS.map((item) => (
                  <Link key={item.slug} aria-current={item.slug === section ? "page" : undefined} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>
                ))}
              </nav>
            </details>
          </header>
          <div className="family-topbar">
            <div><span className="family-breadcrumb">Root Health Family</span><span className="family-breadcrumb-separator" aria-hidden="true">/</span><span className="family-breadcrumb-current">{currentItem?.label}</span></div>
            <div className="family-profile">
              <span className="family-profile-avatar" aria-hidden="true">{member.displayName?.slice(0, 1)?.toUpperCase() || "R"}</span>
              <span>{member.displayName}<small>{member.status}</small></span>
            </div>
          </div>
          {access.permissions?.hubActivityCapture && <aside className="family-activity-disclosure" role="note">Root records a coarse Hub session, topics you deliberately open, and the support or learning interests you choose to send. It never collects exercise answers, copied text, clipboard contents, or employee information. Your support request is visible only to authorised Root administrators.{activityCaptureError && <span role="status"> {activityCaptureError}</span>}</aside>}
          <div className="family-content">
            {section === "home" ? <HomeContent member={member} report={report} scenarioId={scenarioId} onScenarioChange={selectScenario} demoAggregate={demoAggregate} aggregateError={aggregateError} /> : section === "opportunities" ? <OpportunitiesContent report={report} /> : section === "agreement-account" ? <AccountContent member={member} /> : section === "professional-learning" ? <ProfessionalLearningContent activityCaptureEnabled={access.permissions?.hubActivityCapture === true} /> : ActiveContent ? <ActiveContent member={member} /> : null}
          </div>
          <footer className="family-footer"><span>Root Health Family</span><span>Professional workspace · fictional examples are labelled</span></footer>
        </section>
      </div>
    </main>
  );
}
