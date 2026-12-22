"use client";

import { useEffect, useState } from "react";
import BusinessPerformance from "../../../components/BusinessPerformance";
import WorkplaceAnswer from "../../../components/WorkplaceAnswer";
import {priorTurns,outputKind} from "../../../lib/workplaceQuestions";
import DemoEmployerVoice from "../../../components/DemoEmployerVoice";
import Nav from "../../../components/Nav";
import RootAtmosphere from "../../../components/RootAtmosphere";
import { getRootIdentity } from "../../../lib/rootIdentity";
import { supabase } from "../../../lib/supabase";
import IntroducerWorkplaceActions from "../../../components/IntroducerWorkplaceActions";

const FEATURES = {
  "organisation-learning": {
    heading: "Organisation Learning",
    eyebrow: "Evidence and business context",
    lead: "In Root Workplace, Organisation Learning brings business measures, organisational changes and current initiatives alongside anonymous workforce evidence.",
    points: [
      ["Organisational context", "Record relevant business measures, major events and initiatives so leadership can interpret trends in context."],
      ["Evidence over time", "Compare later wellbeing results with the organisation's earlier learning and review periods."],
      ["Demonstration restriction", "Enter fictional business measures and organisational context, save a demo review, and inspect its history. No real employer is affected."],
    ],
    link: "/org-insights",
    linkText: "Explore Northstar Studio's fictional insights",
  },
  "ask-root": {
    heading: "Ask Root",
    eyebrow: "Workplace evidence and questions",
    lead: "Explore workforce trends, the evidence behind them and practical next steps.",
    points: [
      ["Questions in context", "Ask about patterns in anonymous workforce wellbeing information and how these relate to business measures."],
      ["Responsible interpretation", "Understand evidence gaps and distinguish measured changes from possible explanations."],
    ],
    link: "/executive-review",
    linkText: "Explore the fictional Executive Review",
  },
  interventions: {
    heading: "Interventions",
    eyebrow: "From insight to practical action",
    lead: "Root connects emerging workplace needs with practical wellbeing initiatives, supported presentations and opportunities to measure whether action helped.",
    points: [
      ["Select an area of need", "Use anonymous trends and organisational context to identify a suitable wellbeing priority."],
      ["Plan and communicate", "Review initiative rationale, possible support activities, and communication materials."],
      ["Demonstration restriction", "Configure a fictional intervention and prepare a workshop brief, without sending real enquiries."],
    ],
    link: "/executive-review",
    linkText: "Review the fictional Executive Review",
  },
  pricing: {
    heading: "Pricing",
    eyebrow: "Root Workplace membership",
    lead: "The live Root Workplace offering presents workforce-size-based membership options for the complete platform, including personal support and organisational intelligence.",
    points: [
      ["Platform coverage", "The live pricing experience explains what employers and their people receive within Root Workplace."],
      ["Commercial discussion", "Workforce size and delivery requirements shape the appropriate proposal."],
      ["Demonstration restriction", "Compare published membership bands safely; no checkout or account creation is available."],
    ],
    link: "/org-insights",
    linkText: "Return to the fictional employer dashboard",
  },
};

export default function IntroducerWorkplaceOverview() {
  const [status, setStatus] = useState("checking");
  const [section, setSection] = useState("organisation-learning");
  const [businessRange,setBusinessRange]=useState(null);
  const [voiceActive,setVoiceActive]=useState(false);
  function prepareQuestion(prompt){
    setQuestion(prompt);
    requestAnimationFrame(()=>document.getElementById("workplace-ask-root")?.focus());
  }
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState([]);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const [learning, setLearning] = useState({
    sickness_days: "", turnover: "", agency_spend: "", overtime_hours: "", vacancies: "",
    business_event_notes: "", initiative_notes: "",
  });
  const [learningHistory, setLearningHistory] = useState([]);
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningSaving, setLearningSaving] = useState(false);
  const [learningNotice, setLearningNotice] = useState("");
  const [fictionalEvidence, setFictionalEvidence] = useState(null);
  const [evidenceError, setEvidenceError] = useState("");
  const [interventionFocus, setInterventionFocus] = useState("Recovery and Resilience");
  const [interventionAudience, setInterventionAudience] = useState("Managers");
  const [interventionDuration, setInterventionDuration] = useState("45 minutes");
  const [interventionFormat, setInterventionFormat] = useState("Online");
  const [interventionSupport, setInterventionSupport] = useState("Self-delivery pack");
  const [interventionLocation, setInterventionLocation] = useState("");
  const [interventionContact, setInterventionContact] = useState("");
  const [interventionEmail, setInterventionEmail] = useState("");
  const [interventionPhone, setInterventionPhone] = useState("");
  const [interventionNotes, setInterventionNotes] = useState("");
  const [interventionDiscussion, setInterventionDiscussion] = useState(false);
  const [interventionPrepared, setInterventionPrepared] = useState(false);
  const [interventionCopyNotice, setInterventionCopyNotice] = useState("");
  const [workforceBand, setWorkforceBand] = useState("51–150 employees");

  const pricingBands = [
    { workforce: "Up to 50 employees", price: "£695", monthly: 695, description: "Complete platform for smaller organisations." },
    { workforce: "51–150 employees", price: "£1,295", monthly: 1295, description: "Continuous support, learning and reporting for growing organisations." },
    { workforce: "151–500 employees", price: "£2,495", monthly: 2495, description: "Wider workforce coverage and leadership intelligence." },
    { workforce: "501–1,000 employees", price: "£4,495", monthly: 4495, description: "Multi-team and larger workforce coverage." },
    { workforce: "More than 1,000 employees", price: "Bespoke", monthly: null, description: "Membership begins from £6,000 per month; scope is individually agreed." },
  ];
  const selectedPricingBand = pricingBands.find((band) => band.workforce === workforceBand) || pricingBands[1];
  const interventionBrief = [
    "ROOT WORKPLACE — FICTIONAL INTERVENTION PREVIEW",
    "Employer: Northstar Studio (fictional)",
    "Priority: " + interventionFocus,
    "Audience: " + interventionAudience,
    "Proposed duration: " + interventionDuration,
    "Support option: " + interventionSupport,
    "Delivery format: " + interventionFormat,
    "Location: " + (interventionFormat === "In person" ? (interventionLocation || "To be agreed") : "Online"),
    "Fictional buyer contact: " + (interventionContact || "Not supplied"),
    "Fictional buyer email: " + (interventionEmail || "Not supplied"),
    "Phone: " + (interventionPhone || "Not supplied"),
    "Specialist discussion requested: " + (interventionDiscussion ? "Yes (demonstration only)" : "No"),
    "Additional notes: " + interventionNotes,
    "Protected evidence context: " + String(fictionalEvidence?.snapshot?.recommendedFocus || "Evidence will guide the choice of priority."),
    "Intention: Equip participants with practical awareness, supportive conversations and achievable next steps.",
    "Review approach: Check engagement and compare future anonymous wellbeing measures to the current protected baseline.",
    "Status: Demonstration preview only; not submitted, booked or delivered.",
  ].join("\n");

  async function loadInterventionEvidence(organisationId) {
    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Please sign in again.");
      const response = await fetch("/api/organisation/insights?organisationId=" + encodeURIComponent(organisationId), {
        cache: "no-store", headers: { Authorization: "Bearer " + session.access_token },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.organisationId !== organisationId || !result.snapshot) throw new Error("Fictional insights are unavailable.");
      setFictionalEvidence(result);
    } catch (error) { setEvidenceError(error?.message || "Fictional insights are unavailable."); }
  }

  async function copyInterventionBrief() {
    try {
      await navigator.clipboard.writeText(interventionBrief);
      setInterventionCopyNotice("Fictional brief copied. No external request has been submitted.");
    } catch { setInterventionCopyNotice("Copy was unavailable; select the preview text manually."); }
  }


  async function loadLearning() {
    setLearningLoading(true);
    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Please sign in again.");
      const response = await fetch("/api/introducer/organisation-learning", {
        headers: { Authorization: "Bearer " + session.access_token }, cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to load fictional reviews.");
      setLearningHistory(result.reviews || []);
    } catch (error) { setLearningNotice(error?.message || "Review history is unavailable."); }
    finally { setLearningLoading(false); }
  }

  async function saveLearning(event) {
    event.preventDefault();
    if (learningSaving) return;
    setLearningSaving(true);
    setLearningNotice("");
    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Please sign in again.");
      const response = await fetch("/api/introducer/organisation-learning", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        cache: "no-store", body: JSON.stringify(learning),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Fictional review could not be saved.");
      setLearningNotice("Fictional review saved. Open Dashboard to see the refreshed organisational picture.");
      await loadLearning();
    } catch (error) { setLearningNotice(error?.message || "Could not save this review."); }
    finally { setLearningSaving(false); }
  }


  async function askRoot(event) {
    event.preventDefault();
    const clean = question.trim();
    if (voiceActive || clean.length < 2 || clean.length > 1000 || asking) return;
    setAsking(true);
    setAskError("");
    try {
      const sessionResult = await supabase.auth.getSession();
      const accessToken = sessionResult.data.session?.access_token;
      if (!accessToken) throw new Error("Please sign in again to continue.");
      const response = await fetch("/api/introducer/workplace-ask-root", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
        cache: "no-store",
        body: JSON.stringify({ question: clean, businessRange, history: priorTurns(conversation) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.answer) throw new Error(result?.error || "Ask Root couldn't answer that question.");
      setConversation((previous) => [...previous, { role: "user", content: clean }, { role: "assistant", content: result.answer, kind:outputKind(clean,previous.at(-1)?.kind), responseId:crypto.randomUUID() }].slice(-12));
      setQuestion("");
      requestAnimationFrame(()=>{const box=document.getElementById("ask-dialogue");if(box?.lastElementChild)box.scrollTop=box.lastElementChild.offsetTop;});
    } catch (error) {
      setAskError(error?.message || "Ask Root is temporarily unavailable.");
    } finally {
      setAsking(false);
    }
  }


  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("section");
    setSection(Object.prototype.hasOwnProperty.call(FEATURES, requested)
      ? requested : "organisation-learning");
    let cancelled = false;
    getRootIdentity().then((identity) => {
      if (!cancelled) {
        const accepted = identity?.introducerDemo?.enabled === true &&
          identity?.capabilities?.canUseWorkplace === true;
        setStatus(accepted ? "authorised" : "denied");
        if (accepted && requested === "organisation-learning") {
          window.location.replace("/organisation-learning");
          return;
        }
        if (accepted && requested === "interventions") {
          window.location.replace("/demo/interventions");
          return;
        }
        if (accepted && requested === "interventions" && identity?.introducerDemo?.organisationId)
          loadInterventionEvidence(identity.introducerDemo.organisationId);
      }
    }).catch(() => { if (!cancelled) setStatus("denied"); });
    return () => { cancelled = true; };
  }, []);

  const feature = FEATURES[section];

  return (
    <main style={styles.page}>
      <RootAtmosphere />
      <Nav />
      <div style={styles.container}>
        {status === "checking" ? (
          <section style={styles.panel}><p>Checking your authorised Introducer Preview access…</p></section>
        ) : status === "denied" ? (
          <section style={styles.panel}>
            <h1>Introducer Preview access required</h1>
            <p>This overview is for authorised introducers using the isolated fictional employer demonstration.</p>
            <a href="/login">Return to sign in</a>
          </section>
        ) : (
          <>
            <section style={styles.hero}>
              <p style={styles.kicker}>ROOT WORKPLACE · INTRODUCER PREVIEW · FICTIONAL EMPLOYER DATA</p>
              <h1 style={styles.heading}>{feature.heading}</h1>
              {["ask-root","organisation-learning","executive-review"].includes(section)&&<BusinessPerformance org="fictional" onRange={setBusinessRange} onAsk={section==="ask-root"?prepareQuestion:null} locked={asking||voiceActive}/>}
              <p style={styles.lead}>{feature.lead}</p>
            </section>
            <div style={styles.tabs}>
              {Object.entries(FEATURES).map(([key, item]) => (
                <a key={key} href={key === "organisation-learning" ? "/organisation-learning" : key === "interventions" ? "/demo/interventions" : `/introducer/workplace-overview?section=${key}`}
                  aria-current={key === section ? "page" : undefined}
                  style={{...styles.tab, ...(key === section ? styles.selected : {})}}>
                  {item.heading}
                </a>
              ))}
            </div>
            <section style={styles.panel}>
              <p style={styles.kicker}>{feature.eyebrow}</p>
              {feature.points.map(([heading, detail]) => (
                <div key={heading} style={styles.detail}>
                  <h2 style={styles.smallTitle}>{heading}</h2>
                  <p>{detail}</p>
                </div>
              ))}
              {section === "organisation-learning" && (
                <div style={styles.askPanel}>
                  <h2 style={styles.smallTitle}>Review Northstar Studio's business context</h2>
                  <p>This is an <strong>interactive, fictional</strong> employer review. Values are simulated business measures; nothing is sent to any real employer.</p>
                  <form onSubmit={saveLearning} style={styles.askForm}>
                    <div style={styles.measureGrid}>
                      {[
                        ["sickness_days", "Sickness absence days"],
                        ["turnover", "Employee turnover"],
                        ["agency_spend", "Agency spending (£)"],
                        ["overtime_hours", "Overtime hours"],
                        ["vacancies", "Open vacancies"],
                      ].map(([field, label]) => (
                        <label key={field} style={styles.inputLabel}>{label}
                          <input type="number" step="any" min="0" max="100000000" style={styles.askInput}
                            value={learning[field]} onChange={(event) => setLearning((old) => ({...old, [field]: event.target.value}))}/>
                        </label>
                      ))}
                    </div>
                    <label htmlFor="demo-business-events">Fictional organisational events or pressures</label>
                    <textarea id="demo-business-events" rows={3} maxLength={500} style={styles.askInput}
                      value={learning.business_event_notes} onChange={(event) => setLearning((old) => ({...old, business_event_notes: event.target.value}))}
                      placeholder="For example: restructuring, seasonal demand, changing shift patterns"/>
                    <label htmlFor="demo-initiatives">Existing or planned wellbeing initiatives</label>
                    <textarea id="demo-initiatives" rows={3} maxLength={500} style={styles.askInput}
                      value={learning.initiative_notes} onChange={(event) => setLearning((old) => ({...old, initiative_notes: event.target.value}))}
                      placeholder="For example: manager recovery workshops or sleep and shift planning"/>
                    <button type="submit" disabled={learningSaving} style={styles.cta}>
                      {learningSaving ? "Saving fictional review…" : "Save fictional review"}
                    </button>
                  </form>
                  {learningNotice && <p role="status" style={styles.footer}>{learningNotice}</p>}
                  <h2 style={styles.smallTitle}>Review history</h2>
                  {learningLoading ? <p>Loading fictional history…</p> : learningHistory.length === 0
                    ? <p>No fictional business reviews have been entered yet.</p>
                    : <div style={styles.dialogue}>{learningHistory.map((review) => (
                      <div key={review.id} style={styles.bubble}>
                        <strong>{review.review_date}</strong>
                        <p>Sickness days: {review.sickness_days ?? "—"} · Turnover: {review.turnover ?? "—"} · Vacancies: {review.vacancies ?? "—"}</p>
                        {review.business_event_notes && <p>Events: {review.business_event_notes}</p>}
                        {review.initiative_notes && <p>Initiatives: {review.initiative_notes}</p>}
                      </div>
                    ))}</div>}
                  <p style={styles.footer}>New reviews are appended, not overwritten. Dashboard insights remain subject to normal privacy thresholds.</p>
                </div>
              )}
              {section === "interventions" && (
                <div style={styles.askPanel}>
                  <h2 style={styles.smallTitle}>Build a fictional workplace intervention</h2>
                  <p>Prepare a real usable initiative brief based on the fictional employer picture. No third-party email or commercial request is sent.</p>
                  <p><strong>Current protected focus:</strong> {fictionalEvidence?.snapshot?.recommendedFocus || "Awaiting employer evidence"}</p>
                  {evidenceError && <p role="alert" style={styles.error}>{evidenceError}</p>}
                  <div style={styles.measureGrid}>
                    {[
                      ["Priority", interventionFocus, setInterventionFocus, ["Recovery and Resilience", "Stress and Anxiety", "Sleep and Energy", "Manager Support", "Workplace Communication"]],
                      ["Audience", interventionAudience, setInterventionAudience, ["Employees", "Managers", "Leadership Team", "Employees and Managers"]],
                      ["Preferred duration", interventionDuration, setInterventionDuration, ["30 minutes", "45 minutes", "60 minutes", "To be agreed"]],
                      ["Support option", interventionSupport, setInterventionSupport, ["Self-delivery pack", "Bespoke presentation development", "Presentation development and delivery"]],
                      ["Delivery format", interventionFormat, setInterventionFormat, ["Online", "In person"]],
                    ].map(([label, value, setter, options]) => (
                      <label key={label} style={styles.inputLabel}>{label}
                        <select style={styles.askInput} value={value}
                          onChange={(event) => {setter(event.target.value); setInterventionPrepared(false);}}>
                          {options.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                  <div style={styles.measureGrid}>
                    {interventionFormat === "In person" && (
                      <label style={styles.inputLabel}>Location (if in person)
                        <input style={styles.askInput} maxLength={160} value={interventionLocation}
                          onChange={(e) => { setInterventionLocation(e.target.value); setInterventionPrepared(false); }}
                          placeholder="Fictional town, city or venue" />
                      </label>
                    )}
                    <label style={styles.inputLabel}>Contact name
                      <input style={styles.askInput} maxLength={120} value={interventionContact}
                        onChange={(e) => { setInterventionContact(e.target.value); setInterventionPrepared(false); }}
                        placeholder="Fictional contact only" />
                    </label>
                    <label style={styles.inputLabel}>Work email
                      <input style={styles.askInput} maxLength={160} value={interventionEmail}
                        onChange={(e) => { setInterventionEmail(e.target.value); setInterventionPrepared(false); }}
                        placeholder="Use a fictional .example address" />
                    </label>
                    <label style={styles.inputLabel}>Phone number (optional)
                      <input style={styles.askInput} maxLength={30} value={interventionPhone}
                        onChange={(e) => { setInterventionPhone(e.target.value); setInterventionPrepared(false); }}
                        placeholder="Fictional details only" />
                    </label>
                  </div>
                  <label style={styles.inputLabel}>Additional notes
                    <textarea style={styles.askInput} rows={3} maxLength={500} value={interventionNotes}
                      onChange={(e) => { setInterventionNotes(e.target.value); setInterventionPrepared(false); }}
                      placeholder="Audience, timing, tone or internal priorities (fictional only)" />
                  </label>
                  <label style={styles.inputLabel}>
                    <span><input type="checkbox" checked={interventionDiscussion}
                      onChange={(e) => { setInterventionDiscussion(e.target.checked); setInterventionPrepared(false); }} />
                      I would like to discuss this proposal with a specialist (demonstration only)</span>
                  </label>
                  <button type="button" onClick={() => setInterventionPrepared(true)} style={styles.cta}>
                    Preview Workshop Proposal — no request sent
                  </button>
                  {interventionPrepared && (
                    <div style={styles.brief}>
                      <h3>Proposed workshop and review plan</h3>
                      <pre style={styles.briefText}>{interventionBrief}</pre>
                      <button type="button" onClick={copyInterventionBrief} style={styles.cta}>Copy fictional brief</button>
                      {interventionCopyNotice && <p role="status">{interventionCopyNotice}</p>}
                    </div>
                  )}
                  <p style={styles.footer}>This mirrors the live workshop proposal fields using fictional information. Previewing and copying do not send a real proposal, contact anybody, or change a production record.</p>
                </div>
              )}
              {section === "pricing" && (
                <div style={styles.askPanel}>
                  <h2 style={styles.smallTitle}>Explore the Root Workplace membership</h2>
                  <p>Workforce-size pricing reproduced from the current live Root Workplace pricing page. Demonstration only — no checkout, live quote or enrolment.</p>
                  <label htmlFor="demo-workforce-band" style={styles.inputLabel}>Workforce size
                    <select id="demo-workforce-band" value={workforceBand} onChange={(e) => setWorkforceBand(e.target.value)} style={styles.askInput}>
                      {pricingBands.map((band) => <option value={band.workforce} key={band.workforce}>{band.workforce}</option>)}
                    </select>
                  </label>
                  <div style={styles.priceResult}>
                    <p style={styles.kicker}>{selectedPricingBand.workforce}</p>
                    <h2 style={styles.priceHeading}>{selectedPricingBand.price}</h2>
                    <p>{selectedPricingBand.monthly ? "per month" : "Enterprise quote required"}</p>
                    <p>{selectedPricingBand.description}</p>
                    <p><strong>Included:</strong> Personal Root for employees; anonymous Organisation Insights; Ask Root; Organisation Learning; Executive Reviews; evidence-led recommendations; launch materials; outcome reviews.</p>
                    <p style={styles.footer}>Published membership information is illustrative, not a binding offer. Commercial terms are confirmed by Root Health.</p>
                  </div>
                </div>
              )}
              {section === "ask-root" && (
                <div style={styles.askPanel}>
                  <h2 style={styles.smallTitle}>Ask Root</h2>
                  <div aria-live="polite" style={styles.dialogue} id="ask-dialogue">
                    {conversation.length === 0 ? <p>Try asking: “What does our stress trend show, and what should HR consider next?”</p>
                    : conversation.map((turn, index) => (
                      <div key={index} style={{ ...styles.bubble, ...(turn.role === "assistant" ? styles.rootBubble : {}) }}>
                        <strong>{turn.role === "user" ? "You" : "Root"}</strong>
                        {turn.role==="assistant"&&!turn.voiceSessionId?<WorkplaceAnswer content={turn.content}/>:<p style={{whiteSpace: "pre-wrap", lineHeight: 1.65}}>{turn.content}</p>}
                      </div>
                    ))}
                  </div>
                  <IntroducerWorkplaceActions
                    responseId={conversation.at(-1)?.responseId} kind={conversation.at(-1)?.kind}
                    onRefine={()=>prepareQuestion("Refine the previous response by ")}
                    answer={conversation[conversation.length-1]?.role==="assistant" ? conversation[conversation.length-1].content : ""}
                    question={conversation[conversation.length-2]?.content || ""}
                  />
                  <div style={styles.tabs}>
                    {[
                      ["💬 Question Root’s findings","Which findings are strongest, and what evidence might challenge them?"],
                      ["📄 Prepare for a board meeting","Prepare a board briefing covering our trends, evidence gaps and decisions."],
                      ["🧭 Help me decide what to do next","What should we prioritise next and how could we evaluate it?"]
                    ].map(([label,prompt])=><button type="button" key={label} style={styles.cta}
                      disabled={asking||voiceActive} onClick={()=>prepareQuestion(prompt)}>{label}</button>)}
                  </div>
                  <DemoEmployerVoice conversation={conversation} setConversation={setConversation}
                    businessRange={businessRange} asking={asking} active={voiceActive} setActive={setVoiceActive} style={styles.cta}/>
                  <form onSubmit={askRoot} style={styles.askForm}>
                    <label htmlFor="workplace-ask-root">Your question</label>
                    <textarea id="workplace-ask-root" value={question} onChange={(e) => setQuestion(e.target.value)}
                      maxLength={1000} rows={3} style={styles.askInput} disabled={asking||voiceActive}
                      placeholder="What are the strongest signs of improvement, and what remains uncertain?" />
                    <button type="submit" disabled={voiceActive || asking || question.trim().length < 2} style={styles.cta}>
                      {asking ? "Root is reviewing the evidence…" : "Ask Root"}
                    </button>
                  </form>
                  {askError && <p role="alert" style={styles.error}>{askError}</p>}
                  <p style={styles.footer}>AI-generated illustrations, not clinical advice or proof of causation. Privacy thresholds and limits remain enforced.</p>
                </div>
              )}
              <a style={styles.cta} href={feature.link}>{feature.linkText}</a>
            </section>
            <p style={styles.footer}>This is a fictional-employer demonstration. Interventions now supports fictional initiative configuration and Pricing supports workforce-band comparison, without outside actions.</p>
          </>
        )}
      </div>
    </main>
  );
}

const styles = {
  page: { minHeight: "100vh", padding: "132px 20px 70px", position: "relative", color: "#25251e" },
  container: { maxWidth: 1050, margin: "0 auto", position: "relative", zIndex: 1 },
  hero: { padding: "42px 38px", background: "rgba(255,255,255,.68)", border: "1px solid rgba(255,255,255,.6)", borderRadius: 30, backdropFilter: "blur(18px)", marginBottom: 16 },
  heading: { fontFamily: "Georgia,serif", fontSize: "clamp(34px,5vw,55px)", margin: "12px 0 16px" },
  kicker: { fontSize: 12, fontWeight: 800, letterSpacing: ".12em", textTransform: "uppercase", color: "#455545" },
  lead: { fontFamily: "Georgia,serif", fontSize: 20, lineHeight: 1.65, maxWidth: 800 },
  tabs: { display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  tab: { padding: "12px 16px", borderRadius: 30, color: "#223c2c", textDecoration: "none", background: "rgba(255,255,255,.76)", border: "1px solid rgba(50,65,48,.15)", fontWeight: 700 },
  selected: { background: "#243d2b", color: "white" },
  panel: { padding: "28px 36px", borderRadius: 28, background: "rgba(255,255,255,.78)", border: "1px solid rgba(255,255,255,.72)", backdropFilter: "blur(15px)" },
  detail: { padding: "13px 0", borderBottom: "1px solid rgba(60,70,55,.14)" },
  smallTitle: { fontSize: 21, fontFamily: "Georgia,serif", margin: "3px 0 7px" },
  cta: { display: "inline-block", marginTop: 24, padding: "14px 22px", background: "#243d2b", color: "white", fontWeight: 700, textDecoration: "none", borderRadius: 40 },
  footer: { padding: "12px 8px", fontSize: 13, lineHeight: 1.7, color: "#394d3e" },
  askPanel: { padding: 24, marginTop: 22, borderRadius: 22, background: "rgba(246,250,242,.85)", border: "1px solid rgba(58,85,58,.15)" },
  dialogue: { position:"relative", gridTemplateColumns:"minmax(0,1fr)", display: "grid", gap: 12, margin: "20px 0", maxHeight: 540, overflowY: "auto" },
  bubble: { minWidth:0, padding: "14px 18px", background: "#ffffff", borderRadius: 18, border: "1px solid rgba(58,85,58,.13)" },
  rootBubble: { background: "#eaf0e8" },
  askForm: { display: "grid", gap: 10 },
  askInput: { font: "inherit", padding: 14, borderRadius: 14, border: "1px solid #aeb8a9", color: "#25251e", background: "#fff", minWidth: 0 },
  error: { color: "#923126", fontWeight: 700 },
  measureGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 },
  inputLabel: { display: "grid", gap: 6, fontWeight: 650 },
  brief: { marginTop: 16, padding: 18, borderRadius: 16, background: "rgba(255,255,255,.92)", border: "1px solid #d6dfd0" },
  briefText: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", lineHeight: 1.7 },
  priceResult: { marginTop: 18, padding: 24, borderRadius: 18, background: "rgba(255,255,255,.9)", border: "1px solid #d6dfd0" },
  priceHeading: { fontFamily: "Georgia,serif", fontSize: 44, margin: "8px 0" },
};
